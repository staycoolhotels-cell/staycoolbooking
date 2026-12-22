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
  shortStay?: {
    enabled?: boolean;
    percentage?: number;
    maxNights?: number;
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
  newListingPromotion?: {
    enabled?: boolean;
    percentage?: number;
    maxBookings?: number;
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
  totalBookings?: number;
  discounts?: PropertyDiscounts | null;
}

export interface CalculatedDiscount {
  amount: number;
  percentage: number;
  label: string;
  hasDiscount: boolean;
  type: 'festival' | 'specialOffer' | 'longStay' | 'shortStay' | 'earlyBird' | 'newListing' | 'bulk' | 'none';
}

export interface ActiveDiscountItem {
  id: 'festival' | 'specialOffer' | 'longStay' | 'shortStay' | 'earlyBird' | 'newListing';
  title: string;
  badgeText: string;
  conditionText: string;
}

/**
 * Parses a date or yyyy-MM-dd string into a local midnight Date object.
 */
function parseLocalDate(dateInput: Date | string): Date | null {
  try {
    if (dateInput instanceof Date) {
      if (isNaN(dateInput.getTime())) return null;
      const d = new Date(dateInput);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    if (typeof dateInput === 'string') {
      const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateInput.trim());
      if (isoMatch) {
        return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
      }
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return null;
      d.setHours(0, 0, 0, 0);
      return d;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Checks whether a special offer's activeUntil date is still valid (inclusive of today).
 */
function isSpecialOfferValid(activeUntil?: string): boolean {
  if (!activeUntil) return true;
  const expiry = parseLocalDate(activeUntil);
  if (!expiry) return true;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return expiry >= today;
}

/**
 * Returns all currently active promotional discounts configured by the host.
 */
export function getActiveDiscounts(discounts: PropertyDiscounts | null, totalBookings: number = 0): ActiveDiscountItem[] {
  if (!discounts || typeof discounts !== 'object') return [];
  const items: ActiveDiscountItem[] = [];

  if (discounts.newListingPromotion?.enabled) {
    const maxB = Number(discounts.newListingPromotion.maxBookings) || 3;
    if (totalBookings < maxB) {
      const pct = Math.min(90, Math.max(0, Number(discounts.newListingPromotion.percentage) || 20));
      const remaining = maxB - totalBookings;
      if (pct > 0) {
        items.push({
          id: 'newListing',
          title: 'New Listing Promotion',
          badgeText: `${pct}% OFF`,
          conditionText: `For next ${remaining} ${remaining === 1 ? 'booking' : 'bookings'}`,
        });
      }
    }
  }

  if (discounts.earlyBird?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.earlyBird.percentage) || 0));
    const days = Number(discounts.earlyBird.daysInAdvance) || 30;
    if (pct > 0) {
      items.push({
        id: 'earlyBird',
        title: 'Early Bird Discount',
        badgeText: `${pct}% OFF`,
        conditionText: `Book ${days}+ days in advance`,
      });
    }
  }

  if (discounts.longStay?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.longStay.percentage) || 0));
    const minNights = Number(discounts.longStay.minNights) || 7;
    if (pct > 0) {
      items.push({
        id: 'longStay',
        title: 'Long Stay Discount',
        badgeText: `${pct}% OFF`,
        conditionText: `Stay ${minNights}+ nights`,
      });
    }
  }

  if (discounts.shortStay?.enabled) {
    const pct = Math.min(15, Math.max(5, Number(discounts.shortStay.percentage) || 10));
    const maxNights = Math.min(6, Math.max(1, Number(discounts.shortStay.maxNights) || 6));
    items.push({
      id: 'shortStay',
      title: 'Short Stay Discount',
      badgeText: `${pct}% OFF`,
      conditionText: `Stays under 7 nights (1–${maxNights} nights)`,
    });
  }

  if (discounts.specialOffer?.enabled && isSpecialOfferValid(discounts.specialOffer.activeUntil)) {
    const val = Number(discounts.specialOffer.value) || 0;
    if (val > 0) {
      const badgeText =
        discounts.specialOffer.type === 'fixed'
          ? `₹${val.toLocaleString('en-IN')} OFF`
          : `${Math.min(90, val)}% OFF`;
      const expiryLabel = discounts.specialOffer.activeUntil
        ? `Valid until ${discounts.specialOffer.activeUntil}`
        : 'Limited-time offer on all bookings';
      items.push({
        id: 'specialOffer',
        title: 'Special Offer',
        badgeText,
        conditionText: expiryLabel,
      });
    }
  }

  if (discounts.festival?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.festival.percentage) || 0));
    const name = discounts.festival.festivalName || 'Festival';
    if (pct > 0) {
      items.push({
        id: 'festival',
        title: `${name} Discount`,
        badgeText: `${pct}% OFF`,
        conditionText: `Festival special (${name})`,
      });
    }
  }

  return items;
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
  if (raw && typeof raw === 'object' && (raw.festival || raw.longStay || raw.earlyBird || raw.specialOffer || raw.newListingPromotion)) {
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
  basePrice: number = 1000,
  totalBookings: number = 0
): { percentage: number; label: string; hasDiscount: boolean; type: 'festival' | 'specialOffer' | 'longStay' | 'earlyBird' | 'newListing' | 'none' } {
  if (!discounts || typeof discounts !== 'object') {
    return { percentage: 0, label: '', hasDiscount: false, type: 'none' };
  }

  let bestPct = 0;
  let bestLabel = '';
  let bestType: 'festival' | 'specialOffer' | 'longStay' | 'shortStay' | 'earlyBird' | 'newListing' | 'none' = 'none';

  // 0. New Listing Promotion
  if (discounts.newListingPromotion?.enabled) {
    const maxB = Number(discounts.newListingPromotion.maxBookings) || 3;
    if (totalBookings < maxB) {
      const pct = Math.min(90, Math.max(0, Number(discounts.newListingPromotion.percentage) || 20));
      if (pct > bestPct) {
        bestPct = pct;
        bestLabel = `${pct}% Off New Listing Promotion`;
        bestType = 'newListing';
      }
    }
  }

  // 1. Festival discount
  if (discounts.festival?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.festival.percentage) || 0));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off during ${discounts.festival.festivalName || 'Festival'}`;
      bestType = 'festival';
    }
  }

  // 2. Special offer
  if (discounts.specialOffer?.enabled && isSpecialOfferValid(discounts.specialOffer.activeUntil)) {
    if (discounts.specialOffer.type === 'percentage') {
      const pct = Math.min(90, Math.max(0, Number(discounts.specialOffer.value) || 0));
      if (pct > bestPct) {
        bestPct = pct;
        bestLabel = `${pct}% Off Limited Offer`;
        bestType = 'specialOffer';
      }
    } else {
      const fixedVal = Number(discounts.specialOffer.value) || 0;
      const equivPct = Math.min(90, Math.round((fixedVal / (basePrice || 1)) * 100));
      if (equivPct > bestPct) {
        bestPct = equivPct;
        bestLabel = `₹${fixedVal.toLocaleString('en-IN')} Off Special Offer`;
        bestType = 'specialOffer';
      }
    }
  }

  // 3. Long stay
  if (discounts.longStay?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.longStay.percentage) || 0));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off for ${discounts.longStay.minNights || 7}+ Nights`;
      bestType = 'longStay';
    }
  }

  // 3b. Short stay (< 7 nights, 5% - 15%)
  if (discounts.shortStay?.enabled) {
    const pct = Math.min(15, Math.max(5, Number(discounts.shortStay.percentage) || 10));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off Short Stay (< 7 Nights)`;
      bestType = 'shortStay';
    }
  }

  // 4. Early bird
  if (discounts.earlyBird?.enabled) {
    const pct = Math.min(90, Math.max(0, Number(discounts.earlyBird.percentage) || 0));
    if (pct > bestPct) {
      bestPct = pct;
      bestLabel = `${pct}% Off Advance Booking`;
      bestType = 'earlyBird';
    }
  }

  return {
    percentage: bestPct,
    label: bestLabel,
    hasDiscount: bestPct > 0,
    type: bestType,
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
  totalBookings = 0,
  discounts = null,
}: CalculateDiscountParams): CalculatedDiscount {
  if (baseTotal <= 0) {
    return { amount: 0, percentage: 0, label: '', hasDiscount: false, type: 'none' };
  }

  const candidates: CalculatedDiscount[] = [];

  // 0. Check New Listing Promotion
  if (discounts?.newListingPromotion?.enabled) {
    const maxB = Number(discounts.newListingPromotion.maxBookings) || 3;
    if (totalBookings < maxB) {
      const pct = Math.min(90, Math.max(0, Number(discounts.newListingPromotion.percentage) || 20));
      if (pct > 0) {
        const amount = Math.round(baseTotal * (pct / 100));
        candidates.push({
          amount,
          percentage: pct,
          label: `${pct}% Off New Listing Promotion`,
          hasDiscount: true,
          type: 'newListing',
        });
      }
    }
  }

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
  if (discounts?.specialOffer?.enabled && isSpecialOfferValid(discounts.specialOffer.activeUntil)) {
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

  // C2. Check Short Stay Discount (below 7 nights, 5% to 15%)
  if (discounts?.shortStay?.enabled) {
    const maxNights = Math.min(6, Math.max(1, Number(discounts.shortStay.maxNights) || 6));
    if (nights >= 1 && nights <= maxNights && nights < 7) {
      const pct = Math.min(15, Math.max(5, Number(discounts.shortStay.percentage) || 10));
      const amount = Math.round(baseTotal * (pct / 100));
      candidates.push({
        amount,
        percentage: pct,
        label: `${pct}% Off Short Stay (< 7 Nights)`,
        hasDiscount: true,
        type: 'shortStay',
      });
    }
  }

  // D. Check Early Bird Discount
  if (discounts?.earlyBird?.enabled && checkInDate) {
    const checkInZero = parseLocalDate(checkInDate);
    if (checkInZero) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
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
