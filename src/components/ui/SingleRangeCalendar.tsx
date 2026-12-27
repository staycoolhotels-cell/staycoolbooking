'use client';

import React, { useEffect, useRef } from 'react';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { PickersDay, PickersDayProps } from '@mui/x-date-pickers/PickersDay';
import { format, isAfter, isBefore, isSameDay, startOfDay } from 'date-fns';
import { X } from 'lucide-react';

interface SingleRangeCalendarProps {
  isOpen: boolean;
  onClose: () => void;
  checkIn: Date | null;
  checkOut: Date | null;
  activeField: 'checkIn' | 'checkOut';
  onActiveFieldChange: (field: 'checkIn' | 'checkOut') => void;
  onSelectCheckIn: (date: Date) => void;
  onSelectCheckOut: (date: Date) => void;
  isCheckInDisabled: (date: Date) => boolean;
  isCheckOutDisabled: (date: Date) => boolean;
}

function RangePickersDay(
  props: PickersDayProps & {
    checkIn?: Date | null;
    checkOut?: Date | null;
  }
) {
  const { day, checkIn, checkOut, outsideCurrentMonth, ...other } = props;

  const d = startOfDay(day);
  const start = checkIn ? startOfDay(checkIn) : null;
  const end = checkOut ? startOfDay(checkOut) : null;

  const isStart = Boolean(start && isSameDay(d, start));
  const isEnd = Boolean(end && isSameDay(d, end));
  const isInRange = Boolean(start && end && isAfter(d, start) && isBefore(d, end));

  return (
    <PickersDay
      {...other}
      day={day}
      outsideCurrentMonth={outsideCurrentMonth}
      selected={isStart || isEnd}
      sx={{
        ...(isInRange && {
          backgroundColor: 'rgba(14, 165, 233, 0.22)',
          color: '#e0f2fe',
          borderRadius: 0,
          '&:hover': {
            backgroundColor: 'rgba(14, 165, 233, 0.35)',
          },
        }),
        ...(isStart && {
          backgroundColor: '#0ea5e9 !important',
          color: '#ffffff !important',
          fontWeight: 800,
          borderRadius: '50%',
        }),
        ...(isEnd && {
          backgroundColor: '#38bdf8 !important',
          color: '#082f49 !important',
          fontWeight: 800,
          borderRadius: '50%',
        }),
      }}
    />
  );
}

export default function SingleRangeCalendar({
  isOpen,
  onClose,
  checkIn,
  checkOut,
  activeField,
  onActiveFieldChange,
  onSelectCheckIn,
  onSelectCheckOut,
  isCheckInDisabled,
  isCheckOutDisabled,
}: SingleRangeCalendarProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleOutside);
    }, 50);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDateChange = (newDate: Date | null) => {
    if (!newDate) return;
    const picked = startOfDay(newDate);

    // If user is picking Check-in OR both dates are already selected, start a fresh range
    if (activeField === 'checkIn' || (checkIn && checkOut)) {
      onSelectCheckIn(picked);
      onActiveFieldChange('checkOut');
      return;
    }

    // Picking Check-out
    if (checkIn && !isAfter(picked, startOfDay(checkIn))) {
      // Clicked a date on/before check-in -> treat as new check-in
      onSelectCheckIn(picked);
      onActiveFieldChange('checkOut');
      return;
    }

    onSelectCheckOut(picked);
    onClose();
  };

  const shouldDisable = (date: Date) => {
    if (activeField === 'checkOut' && checkIn && !(checkIn && checkOut)) {
      return isCheckOutDisabled(date);
    }
    return isCheckInDisabled(date);
  };

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      className="mt-2 mb-4 rounded-2xl bg-[#090d16] border border-sky-500/35 shadow-[0_18px_50px_rgba(0,0,0,0.75)] overflow-hidden z-50"
    >
      {/* Unified Check-in / Check-out Selector Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-[#0f172a] border-b border-white/10">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => onActiveFieldChange('checkIn')}
            className={`flex-1 text-left px-2.5 py-1.5 rounded-xl border transition-all ${
              activeField === 'checkIn'
                ? 'bg-sky-500/15 border-sky-400 text-white'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:border-white/20'
            }`}
          >
            <span className="block text-[9px] font-black uppercase tracking-wider text-sky-400">
              Check-in
            </span>
            <span className="block text-xs font-bold truncate">
              {checkIn ? format(checkIn, 'dd MMM yyyy') : 'Select Date'}
            </span>
          </button>

          <span className="text-zinc-500 text-xs font-bold shrink-0">→</span>

          <button
            type="button"
            onClick={() => onActiveFieldChange('checkOut')}
            className={`flex-1 text-left px-2.5 py-1.5 rounded-xl border transition-all ${
              activeField === 'checkOut'
                ? 'bg-sky-500/15 border-sky-400 text-white'
                : 'bg-white/5 border-white/10 text-zinc-300 hover:border-white/20'
            }`}
          >
            <span className="block text-[9px] font-black uppercase tracking-wider text-sky-400">
              Check-out
            </span>
            <span className="block text-xs font-bold truncate">
              {checkOut ? format(checkOut, 'dd MMM yyyy') : 'Select Date'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close calendar"
          className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Single Shared Calendar */}
      <DateCalendar
        value={activeField === 'checkOut' ? (checkOut || checkIn) : checkIn}
        onChange={handleDateChange}
        shouldDisableDate={shouldDisable}
        minDate={
          activeField === 'checkOut' && checkIn && !(checkIn && checkOut)
            ? checkIn
            : new Date()
        }
        slots={{
          day: RangePickersDay as any,
        }}
        slotProps={{
          day: {
            checkIn,
            checkOut,
          } as any,
        }}
        sx={{
          width: '100%',
          maxHeight: '320px',
          color: '#f8fafc',
          backgroundColor: '#090d16',
          '& .MuiPickersCalendarHeader-label': {
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '0.95rem',
          },
          '& .MuiSvgIcon-root': {
            color: '#38bdf8',
          },
          '& .MuiDayCalendar-weekDayLabel': {
            color: '#94a3b8',
            fontWeight: 700,
          },
          '& .MuiPickersDay-root': {
            color: '#e2e8f0',
            fontWeight: 600,
            '&:hover': {
              backgroundColor: 'rgba(56, 189, 248, 0.2)',
            },
            '&.Mui-disabled': {
              color: '#475569 !important',
              textDecoration: 'line-through',
              opacity: 0.5,
            },
          },
        }}
      />
    </div>
  );
}
