'use client';

import React, { useState, useEffect } from 'react';
import {
  Tag,
  Calendar,
  Luggage,
  Award,
  Sparkles,
  Clock,
  Lightbulb,
  Eye,
  Check,
  MapPin,
  ChevronDown,
  Save,
  Building2,
  BadgePercent,
  PartyPopper
} from 'lucide-react';
import { toast } from 'sonner';
import { motion } from 'framer-motion';

export interface PropertyDiscounts {
  earlyBird: {
    enabled: boolean;
    percentage: number;
    daysInAdvance: number;
  };
  longStay: {
    enabled: boolean;
    percentage: number;
    minNights: number;
  };
  shortStay: {
    enabled: boolean;
    percentage: number;
    maxNights: number;
  };
  specialOffer: {
    enabled: boolean;
    type: 'percentage' | 'fixed';
    value: number;
    activeUntil: string;
  };
  festival: {
    enabled: boolean;
    percentage: number;
    festivalName: string;
  };
}

export const DEFAULT_DISCOUNTS: PropertyDiscounts = {
  earlyBird: {
    enabled: true,
    percentage: 10,
    daysInAdvance: 30,
  },
  longStay: {
    enabled: true,
    percentage: 15,
    minNights: 7,
  },
  shortStay: {
    enabled: false,
    percentage: 10,
    maxNights: 6,
  },
  specialOffer: {
    enabled: true,
    type: 'percentage',
    value: 15,
    activeUntil: '2026-11-30',
  },
  festival: {
    enabled: true,
    percentage: 20,
    festivalName: 'Diwali',
  },
};

interface DiscountsOffersProps {
  properties: any[];
  onUpdate?: () => void;
}

function DiscountNumberInput({
  value,
  onChange,
  min = 1,
  max,
  className = 'w-10 text-center font-bold text-white text-sm bg-transparent focus:outline-none',
}: {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState<string>(value > 0 ? String(value) : '');

  useEffect(() => {
    setDraft((prev) => {
      if (prev === '' && value === 0) return '';
      return String(value);
    });
  }, [value]);

  return (
    <input
      type="text"
      inputMode="numeric"
      value={draft}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '');
        if (digits === '') {
          setDraft('');
          onChange(0);
          return;
        }
        let num = parseInt(digits, 10);
        if (max !== undefined && num > max) num = max;
        setDraft(String(num));
        onChange(num);
      }}
      onBlur={() => {
        const num = parseInt(draft, 10);
        if (isNaN(num) || num < min) {
          setDraft(String(min));
          onChange(min);
        } else {
          const clamped = max !== undefined ? Math.min(max, num) : num;
          setDraft(String(clamped));
          onChange(clamped);
        }
      }}
      className={className}
    />
  );
}

export default function DiscountsOffers({ properties = [], onUpdate }: DiscountsOffersProps) {
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    properties.length > 0 ? properties[0].id : ''
  );
  const [isSaving, setIsSaving] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Selected property object
  const selectedProperty = properties.find((p) => p.id === selectedPropertyId) || properties[0] || null;

  // Extract saved discounts from selected property or use defaults
  const getInitialDiscounts = (prop: any): PropertyDiscounts => {
    if (!prop) return DEFAULT_DISCOUNTS;
    const saved = prop.room_type_amenities?._discounts || prop.discounts;
    if (saved && typeof saved === 'object') {
      return {
        earlyBird: {
          enabled: saved.earlyBird?.enabled ?? DEFAULT_DISCOUNTS.earlyBird.enabled,
          percentage: Number(saved.earlyBird?.percentage) || DEFAULT_DISCOUNTS.earlyBird.percentage,
          daysInAdvance: Number(saved.earlyBird?.daysInAdvance) || DEFAULT_DISCOUNTS.earlyBird.daysInAdvance,
        },
        longStay: {
          enabled: saved.longStay?.enabled ?? DEFAULT_DISCOUNTS.longStay.enabled,
          percentage: Number(saved.longStay?.percentage) || DEFAULT_DISCOUNTS.longStay.percentage,
          minNights: Number(saved.longStay?.minNights) || DEFAULT_DISCOUNTS.longStay.minNights,
        },
        shortStay: {
          enabled: saved.shortStay?.enabled ?? DEFAULT_DISCOUNTS.shortStay.enabled,
          percentage: Math.min(15, Math.max(5, Number(saved.shortStay?.percentage) || DEFAULT_DISCOUNTS.shortStay.percentage)),
          maxNights: Math.min(6, Math.max(1, Number(saved.shortStay?.maxNights) || DEFAULT_DISCOUNTS.shortStay.maxNights)),
        },
        specialOffer: {
          enabled: saved.specialOffer?.enabled ?? DEFAULT_DISCOUNTS.specialOffer.enabled,
          type: saved.specialOffer?.type || DEFAULT_DISCOUNTS.specialOffer.type,
          value: Number(saved.specialOffer?.value) || DEFAULT_DISCOUNTS.specialOffer.value,
          activeUntil: saved.specialOffer?.activeUntil || DEFAULT_DISCOUNTS.specialOffer.activeUntil,
        },
        festival: {
          enabled: saved.festival?.enabled ?? DEFAULT_DISCOUNTS.festival.enabled,
          percentage: Number(saved.festival?.percentage) || DEFAULT_DISCOUNTS.festival.percentage,
          festivalName: saved.festival?.festivalName || DEFAULT_DISCOUNTS.festival.festivalName,
        },
      };
    }
    return DEFAULT_DISCOUNTS;
  };

  const [discounts, setDiscounts] = useState<PropertyDiscounts>(() => getInitialDiscounts(selectedProperty));

  // Bulk booking discount state (stored on properties.bulk_booking_discount, max 10%, disabled for single-unit properties)
  const checkIsSingleUnit = (prop: any): boolean => {
    if (!prop) return false;
    const tierLower = String(prop.tier || prop.type || '').toLowerCase().trim();
    const rTypes: string[] = Array.isArray(prop.room_types) ? prop.room_types : [];
    return (
      ['home stay', 'villa'].includes(tierLower) ||
      rTypes.includes('Entire Resort') ||
      rTypes.includes('Entire Apartment')
    );
  };

  const isSingleUnitProperty = checkIsSingleUnit(selectedProperty);

  const getInitialBulkDiscount = (prop: any) => {
    if (!prop || checkIsSingleUnit(prop)) {
      return { enabled: false, percentage: 10 };
    }
    const raw = prop.bulk_booking_discount;
    if (raw === 0 || raw === '0') {
      return { enabled: false, percentage: 10 };
    }
    const num = raw !== undefined && raw !== null ? Number(raw) : 10;
    return {
      enabled: num > 0,
      percentage: num > 0 ? Math.min(10, Math.max(1, num)) : 10,
    };
  };

  const [bulkDiscount, setBulkDiscount] = useState<{ enabled: boolean; percentage: number }>(() =>
    getInitialBulkDiscount(selectedProperty)
  );

  // Update form state when selected property changes
  useEffect(() => {
    if (selectedProperty) {
      setDiscounts(getInitialDiscounts(selectedProperty));
      setBulkDiscount(getInitialBulkDiscount(selectedProperty));
    }
  }, [selectedProperty?.id]);

  // If no selected property yet but properties list loaded
  useEffect(() => {
    if (!selectedPropertyId && properties.length > 0) {
      setSelectedPropertyId(properties[0].id);
    }
  }, [properties, selectedPropertyId]);

  // Base price of selected property
  const basePrice = Math.max(
    100,
    Number(
      selectedProperty?.price_per_night ||
      selectedProperty?.standard_price ||
      selectedProperty?.price ||
      1000
    )
  );

  // Determine highest effective discount for the preview
  let effectiveDiscountPct = 0;
  let activeDiscountLabel = 'No active discount';

  if (discounts.festival.enabled && discounts.festival.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = Math.min(90, discounts.festival.percentage);
    activeDiscountLabel = `${discounts.festival.percentage}% Off during ${discounts.festival.festivalName}`;
  }
  if (discounts.longStay.enabled && discounts.longStay.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = Math.min(90, discounts.longStay.percentage);
    activeDiscountLabel = `${discounts.longStay.percentage}% Off for ${discounts.longStay.minNights}+ nights`;
  }
  if (discounts.shortStay.enabled && discounts.shortStay.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = Math.min(15, Math.max(5, discounts.shortStay.percentage));
    activeDiscountLabel = `${effectiveDiscountPct}% Off for stays under 7 nights`;
  }
  if (discounts.earlyBird.enabled && discounts.earlyBird.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = Math.min(90, discounts.earlyBird.percentage);
    activeDiscountLabel = `${discounts.earlyBird.percentage}% Off for advance bookings`;
  }
  if (discounts.specialOffer.enabled) {
    if (discounts.specialOffer.type === 'percentage') {
      const pct = Math.min(90, discounts.specialOffer.value);
      if (pct > effectiveDiscountPct) {
        effectiveDiscountPct = pct;
        activeDiscountLabel = `${pct}% Off on all bookings`;
      }
    } else {
      const fixedAmt = Math.min(discounts.specialOffer.value, Math.round(basePrice * 0.9));
      const fixedEquivalentPct = Math.min(90, Math.round((fixedAmt / (basePrice || 1)) * 100));
      if (fixedEquivalentPct > effectiveDiscountPct) {
        effectiveDiscountPct = fixedEquivalentPct;
        activeDiscountLabel = `₹${discounts.specialOffer.value} Off on all bookings`;
      }
    }
  }

  // Ensure effectiveDiscountPct never exceeds 90%
  effectiveDiscountPct = Math.min(90, Math.max(0, effectiveDiscountPct));

  const discountedPrice = Math.max(
    1,
    Math.round(basePrice * (1 - effectiveDiscountPct / 100))
  );

  // Format date helper
  const formatDisplayDate = (dStr: string) => {
    try {
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return '30 Nov 2026';
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return '30 Nov 2026';
    }
  };

  // Save handler
  const handleSaveDiscounts = async () => {
    if (!selectedProperty) {
      toast.error('Please select a property first.');
      return;
    }

    setIsSaving(true);
    try {
      const existingAmenities = selectedProperty.room_type_amenities || {};
      const existingDiscounts = existingAmenities._discounts || {};
      const updatedRoomTypeAmenities = {
        ...existingAmenities,
        _discounts: {
          ...existingDiscounts,
          ...discounts,
        },
      };

      const bulkDiscountValue = isSingleUnitProperty
        ? 0
        : bulkDiscount.enabled
        ? Math.min(10, Math.max(1, Number(bulkDiscount.percentage) || 10))
        : 0;

      const res = await fetch('/api/properties/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: selectedProperty.id,
          updatePayload: {
            room_type_amenities: updatedRoomTypeAmenities,
            bulk_booking_discount: bulkDiscountValue,
          },
        }),
      });

      const json = await res.json();
      if (!res.ok || json.error) {
        throw new Error(json.error || 'Failed to update discounts');
      }

      toast.success(`Discounts & offers saved for ${selectedProperty.title || selectedProperty.name || 'property'}!`);
      if (onUpdate) {
        onUpdate();
      }
    } catch (err: any) {
      console.error('Error saving discounts:', err);
      toast.error(err?.message || 'Failed to save discounts. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!properties || properties.length === 0) {
    return (
      <div className="bg-[#0e131c]/90 rounded-2xl p-8 border border-white/10 text-center max-w-lg mx-auto my-12 shadow-2xl backdrop-blur-xl">
        <Building2 className="w-12 h-12 text-blue-400 mx-auto mb-3 opacity-60" />
        <h3 className="text-lg font-bold text-white">No Properties Found</h3>
        <p className="text-sm text-zinc-400 mt-1">Please add a property before setting up discounts and promotional offers.</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12 text-zinc-100 font-sans">
      {/* 0. PROPERTY SELECTOR BAR (Host Multi-Property Management) */}
      <div className="bg-[#0e131c]/90 rounded-2xl p-4 sm:p-5 border border-white/10 shadow-2xl backdrop-blur-xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 overflow-hidden">
        <div className="flex items-center gap-3 w-full sm:w-auto min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block">
              Manage Discounts For Property
            </label>
            <div className="relative mt-0.5 w-full max-w-md">
              <select
                value={selectedPropertyId}
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                className="w-full max-w-full truncate appearance-none bg-zinc-900 hover:bg-zinc-800 text-white font-bold text-sm sm:text-base py-1.5 pl-3 pr-8 rounded-xl border border-white/10 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors cursor-pointer"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id} className="bg-zinc-900 text-white">
                    {p.title || p.name || 'Unnamed Property'} {p.tier ? `(${p.tier})` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <button
          onClick={handleSaveDiscounts}
          disabled={isSaving}
          className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 active:scale-95 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(37,99,235,0.3)] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{isSaving ? 'Saving...' : 'Save & Apply Discounts'}</span>
        </button>
      </div>

      {/* 2-COLUMN MAIN CONTENT (Left: Settings, Right: Live Preview) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: 4 Discount Cards + Header + Pro Tip */}
        <div className="lg:col-span-8 space-y-4">
          {/* Main Header Container */}
          <div className="bg-[#0e131c]/90 rounded-2xl p-5 sm:p-6 border border-white/10 shadow-2xl backdrop-blur-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(37,99,235,0.4)]">
                <Tag className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-tight">
                  Discounts & Offers
                </h1>
                <p className="text-xs sm:text-sm text-zinc-400 mt-0.5">
                  Add attractive discounts to get more bookings
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <span className="px-3.5 py-1.5 bg-blue-500/15 border border-blue-500/30 text-blue-300 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-inner">
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                <span>More Bookings Guaranteed!</span>
              </span>
            </div>
          </div>

          {/* CARD 1: EARLY BIRD DISCOUNT */}
          <div className="bg-[#0e131c]/90 rounded-2xl p-4 sm:p-5 border border-white/10 shadow-xl backdrop-blur-xl hover:border-blue-500/30 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">Early Bird Discount</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Offer a discount for bookings made in advance.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input */}
                  <div className="flex items-center border border-zinc-700/80 rounded-xl overflow-hidden bg-zinc-900/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                    <DiscountNumberInput
                      value={discounts.earlyBird.percentage}
                      max={90}
                      onChange={(val) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          earlyBird: { ...prev.earlyBird, percentage: val },
                        }))
                      }
                    />
                    <span className="text-zinc-400 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-zinc-400 font-medium whitespace-nowrap">for bookings made</span>

                  {/* Days in advance dropdown */}
                  <div className="relative">
                    <select
                      value={discounts.earlyBird.daysInAdvance}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          earlyBird: { ...prev.earlyBird, daysInAdvance: parseInt(e.target.value) },
                        }))
                      }
                      className="appearance-none bg-zinc-900 border border-zinc-700/80 rounded-xl px-3 py-1.5 pr-7 text-xs font-bold text-zinc-200 hover:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="7" className="bg-zinc-900 text-white">7 days</option>
                      <option value="14" className="bg-zinc-900 text-white">14 days</option>
                      <option value="30" className="bg-zinc-900 text-white">30 days</option>
                      <option value="45" className="bg-zinc-900 text-white">45 days</option>
                      <option value="60" className="bg-zinc-900 text-white">60 days</option>
                      <option value="90" className="bg-zinc-900 text-white">90 days</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  onClick={() =>
                    setDiscounts((prev) => ({
                      ...prev,
                      earlyBird: { ...prev.earlyBird, enabled: !prev.earlyBird.enabled },
                    }))
                  }
                  className={`w-12 h-6 rounded-full transition-all relative flex items-center p-0.5 shrink-0 ${
                    discounts.earlyBird.enabled
                      ? 'bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                      : 'bg-zinc-800 border border-zinc-700'
                  }`}
                  aria-label="Toggle Early Bird Discount"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                      discounts.earlyBird.enabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* CARD 2: LONG STAY DISCOUNT */}
          <div className="bg-[#0e131c]/90 rounded-2xl p-4 sm:p-5 border border-white/10 shadow-xl backdrop-blur-xl hover:border-blue-500/30 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <Luggage className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">Long Stay Discount</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Give a discount for longer stays.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input */}
                  <div className="flex items-center border border-zinc-700/80 rounded-xl overflow-hidden bg-zinc-900/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                    <DiscountNumberInput
                      value={discounts.longStay.percentage}
                      max={90}
                      onChange={(val) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          longStay: { ...prev.longStay, percentage: val },
                        }))
                      }
                    />
                    <span className="text-zinc-400 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-zinc-400 font-medium whitespace-nowrap">for stays of</span>

                  {/* Nights dropdown */}
                  <div className="relative">
                    <select
                      value={discounts.longStay.minNights}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          longStay: { ...prev.longStay, minNights: parseInt(e.target.value) },
                        }))
                      }
                      className="appearance-none bg-zinc-900 border border-zinc-700/80 rounded-xl px-3 py-1.5 pr-7 text-xs font-bold text-zinc-200 hover:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="3" className="bg-zinc-900 text-white">3+ nights</option>
                      <option value="5" className="bg-zinc-900 text-white">5+ nights</option>
                      <option value="7" className="bg-zinc-900 text-white">7+ nights</option>
                      <option value="14" className="bg-zinc-900 text-white">14+ nights</option>
                      <option value="28" className="bg-zinc-900 text-white">28+ nights</option>
                      <option value="30" className="bg-zinc-900 text-white">30+ nights</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  onClick={() =>
                    setDiscounts((prev) => ({
                      ...prev,
                      longStay: { ...prev.longStay, enabled: !prev.longStay.enabled },
                    }))
                  }
                  className={`w-12 h-6 rounded-full transition-all relative flex items-center p-0.5 shrink-0 ${
                    discounts.longStay.enabled
                      ? 'bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                      : 'bg-zinc-800 border border-zinc-700'
                  }`}
                  aria-label="Toggle Long Stay Discount"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                      discounts.longStay.enabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* CARD 2B: SHORT STAY DISCOUNT (< 7 NIGHTS, 5% - 15%) */}
          <div className="bg-[#0e131c]/90 rounded-2xl p-4 sm:p-5 border border-white/10 shadow-xl backdrop-blur-xl hover:border-emerald-500/30 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">Short Stay Discount</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Give 5%–15% discount for stays under 7 nights.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input (5% - 15%) */}
                  <div className="flex items-center border border-zinc-700/80 rounded-xl overflow-hidden bg-zinc-900/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500 focus-within:border-emerald-500">
                    <DiscountNumberInput
                      value={discounts.shortStay.percentage}
                      min={5}
                      max={15}
                      onChange={(val) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          shortStay: { ...prev.shortStay, percentage: val },
                        }))
                      }
                    />
                    <span className="text-zinc-400 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-zinc-400 font-medium whitespace-nowrap">for stays of</span>

                  {/* Max nights dropdown (under 7 nights) */}
                  <div className="relative">
                    <select
                      value={discounts.shortStay.maxNights}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          shortStay: { ...prev.shortStay, maxNights: parseInt(e.target.value) },
                        }))
                      }
                      className="appearance-none bg-zinc-900 border border-zinc-700/80 rounded-xl px-3 py-1.5 pr-7 text-xs font-bold text-zinc-200 hover:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="2" className="bg-zinc-900 text-white">1–2 nights</option>
                      <option value="3" className="bg-zinc-900 text-white">1–3 nights</option>
                      <option value="5" className="bg-zinc-900 text-white">1–5 nights</option>
                      <option value="6" className="bg-zinc-900 text-white">Under 7 nights (1–6)</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  onClick={() =>
                    setDiscounts((prev) => ({
                      ...prev,
                      shortStay: { ...prev.shortStay, enabled: !prev.shortStay.enabled },
                    }))
                  }
                  className={`w-12 h-6 rounded-full transition-all relative flex items-center p-0.5 shrink-0 ${
                    discounts.shortStay.enabled
                      ? 'bg-emerald-600 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                      : 'bg-zinc-800 border border-zinc-700'
                  }`}
                  aria-label="Toggle Short Stay Discount"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                      discounts.shortStay.enabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* CARD 3: SPECIAL OFFER */}
          <div className="bg-[#0e131c]/90 rounded-2xl p-4 sm:p-5 border border-white/10 shadow-xl backdrop-blur-xl hover:border-blue-500/30 transition-colors space-y-3.5">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">Special Offer</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Create a limited-time offer.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2">
                  {/* Amount / % Input */}
                  <div className="flex items-center border border-zinc-700/80 rounded-xl overflow-hidden bg-zinc-900/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                    <span className="text-zinc-400 font-bold text-xs mr-1">
                      {discounts.specialOffer.type === 'fixed' ? '₹' : ''}
                    </span>
                    <DiscountNumberInput
                      value={discounts.specialOffer.value}
                      max={discounts.specialOffer.type === 'percentage' ? 90 : undefined}
                      onChange={(val) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          specialOffer: {
                            ...prev.specialOffer,
                            value: val,
                          },
                        }))
                      }
                      className="w-14 text-center font-bold text-white text-sm bg-transparent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDiscounts((prev) => ({
                          ...prev,
                          specialOffer: {
                            ...prev.specialOffer,
                            type: prev.specialOffer.type === 'fixed' ? 'percentage' : 'fixed',
                            value: prev.specialOffer.type === 'fixed' ? 15 : 200,
                          },
                        }))
                      }
                      title="Click to toggle between Fixed ₹ and Percentage %"
                      className="text-zinc-300 hover:text-white text-xs font-bold ml-1 px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 transition-colors"
                    >
                      {discounts.specialOffer.type === 'fixed' ? '%' : '₹'}
                    </button>
                  </div>

                  <span className="text-xs text-zinc-400 font-medium whitespace-nowrap">off on all bookings</span>
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  onClick={() =>
                    setDiscounts((prev) => ({
                      ...prev,
                      specialOffer: { ...prev.specialOffer, enabled: !prev.specialOffer.enabled },
                    }))
                  }
                  className={`w-12 h-6 rounded-full transition-all relative flex items-center p-0.5 shrink-0 ${
                    discounts.specialOffer.enabled
                      ? 'bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                      : 'bg-zinc-800 border border-zinc-700'
                  }`}
                  aria-label="Toggle Special Offer"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                      discounts.specialOffer.enabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Active Until Banner (Matching Image) */}
            <div className="bg-blue-950/40 border border-blue-500/20 rounded-xl p-2.5 sm:p-3 flex items-center justify-between text-xs text-blue-200 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="font-medium">
                  This offer will be active until{' '}
                  <strong className="text-blue-300 font-bold">
                    {formatDisplayDate(discounts.specialOffer.activeUntil)}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {showDatePicker ? (
                  <input
                    type="date"
                    value={discounts.specialOffer.activeUntil}
                    onChange={(e) => {
                      if (e.target.value) {
                        setDiscounts((prev) => ({
                          ...prev,
                          specialOffer: { ...prev.specialOffer, activeUntil: e.target.value },
                        }));
                        setShowDatePicker(false);
                      }
                    }}
                    className="text-xs font-bold bg-zinc-900 border border-blue-400/40 rounded px-2 py-1 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDatePicker(true)}
                    className="text-xs font-bold text-blue-400 hover:text-blue-300 hover:underline transition-all"
                  >
                    Change Date
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* CARD 4: FESTIVAL DISCOUNT */}
          <div className="bg-[#0e131c]/90 rounded-2xl p-4 sm:p-5 border border-white/10 shadow-xl backdrop-blur-xl hover:border-purple-500/30 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
                  <PartyPopper className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white">Festival Discount</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Celebrate festivals with special prices.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input */}
                  <div className="flex items-center border border-zinc-700/80 rounded-xl overflow-hidden bg-zinc-900/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-purple-500 focus-within:border-purple-500">
                    <DiscountNumberInput
                      value={discounts.festival.percentage}
                      max={90}
                      onChange={(val) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          festival: { ...prev.festival, percentage: val },
                        }))
                      }
                    />
                    <span className="text-zinc-400 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-zinc-400 font-medium whitespace-nowrap">for bookings during</span>

                  {/* Festival dropdown + Custom input */}
                  {(() => {
                    const presetFestivals = ['Diwali', 'Sankranti', 'New Year', 'Christmas', 'Dussehra', 'Eid', 'Holi', 'Summer Holidays'];
                    const isCustomFestival = !presetFestivals.includes(discounts.festival.festivalName);
                    return (
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="relative">
                          <select
                            value={isCustomFestival ? '__custom__' : discounts.festival.festivalName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDiscounts((prev) => ({
                                ...prev,
                                festival: {
                                  ...prev.festival,
                                  festivalName: val === '__custom__' ? (isCustomFestival ? prev.festival.festivalName : '') : val,
                                },
                              }));
                            }}
                            className="appearance-none bg-zinc-900 border border-zinc-700/80 rounded-xl px-3 py-1.5 pr-7 text-xs font-bold text-zinc-200 hover:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                          >
                            <option value="Diwali" className="bg-zinc-900 text-white">Diwali</option>
                            <option value="Sankranti" className="bg-zinc-900 text-white">Sankranti / Pongal</option>
                            <option value="New Year" className="bg-zinc-900 text-white">New Year</option>
                            <option value="Christmas" className="bg-zinc-900 text-white">Christmas</option>
                            <option value="Dussehra" className="bg-zinc-900 text-white">Dussehra</option>
                            <option value="Eid" className="bg-zinc-900 text-white">Eid</option>
                            <option value="Holi" className="bg-zinc-900 text-white">Holi</option>
                            <option value="Summer Holidays" className="bg-zinc-900 text-white">Summer Special</option>
                            <option value="__custom__" className="bg-zinc-900 text-purple-300 font-bold">+ Custom Name...</option>
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>

                        {isCustomFestival && (
                          <input
                            type="text"
                            value={discounts.festival.festivalName}
                            onChange={(e) =>
                              setDiscounts((prev) => ({
                                ...prev,
                                festival: { ...prev.festival, festivalName: e.target.value },
                              }))
                            }
                            placeholder="Enter occasion name..."
                            maxLength={40}
                            autoFocus
                            className="w-36 sm:w-44 bg-zinc-900 border border-purple-500/60 rounded-xl px-3 py-1.5 text-xs font-bold text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                          />
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Toggle Switch */}
                <button
                  type="button"
                  onClick={() =>
                    setDiscounts((prev) => ({
                      ...prev,
                      festival: { ...prev.festival, enabled: !prev.festival.enabled },
                    }))
                  }
                  className={`w-12 h-6 rounded-full transition-all relative flex items-center p-0.5 shrink-0 ${
                    discounts.festival.enabled
                      ? 'bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                      : 'bg-zinc-800 border border-zinc-700'
                  }`}
                  aria-label="Toggle Festival Discount"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                      discounts.festival.enabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Row 5: Bulk Booking Discount */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors">
              {/* Info */}
              <div className="flex items-start gap-3.5 sm:max-w-[300px]">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                  <BadgePercent className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-white">Bulk Booking Discount</h3>
                    {!isSingleUnitProperty && bulkDiscount.enabled && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[9px] font-black uppercase tracking-wider text-amber-400">
                        Max 10%
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {isSingleUnitProperty
                      ? 'Only applicable to multi-unit listings (Hotels, Resorts, Apartments, Dormitories).'
                      : 'Offer a discount when guests book multiple units.'}
                  </p>
                </div>
              </div>

              {/* Controls */}
              {isSingleUnitProperty ? (
                <span className="text-[11px] font-semibold text-zinc-500 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl self-start sm:self-center">
                  Single-unit property
                </span>
              ) : (
                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center border border-zinc-700/80 rounded-xl overflow-hidden bg-zinc-900/90 px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-sky-500 focus-within:border-sky-500">
                      <DiscountNumberInput
                        value={bulkDiscount.percentage}
                        max={10}
                        onChange={(val) =>
                          setBulkDiscount((prev) => ({
                            ...prev,
                            percentage: val,
                          }))
                        }
                      />
                      <span className="text-zinc-400 text-xs font-semibold ml-1">%</span>
                    </div>

                    <span className="text-xs text-zinc-400 font-medium whitespace-nowrap">for multiple units</span>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    onClick={() =>
                      setBulkDiscount((prev) => ({
                        ...prev,
                        enabled: !prev.enabled,
                      }))
                    }
                    className={`w-12 h-6 rounded-full transition-all relative flex items-center p-0.5 shrink-0 ${
                      bulkDiscount.enabled
                        ? 'bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                        : 'bg-zinc-800 border border-zinc-700'
                    }`}
                    aria-label="Toggle Bulk Booking Discount"
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                        bulkDiscount.enabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* PRO TIP BAR (Matching Image bottom) */}
          <div className="bg-gradient-to-r from-blue-950/40 via-indigo-950/30 to-[#0e131c] border border-blue-500/20 rounded-2xl p-4 sm:p-4.5 flex items-start gap-3.5 text-zinc-200 shadow-xl backdrop-blur-xl">
            <div className="p-2 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 shrink-0 mt-0.5">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-white">
                Pro Tip:
              </p>
              <p className="text-xs sm:text-sm text-zinc-400 mt-0.5 leading-relaxed font-medium">
                Discounts can help you get more bookings and higher visibility on StayCool!
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE PREVIEW CARD (Matching Screenshot) */}
        <div className="lg:col-span-4 sticky top-28 space-y-3">
          <div className="flex items-center gap-2 px-1 text-zinc-400 font-bold text-xs uppercase tracking-wider">
            <Eye className="w-4 h-4 text-sky-400" />
            <span>Preview</span>
          </div>

          {/* Guest Facing Card Preview */}
          <div className="bg-[#0e131c]/95 rounded-2xl overflow-hidden border border-white/10 shadow-2xl backdrop-blur-xl transition-all">
            {/* Property Image Container */}
            <div className="relative w-full h-48 sm:h-52 bg-zinc-900 overflow-hidden">
              <img
                src={
                  selectedProperty?.image_url ||
                  selectedProperty?.images?.[0]?.url ||
                  'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80'
                }
                alt={selectedProperty?.title || 'Property Preview'}
                className="w-full h-full object-cover"
              />

              {/* 3D Diagonal Corner Ribbon Banner (Top-Left - Matching Homepage PropertyCard) */}
              {effectiveDiscountPct > 0 && (
                <div className="absolute top-0 left-0 w-24 h-24 overflow-hidden z-20 pointer-events-none">
                  <div
                    className="absolute -left-10 top-4 w-40 py-1 flex items-center justify-center bg-gradient-to-r from-[#990014] via-[#ff1f38] to-[#990014] shadow-xl"
                    style={{
                      transform: 'rotate(-45deg)',
                      transformOrigin: 'center center',
                      boxShadow: '0 3px 12px rgba(255, 31, 56, 0.55), 0 1px 3px rgba(0,0,0,0.7)',
                      borderTop: '1px solid rgba(255, 255, 255, 0.45)',
                      borderBottom: '1px solid rgba(0, 0, 0, 0.45)',
                    }}
                  >
                    <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                    <div className="absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-black/50 to-transparent pointer-events-none" />

                    <motion.div
                      className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/50 to-transparent skew-x-12 pointer-events-none"
                      animate={{ translateX: ['-100%', '200%'] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.8 }}
                    />

                    <span className="relative z-10 text-white font-black text-[9.5px] tracking-wider uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] select-none">
                      {effectiveDiscountPct}% OFF
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Property Details */}
            <div className="p-4 sm:p-5 space-y-3">
              <div>
                <h4 className="font-heading font-black text-white text-base sm:text-lg leading-tight line-clamp-1">
                  {selectedProperty?.title || selectedProperty?.name || 'Cozy 2BHK Home'}
                </h4>
                <p className="text-xs text-zinc-400 font-medium flex items-center gap-1 mt-1 truncate">
                  <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <span>{selectedProperty?.location || selectedProperty?.city || 'Guntur, Andhra Pradesh'}</span>
                </p>
              </div>

              {/* Price Line */}
              <div className="pt-2 border-t border-white/5 flex items-baseline gap-2.5">
                {effectiveDiscountPct > 0 && (
                  <span className="text-sm font-semibold text-zinc-500 line-through">
                    ₹{basePrice.toLocaleString('en-IN')}
                  </span>
                )}
                <span className="text-lg sm:text-xl font-black text-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.3)]">
                  ₹{discountedPrice.toLocaleString('en-IN')}
                </span>
                <span className="text-xs text-zinc-500 font-medium">/ night</span>
              </div>

              {/* Active Discount Pill */}
              {effectiveDiscountPct > 0 ? (
                <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center gap-2 text-emerald-300 text-xs font-bold">
                  <div className="w-4 h-4 rounded-full bg-emerald-500 text-black flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                  <span className="truncate">{activeDiscountLabel}</span>
                </div>
              ) : (
                <div className="bg-zinc-900 border border-white/5 rounded-xl px-3 py-2 text-zinc-500 text-xs font-semibold text-center">
                  Regular Price (No Active Discount)
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
