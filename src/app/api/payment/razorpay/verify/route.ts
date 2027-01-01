import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase-server';
import crypto from 'crypto';
import { razorpay } from '@/lib/razorpay';
import { sendTargetedNotification } from '@/lib/activity-actions';

/**
 * POST /api/payment/razorpay/verify
 *
 * Verifies Razorpay payment signature, confirms the booking,
 * and updates the payment_transfers record with all IDs.
 */
export async function POST(req: Request) {
    try {
        const {
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            bookingId,
        } = await req.json();

        if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !bookingId) {
            return NextResponse.json({ error: 'Missing required payment verification fields.' }, { status: 400 });
        }

        // ─────────────────────────────────────────────
        // 1. Verify HMAC signature
        // ─────────────────────────────────────────────
        const signatureBody = `${razorpayOrderId}|${razorpayPaymentId}`;
        const expectedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
            .update(signatureBody)
            .digest('hex');

        if (expectedSignature !== razorpaySignature) {
            return NextResponse.json({ error: 'Invalid payment signature. Payment verification failed.' }, { status: 400 });
        }

        // ─────────────────────────────────────────────
        // 2. Update booking status to confirmed (use service client to bypass RLS)
        // ─────────────────────────────────────────────
        const supabase = createServiceClient();

        const { error: bookingUpdateError } = await supabase
            .from('bookings')
            .update({
                status: 'confirmed',
                razorpay_order_id: razorpayOrderId,
                razorpay_payment_id: razorpayPaymentId,
            })
            .eq('id', bookingId);

        if (bookingUpdateError) {
            console.error('Booking update failed:', bookingUpdateError);
            return NextResponse.json({ error: 'Failed to update booking status in database.' }, { status: 500 });
        }

        // ─────────────────────────────────────────────
        // 3. Fetch transfer ID created by Razorpay Route
        // ─────────────────────────────────────────────
        let razorpayTransferId: string | null = null;
        try {
            const transfersList = await razorpay.payments.fetchTransfer(razorpayPaymentId);
            if (transfersList && transfersList.items && transfersList.items.length > 0) {
                const hostTransfer = transfersList.items.find((item: any) => item.notes?.type === 'host_payout') || transfersList.items[0];
                razorpayTransferId = hostTransfer.id;
                console.log(`[Verify] Linked Razorpay transfer ${razorpayTransferId} found for payment ${razorpayPaymentId}`);
            }
        } catch (fetchTrfErr) {
            console.warn('[Verify] Could not fetch payment transfer from Razorpay:', fetchTrfErr);
        }

        // ─────────────────────────────────────────────
        // 4. Update or Insert payment_transfers
        // ─────────────────────────────────────────────
        const { data: existingTransfer } = await supabase
            .from('payment_transfers')
            .select('id, total_amount, platform_commission, host_amount')
            .or(`razorpay_order_id.eq.${razorpayOrderId},booking_id.eq.${bookingId}`)
            .maybeSingle();

        if (existingTransfer) {
            const updatePayload: any = {
                razorpay_order_id: razorpayOrderId,
                razorpay_payment_id: razorpayPaymentId,
                transfer_status: 'pending',
            };
            if (razorpayTransferId) {
                updatePayload.razorpay_transfer_id = razorpayTransferId;
            }

            const { error: transferUpdateError } = await supabase
                .from('payment_transfers')
                .update(updatePayload)
                .eq('id', existingTransfer.id);

            if (transferUpdateError) {
                console.error('Transfer record update failed:', transferUpdateError);
            }
        }

        // ─────────────────────────────────────────────
        // 5. Financial Record & Referral Logic
        // ─────────────────────────────────────────────
        try {
            // Fetch booking details and Razorpay order to get actual online paid amount (handles Partial COD)
            const [{ data: booking }, rzpOrder] = await Promise.all([
                supabase
                    .from('bookings')
                    .select('*, property:properties(*)')
                    .eq('id', bookingId)
                    .single(),
                razorpay.orders.fetch(razorpayOrderId).catch(() => null),
            ]);

            if (booking) {
                const hostId = booking.property?.host_id;
                const rzpPaidAmount = rzpOrder?.amount ? Number(rzpOrder.amount) / 100 : null;
                const amount =
                    (existingTransfer?.total_amount !== undefined && existingTransfer?.total_amount !== null
                        ? Number(existingTransfer.total_amount)
                        : null) ||
                    rzpPaidAmount ||
                    Number(booking.total_price);
                // Zero commission from guest. Commission is deducted solely from Host payout.
                const guestServiceFee = 0;
                const { data: hostProfile } = hostId
                    ? await supabase.from('users').select('referred_by, referral_commissions_remaining').eq('id', hostId).single()
                    : { data: null };
                const commissionRate = hostProfile?.referred_by && (hostProfile.referral_commissions_remaining || 0) > 0 ? 5 : 10;
                const fullBookingTotal = Number(booking.total_price) || amount;
                const isPartialCod = amount < fullBookingTotal - 1;
                const commissionBase = isPartialCod ? fullBookingTotal : amount;
                const platformFee = Math.min(amount, Math.round(commissionBase * (commissionRate / 100)));
                const hostPayout = Math.max(0, Number((amount - platformFee).toFixed(2)));

                // If transfer was not present, insert it now with actual paid amount & host/platform breakdown
                if (!existingTransfer && hostId) {
                    const insertPayload: any = {
                        booking_id: bookingId,
                        host_id: hostId,
                        razorpay_order_id: razorpayOrderId,
                        razorpay_payment_id: razorpayPaymentId,
                        razorpay_transfer_id: razorpayTransferId,
                        total_amount: amount,
                        platform_commission: platformFee,
                        host_amount: hostPayout,
                        commission_type: 'percentage',
                        commission_value: commissionRate,
                        transfer_status: 'pending',
                        referrer_id: hostProfile?.referred_by || null,
                        referrer_amount: 0,
                    };
                    let { error: insertTransferError } = await supabase
                        .from('payment_transfers')
                        .insert(insertPayload);
                    if (insertTransferError?.code === 'PGRST204' || insertTransferError?.message?.includes('referrer_')) {
                        delete insertPayload.referrer_id;
                        delete insertPayload.referrer_amount;
                        const retryInsert = await supabase
                            .from('payment_transfers')
                            .insert(insertPayload);
                        insertTransferError = retryInsert.error;
                    }
                    if (insertTransferError) {
                        console.error('Transfer record insert failed:', insertTransferError);
                    }
                }

                // A. Record Transaction (Secondary Ledger)
                await supabase
                    .from('transactions')
                    .insert({
                        booking_id: bookingId,
                        guest_id: booking.guest_id,
                        host_id: hostId,
                        property_id: booking.property_id,
                        amount: amount,
                        platform_fee: platformFee,
                        host_payout: hostPayout,
                        status: 'completed'
                    });

                // B. Handle Referral Commission Decrement
                if (hostId) {
                    const { data: referralProfile } = await supabase
                        .from('users')
                        .select('referred_by, referral_commissions_remaining')
                        .eq('id', hostId)
                        .single();

                    if (referralProfile && referralProfile.referred_by && (referralProfile.referral_commissions_remaining || 0) > 0) {
                        await supabase
                            .from('users')
                            .update({ referral_commissions_remaining: referralProfile.referral_commissions_remaining - 1 })
                            .eq('id', hostId);
                        console.log(`📉 Decremented referral commissions for host ${hostId}. Remaining: ${referralProfile.referral_commissions_remaining - 1}`);
                    }
                }

                // C. Segregated Browser Notifications (Automated - No Button Click Required)
                const propTitle = booking.property?.title || 'Hotel Stay';
                const bookingRef = `#${bookingId.slice(0, 8).toUpperCase()}`;

                // 1. Guest Side Notification (Only this Guest sees)
                if (booking.guest_id) {
                    await sendTargetedNotification({
                        type: 'booking',
                        title: '🎉 Booking Confirmed!',
                        message: `Your reservation ${bookingRef} for "${propTitle}" is confirmed. Enjoy your stay!`,
                        status: 'success',
                        userId: booking.guest_id,
                        targetRole: 'guest',
                        url: '/user-profile',
                    });
                }

                // 2. Host Side Notification (Only this Host sees)
                if (hostId) {
                    await sendTargetedNotification({
                        type: 'booking',
                        title: '🏨 New Reservation Received!',
                        message: `New booking ${bookingRef} for "${propTitle}". Total: ₹${amount}. Payout scheduled upon check-in.`,
                        status: 'success',
                        userId: hostId,
                        targetRole: 'host',
                        url: '/host-dashboard',
                    });
                }

                // 3. Admin Side Notification (Only Admin sees)
                await sendTargetedNotification({
                    type: 'booking',
                    title: '💼 Booking Payment Captured',
                    message: `Booking ${bookingRef} confirmed: ₹${amount} received. Platform commission: ₹${platformFee}.`,
                    status: 'success',
                    userId: null,
                    targetRole: 'admin',
                    url: '/admin-panel',
                });
            }
        } catch (txnError) {
            // Log but don't fail the verification response if the secondary tasks fail
            console.error('Secondary ledger or referral tasks failed:', txnError);
        }

        return NextResponse.json({
            success: true,
            message: 'Payment verified and booking confirmed.',
            bookingId,
        });

    } catch (error: any) {
        console.error('Payment verification failed:', error);
        return NextResponse.json({ error: 'An unexpected error occurred.' }, { status: 500 });
    }
}
