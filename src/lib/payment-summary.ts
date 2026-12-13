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
    const paidPercentage = Math.round((transferAmount / totalBookingAmount) * 100);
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
