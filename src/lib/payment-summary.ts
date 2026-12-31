import { extractDiscounts } from './discounts';

export interface BookingDiscountInfo {
  percentage: number;
  name: string;
  label: string;
}

/**
 * Resolves the applied discount name and percentage for a booking
 * using booking.bulk_booking_discount, booking_type, and property._discounts.
 */
export function getBookingDiscountInfo(booking: any): BookingDiscountInfo | null {
  const prop = booking?.properties || booking?.property || null;
  const isBulk = booking?.booking_type === 'bulk';
  const pct = Number(
    booking?.bulk_booking_discount || (isBulk ? prop?.bulk_booking_discount : 0) || 0
  );

  if (!pct || pct <= 0) return null;

  if (isBulk) {
    return {
      percentage: pct,
      name: 'Bulk Discount',
      label: `Bulk Discount (${pct}% OFF)`,
    };
  }

  const discounts = extractDiscounts(prop);
  if (discounts) {
    if (discounts.newListingPromotion?.enabled && (Number(discounts.newListingPromotion.percentage) || 20) === pct) {
      return {
        percentage: pct,
        name: 'New Listing Promotion',
        label: `New Listing Promotion (${pct}% OFF)`,
      };
    }
    if (discounts.festival?.enabled && Number(discounts.festival.percentage) === pct) {
      const festName = discounts.festival.festivalName?.trim() || 'Festival Offer';
      return {
        percentage: pct,
        name: festName,
        label: `${festName} (${pct}% OFF)`,
      };
    }
    if (discounts.specialOffer?.enabled && discounts.specialOffer.type === 'percentage' && Number(discounts.specialOffer.value) === pct) {
      return {
        percentage: pct,
        name: 'Special Offer',
        label: `Special Offer (${pct}% OFF)`,
      };
    }
    if (discounts.longStay?.enabled && Number(discounts.longStay.percentage) === pct) {
      return {
        percentage: pct,
        name: 'Long Stay Discount',
        label: `Long Stay Discount (${pct}% OFF)`,
      };
    }
    if (discounts.shortStay?.enabled && Math.min(15, Math.max(5, Number(discounts.shortStay.percentage) || 10)) === pct) {
      return {
        percentage: pct,
        name: 'Short Stay Discount',
        label: `Short Stay Discount (${pct}% OFF)`,
      };
    }
    if (discounts.earlyBird?.enabled && Number(discounts.earlyBird.percentage) === pct) {
      return {
        percentage: pct,
        name: 'Early Bird Discount',
        label: `Early Bird Discount (${pct}% OFF)`,
      };
    }
  }

  return {
    percentage: pct,
    name: 'Promotional Discount',
    label: `Promotional Discount (${pct}% OFF)`,
  };
}

export interface BookingPaymentSummary {
  isPartialCod: boolean;
  paymentMode: 'partial_cod' | 'full_online';
  paymentModeLabel: string;
  shortBadgeLabel: string;
  paidPercentage: number;
  paidOnlineAmount: number;
  remainingCodAmount: number;
  totalBookingAmount: number;
}

/**
 * Derives whether a booking was paid via Full Payment (100%) or Partial COD (e.g. 30%, 40%, 50%)
 * by comparing payment_transfers.total_amount (actual online charge) against bookings.total_price.
 */
export function getBookingPaymentSummary(booking: any): BookingPaymentSummary {
  const totalBookingAmount = Number(booking?.total_price || 0);
  const transfer = Array.isArray(booking?.payment_transfers)
    ? booking.payment_transfers[0]
    : booking?.payment_transfers;

  const transferAmount =
    transfer?.total_amount !== undefined && transfer?.total_amount !== null
      ? Number(transfer.total_amount)
      : null;

  if (
    transferAmount !== null &&
    totalBookingAmount > 0 &&
    transferAmount > 0 &&
    transferAmount < totalBookingAmount - 1
  ) {
    const matchedTier = [30, 40, 50].find(
      (pct) => Math.max(1, Math.round((totalBookingAmount * pct) / 100)) === transferAmount
    );
    const paidPercentage = matchedTier ?? Math.round((transferAmount / totalBookingAmount) * 100);
    const remainingCodAmount = Math.max(0, totalBookingAmount - transferAmount);
    return {
      isPartialCod: true,
      paymentMode: 'partial_cod',
      paymentModeLabel: `Partial COD (${paidPercentage}% Paid)`,
      shortBadgeLabel: `Partial COD · ${paidPercentage}%`,
      paidPercentage,
      paidOnlineAmount: transferAmount,
      remainingCodAmount,
      totalBookingAmount,
    };
  }

  return {
    isPartialCod: false,
    paymentMode: 'full_online',
    paymentModeLabel: 'Full Payment (100%)',
    shortBadgeLabel: 'Full Payment · 100%',
    paidPercentage: 100,
    paidOnlineAmount: totalBookingAmount,
    remainingCodAmount: 0,
    totalBookingAmount,
  };
}
