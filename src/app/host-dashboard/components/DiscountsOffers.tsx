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
  Building2
} from 'lucide-react';
import { toast } from 'sonner';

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
  specialOffer: {
    enabled: true,
    type: 'fixed',
    value: 500,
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

  // Update form state when selected property changes
  useEffect(() => {
    if (selectedProperty) {
      setDiscounts(getInitialDiscounts(selectedProperty));
    }
  }, [selectedProperty?.id]);

  // If no selected property yet but properties list loaded
  useEffect(() => {
    if (!selectedPropertyId && properties.length > 0) {
      setSelectedPropertyId(properties[0].id);
    }
  }, [properties, selectedPropertyId]);

  // Calculate pricing for live preview
  const basePrice = Number(
    selectedProperty?.price_per_night ||
    selectedProperty?.standard_price ||
    selectedProperty?.price ||
    2000
  );

  // Determine highest effective discount for the preview
  let effectiveDiscountPct = 0;
  let activeDiscountLabel = 'No active discount';

  if (discounts.festival.enabled && discounts.festival.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = discounts.festival.percentage;
    activeDiscountLabel = `${discounts.festival.percentage}% Off during ${discounts.festival.festivalName}`;
  }
  if (discounts.longStay.enabled && discounts.longStay.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = discounts.longStay.percentage;
    activeDiscountLabel = `${discounts.longStay.percentage}% Off for ${discounts.longStay.minNights}+ nights`;
  }
  if (discounts.earlyBird.enabled && discounts.earlyBird.percentage > effectiveDiscountPct) {
    effectiveDiscountPct = discounts.earlyBird.percentage;
    activeDiscountLabel = `${discounts.earlyBird.percentage}% Off for advance bookings`;
  }
  if (discounts.specialOffer.enabled) {
    if (discounts.specialOffer.type === 'percentage') {
      if (discounts.specialOffer.value > effectiveDiscountPct) {
        effectiveDiscountPct = discounts.specialOffer.value;
        activeDiscountLabel = `${discounts.specialOffer.value}% Off on all bookings`;
      }
    } else {
      const fixedEquivalentPct = Math.round((discounts.specialOffer.value / (basePrice || 1)) * 100);
      if (fixedEquivalentPct > effectiveDiscountPct) {
        effectiveDiscountPct = fixedEquivalentPct;
        activeDiscountLabel = `₹${discounts.specialOffer.value} Off on all bookings`;
      }
    }
  }

  // Fallback to special offer or general discount text if active
  if (effectiveDiscountPct > 0 && !activeDiscountLabel) {
    activeDiscountLabel = `${effectiveDiscountPct}% Off on all bookings`;
  }

  const discountedPrice = Math.max(
    0,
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
      const updatedRoomTypeAmenities = {
        ...existingAmenities,
        _discounts: discounts,
      };

      const res = await fetch('/api/properties/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId: selectedProperty.id,
          updatePayload: {
            room_type_amenities: updatedRoomTypeAmenities,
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
      <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center max-w-lg mx-auto my-12 shadow-sm">
        <Building2 className="w-12 h-12 text-blue-500 mx-auto mb-3 opacity-60" />
        <h3 className="text-lg font-bold text-slate-800">No Properties Found</h3>
        <p className="text-sm text-slate-500 mt-1">Please add a property before setting up discounts and promotional offers.</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12 text-slate-800 font-sans">
      {/* 0. PROPERTY SELECTOR BAR (Host Multi-Property Management) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Manage Discounts For Property
            </label>
            <div className="relative mt-0.5">
              <select
                value={selectedPropertyId}
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                className="appearance-none bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-sm sm:text-base py-1.5 pl-3 pr-8 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors cursor-pointer"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || p.name || 'Unnamed Property'} {p.tier ? `(${p.tier})` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <button
          onClick={handleSaveDiscounts}
          disabled={isSaving}
          className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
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
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-500/25">
                <Tag className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                  Discounts & Offers
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Add attractive discounts to get more bookings
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <span className="px-3.5 py-1.5 bg-blue-50 border border-blue-200/80 text-blue-600 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                <span>More Bookings Guaranteed!</span>
              </span>
            </div>
          </div>

          {/* CARD 1: EARLY BIRD DISCOUNT */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-blue-200 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">Early Bird Discount</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Offer a discount for bookings made in advance.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input */}
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                    <input
                      type="number"
                      min="1"
                      max="90"
                      value={discounts.earlyBird.percentage}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          earlyBird: { ...prev.earlyBird, percentage: Math.max(0, parseInt(e.target.value) || 0) },
                        }))
                      }
                      className="w-10 text-center font-bold text-slate-800 text-sm focus:outline-none"
                    />
                    <span className="text-slate-500 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-slate-500 font-medium whitespace-nowrap">for bookings made</span>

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
                      className="appearance-none bg-white border border-slate-300 rounded-lg px-3 py-1.5 pr-7 text-xs font-bold text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="7">7 days</option>
                      <option value="14">14 days</option>
                      <option value="30">30 days</option>
                      <option value="45">45 days</option>
                      <option value="60">60 days</option>
                      <option value="90">90 days</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-12 h-6 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                    discounts.earlyBird.enabled ? 'bg-blue-600' : 'bg-slate-300'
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
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-blue-200 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                  <Luggage className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">Long Stay Discount</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Give a discount for longer stays.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input */}
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                    <input
                      type="number"
                      min="1"
                      max="90"
                      value={discounts.longStay.percentage}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          longStay: { ...prev.longStay, percentage: Math.max(0, parseInt(e.target.value) || 0) },
                        }))
                      }
                      className="w-10 text-center font-bold text-slate-800 text-sm focus:outline-none"
                    />
                    <span className="text-slate-500 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-slate-500 font-medium whitespace-nowrap">for stays of</span>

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
                      className="appearance-none bg-white border border-slate-300 rounded-lg px-3 py-1.5 pr-7 text-xs font-bold text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="3">3+ nights</option>
                      <option value="5">5+ nights</option>
                      <option value="7">7+ nights</option>
                      <option value="14">14+ nights</option>
                      <option value="28">28+ nights</option>
                      <option value="30">30+ nights</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-12 h-6 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                    discounts.longStay.enabled ? 'bg-blue-600' : 'bg-slate-300'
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

          {/* CARD 3: SPECIAL OFFER */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-blue-200 transition-colors space-y-3.5">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">Special Offer</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Create a limited-time offer.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2">
                  {/* Amount / % Input */}
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
                    <span className="text-slate-600 font-bold text-xs mr-1">
                      {discounts.specialOffer.type === 'fixed' ? '₹' : ''}
                    </span>
                    <input
                      type="number"
                      min="1"
                      value={discounts.specialOffer.value}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          specialOffer: { ...prev.specialOffer, value: Math.max(0, parseInt(e.target.value) || 0) },
                        }))
                      }
                      className="w-14 text-center font-bold text-slate-800 text-sm focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDiscounts((prev) => ({
                          ...prev,
                          specialOffer: {
                            ...prev.specialOffer,
                            type: prev.specialOffer.type === 'fixed' ? 'percentage' : 'fixed',
                          },
                        }))
                      }
                      title="Click to toggle between Fixed ₹ and Percentage %"
                      className="text-slate-500 hover:text-blue-600 text-xs font-bold ml-1 px-1 rounded bg-slate-100 hover:bg-blue-50 transition-colors"
                    >
                      {discounts.specialOffer.type === 'fixed' ? '%' : '₹'}
                    </button>
                  </div>

                  <span className="text-xs text-slate-500 font-medium whitespace-nowrap">off on all bookings</span>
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
                  className={`w-12 h-6 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                    discounts.specialOffer.enabled ? 'bg-blue-600' : 'bg-slate-300'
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
            <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-2.5 sm:p-3 flex items-center justify-between text-xs text-blue-900 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-medium">
                  This offer will be active until{' '}
                  <strong className="text-blue-800 font-bold">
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
                    className="text-xs font-bold bg-white border border-blue-300 rounded px-2 py-1 text-blue-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowDatePicker(true)}
                    className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline transition-all"
                  >
                    Change Date
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* CARD 4: FESTIVAL DISCOUNT */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-sm hover:border-purple-200 transition-colors">
            <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-3 min-w-[200px]">
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">Festival Discount</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Celebrate festivals with special prices.</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end mt-2 sm:mt-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Percentage input */}
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-purple-500 focus-within:border-purple-500">
                    <input
                      type="number"
                      min="1"
                      max="90"
                      value={discounts.festival.percentage}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          festival: { ...prev.festival, percentage: Math.max(0, parseInt(e.target.value) || 0) },
                        }))
                      }
                      className="w-10 text-center font-bold text-slate-800 text-sm focus:outline-none"
                    />
                    <span className="text-slate-500 text-xs font-semibold ml-1">%</span>
                  </div>

                  <span className="text-xs text-slate-500 font-medium whitespace-nowrap">for bookings during</span>

                  {/* Festival dropdown */}
                  <div className="relative">
                    <select
                      value={discounts.festival.festivalName}
                      onChange={(e) =>
                        setDiscounts((prev) => ({
                          ...prev,
                          festival: { ...prev.festival, festivalName: e.target.value },
                        }))
                      }
                      className="appearance-none bg-white border border-slate-300 rounded-lg px-3 py-1.5 pr-7 text-xs font-bold text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                    >
                      <option value="Diwali">Diwali</option>
                      <option value="Sankranti">Sankranti / Pongal</option>
                      <option value="New Year">New Year</option>
                      <option value="Christmas">Christmas</option>
                      <option value="Dussehra">Dussehra</option>
                      <option value="Eid">Eid</option>
                      <option value="Holi">Holi</option>
                      <option value="Summer Holidays">Summer Special</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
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
                  className={`w-12 h-6 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                    discounts.festival.enabled ? 'bg-blue-600' : 'bg-slate-300'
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
          </div>

          {/* PRO TIP BAR (Matching Image bottom) */}
          <div className="bg-blue-50/80 border border-blue-200/70 rounded-2xl p-4 sm:p-4.5 flex items-start gap-3.5 text-blue-900 shadow-sm">
            <div className="p-1.5 rounded-xl bg-blue-100 text-blue-700 shrink-0 mt-0.5">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold text-blue-950">
                Pro Tip:
              </p>
              <p className="text-xs sm:text-sm text-blue-900/80 mt-0.5 leading-relaxed font-medium">
                Discounts can help you get more bookings and higher visibility on StayCool!
              </p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE PREVIEW CARD (Matching Screenshot) */}
        <div className="lg:col-span-4 sticky top-28 space-y-3">
          <div className="flex items-center gap-2 px-1 text-slate-300 font-bold text-xs uppercase tracking-wider">
            <Eye className="w-4 h-4 text-sky-400" />
            <span>Preview</span>
          </div>

          {/* Guest Facing Card Preview */}
          <div className="bg-white rounded-2xl overflow-hidden border border-slate-200/90 shadow-xl transition-all">
            {/* Property Image Container */}
            <div className="relative w-full h-48 sm:h-52 bg-slate-100 overflow-hidden">
              <img
                src={
                  selectedProperty?.image_url ||
                  selectedProperty?.images?.[0]?.url ||
                  'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80'
                }
                alt={selectedProperty?.title || 'Property Preview'}
                className="w-full h-full object-cover"
              />

              {/* Green Discount Badge (Top Right) */}
              {effectiveDiscountPct > 0 && (
                <div className="absolute top-3 right-3 bg-emerald-600 text-white font-black text-xs px-2.5 py-1 rounded-lg shadow-lg flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" />
                  <span>{effectiveDiscountPct}% OFF</span>
                </div>
              )}
            </div>

            {/* Property Details */}
            <div className="p-4 sm:p-5 space-y-3">
              <div>
                <h4 className="font-heading font-black text-slate-900 text-base sm:text-lg leading-tight line-clamp-1">
                  {selectedProperty?.title || selectedProperty?.name || 'Cozy 2BHK Home'}
                </h4>
                <p className="text-xs text-slate-500 font-medium flex items-center gap-1 mt-1 truncate">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{selectedProperty?.location || selectedProperty?.city || 'Guntur, Andhra Pradesh'}</span>
                </p>
              </div>

              {/* Price Line */}
              <div className="pt-2 border-t border-slate-100 flex items-baseline gap-2.5">
                {effectiveDiscountPct > 0 && (
                  <span className="text-sm font-semibold text-slate-400 line-through">
                    ₹{basePrice.toLocaleString('en-IN')}
                  </span>
                )}
                <span className="text-lg sm:text-xl font-black text-emerald-600">
                  ₹{discountedPrice.toLocaleString('en-IN')}
                </span>
                <span className="text-xs text-slate-500 font-medium">/ night</span>
              </div>

              {/* Active Discount Pill */}
              {effectiveDiscountPct > 0 ? (
                <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl px-3 py-2 flex items-center gap-2 text-emerald-800 text-xs font-bold">
                  <div className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </div>
                  <span className="truncate">{activeDiscountLabel}</span>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-500 text-xs font-semibold text-center">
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
