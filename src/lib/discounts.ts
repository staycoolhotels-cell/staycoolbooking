export interface PropertyDiscounts {
  earlyBird?: {
    enabled?: boolean;
    percentage?: number;
    daysInAdvance?: number;
  };
  longStay?: {
    enabled?: boolean;
    percentage?: number;
    minNights?: number;
  };
  specialOffer?: {
    enabled?: boolean;
    type?: 'percentage' | 'fixed';
    value?: number;
    activeUntil?: string;
  };
  festival?: {
    enabled?: boolean;
    percentage?: number;
    festivalName?: string;
  };
}

export interface CalculateDiscountParams {
  baseTotal: number;
  nights?: number;
  checkInDate?: Date | string | null;
  bookingType?: 'single' | 'bulk';
  roomsToBook?: number;
  totalRooms?: number;
  bulkBookingDiscount?: number;
  discounts?: PropertyDiscounts | null;
}

export interface CalculatedDiscount {
  amount: number;
  percentage: number;
  label: string;
  hasDiscount: boolean;
  type: 'festival' | 'specialOffer' | 'longStay' | 'earlyBird' | 'bulk' | 'none';
}

/**
 * Safely extracts discount configuration from a property or its amenities object.
 */
export function extractDiscounts(data: any): PropertyDiscounts | null {
  if (!data) return null;
  const raw =
    data.room_type_amenities?._discounts ||
    data._discounts ||
    data.discounts ||
    data;
  if (raw && typeof raw === 'object' && (raw.festival || raw.longStay || raw.earlyBird || raw.specialOffer)) {
    return raw as PropertyDiscounts;
  }
  return null;
}

/**
 * Calculates preview discount percentage and label for property cards or header prices
 * when exact dates/nights might not be selected yet.
 */
export function getPreviewDiscount(
  discounts: PropertyDiscounts | null,
  basePrice: number = 1000
): { percentage: number; label: string; hasDiscount: boolean } {
  if (!discounts || typeof discounts !== 'object') {
    return { percentage: 0, label: '', hasDiscount: false };
  }

  let bestPct = 0;
  let bestLabel = '';

  // 1. Festival discount
  if (discounts.festival?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.festival.percentage) || 0));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off during ${discounts.festival.festivalName || 'Festival'}`;
    }
  }

  // 2. Special offer
  if (discounts.specialOffer?.enabled) {
    let isValid = true;
    if (discounts.specialOffer.activeUntil) {
      const expiry = new Date(discounts.specialOffer.activeUntil);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (!isNaN(expiry.getTime()) && expiry < today) {
        isValid = false;
      }
    }

    if (isValid) {
      if (discounts.specialOffer.type === 'percentage') {
        const pct = Math.min(90, Math.max(0, Number(discounts.specialOffer.value) || 0));
        if (pct > bestPct) {
          bestPct = pct;
          bestLabel = `${pct}% Off Limited Offer`;
        }
      } else {
        const fixedVal = Number(discounts.specialOffer.value) || 0;
        const equivPct = Math.min(90, Math.round((fixedVal / (basePrice || 1)) * 100));
        if (equivPct > bestPct) {
          bestPct = equivPct;
          bestLabel = `₹${fixedVal.toLocaleString('en-IN')} Off Special Offer`;
        }
      }
    }
  }

  // 3. Long stay
  if (discounts.longStay?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.longStay.percentage) || 0));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off for ${discounts.longStay.minNights || 7}+ Nights`;
    }
  }

  // 4. Early bird
  if (discounts.earlyBird?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.earlyBird.percentage) || 0));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off Advance Booking`;
    }
  }

  return {
    percentage: bestPct,
    label: bestLabel,
    hasDiscount: bestPct > 0,
  };
}

/**
 * Calculates the exact applicable discount for a booking based on dates, nights, and stay parameters.
 * Picks the most advantageous discount for the guest among all eligible promotions.
 */
export function calculateApplicableDiscount({
  baseTotal,
  nights = 1,
  checkInDate = null,
  bookingType = 'single',
  roomsToBook = 1,
  totalRooms = 1,
  bulkBookingDiscount = 10,
  discounts = null,
}: CalculateDiscountParams): CalculatedDiscount {
  if (baseTotal <= 0) {
    return { amount: 0, percentage: 0, label: '', hasDiscount: false, type: 'none' };
  }

  const candidates: CalculatedDiscount[] = [];

  // A. Check Festival Discount
  if (discounts?.festival?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.festival.percentage) || 0));
    if (pct > 0) {
      const amount = Math.round(baseTotal * (pct / 100));
      candidates.push({
        amount,
        percentage: pct,
        label: `${pct}% Off during ${discounts.festival.festivalName || 'Festival'}`,
        hasDiscount: true,
        type: 'festival',
      });
    }
  }

  // B. Check Special Offer
  if (discounts?.specialOffer?.enabled) {
    let isValid = true;
    if (discounts.specialOffer.activeUntil) {
      const expiry = new Date(discounts.specialOffer.activeUntil);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (!isNaN(expiry.getTime()) && expiry < today) {
        isValid = false;
      }
    }

    if (isValid) {
      if (discounts.specialOffer.type === 'percentage') {
        const pct = Math.min(90, Math.max(0, Number(discounts.specialOffer.value) || 0));
        if (pct > 0) {
          const amount = Math.round(baseTotal * (pct / 100));
          candidates.push({
            amount,
            percentage: pct,
            label: `${pct}% Off Special Offer`,
            hasDiscount: true,
            type: 'specialOffer',
          });
        }
      } else {
        const fixedVal = Number(discounts.specialOffer.value) || 0;
        if (fixedVal > 0) {
          const amount = Math.min(fixedVal, Math.round(baseTotal * 0.9));
          const percentage = Math.min(90, Math.round((amount / baseTotal) * 100));
          candidates.push({
            amount,
            percentage,
            label: `₹${fixedVal.toLocaleString('en-IN')} Off Special Offer`,
            hasDiscount: true,
            type: 'specialOffer',
          });
        }
      }
    }
  }

  // C. Check Long Stay Discount
  if (discounts?.longStay?.enabled) {
    const minNights = Number(discounts.longStay.minNights) || 7;
    if (nights >= minNights) {
      const pct = Math.min(90, Math.max(0, Number(discounts.longStay.percentage) || 0));
      if (pct > 0) {
        const amount = Math.round(baseTotal * (pct / 100));
        candidates.push({
          amount,
          percentage: pct,
          label: `${pct}% Off Long Stay (${minNights}+ Nights)`,
          hasDiscount: true,
          type: 'longStay',
        });
      }
    }
  }

  // D. Check Early Bird Discount
  if (discounts?.earlyBird?.enabled && checkInDate) {
    try {
      const checkInObj = typeof checkInDate === 'string' ? new Date(checkInDate) : checkInDate;
      if (!isNaN(checkInObj.getTime())) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const checkInZero = new Date(checkInObj);
        checkInZero.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((checkInZero.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        const reqDays = Number(discounts.earlyBird.daysInAdvance) || 30;

        if (diffDays >= reqDays) {
          const pct = Math.min(90, Math.max(0, Number(discounts.earlyBird.percentage) || 0));
          if (pct > 0) {
            const amount = Math.round(baseTotal * (pct / 100));
            candidates.push({
              amount,
              percentage: pct,
              label: `${pct}% Off Early Bird Advance Booking (${reqDays}+ Days)`,
              hasDiscount: true,
              type: 'earlyBird',
            });
          }
        }
      }
    } catch {
      // Ignore date parse errors
    }
  }

  // E. Check Bulk Booking Discount
  if (bookingType === 'bulk') {
    let bulkPct = 0;
    if (bulkBookingDiscount !== undefined && bulkBookingDiscount !== null) {
      bulkPct = Number(bulkBookingDiscount) || 0;
    } else {
      if (roomsToBook === totalRooms && totalRooms > 1) {
        bulkPct = 10;
      } else if (roomsToBook >= 5) {
        bulkPct = 5;
      }
    }

    if (bulkPct > 0) {
      const amount = Math.round(baseTotal * (bulkPct / 100));
      candidates.push({
        amount,
        percentage: bulkPct,
        label: `Bulk Booking Discount (${bulkPct}% Off)`,
        hasDiscount: true,
        type: 'bulk',
      });
    }
  }

  // Select the candidate with the highest discount amount
  if (candidates.length === 0) {
    return { amount: 0, percentage: 0, label: '', hasDiscount: false, type: 'none' };
  }

  candidates.sort((a, b) => b.amount - a.amount);
  return candidates[0];
}
