import React from 'react';
import { motion, Variants } from 'framer-motion';
import Icon from '@/components/ui/AppIcon';

interface PropertyDescriptionProps {
  description: string;
  propertyType: string;
  maxGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  area: number;
  totalRooms: number;
  highlights: string[];
  checkInTime?: string;
  checkOutTime?: string;
  roomTypeCounts?: Record<string, number>;
  couplesFriendly?: boolean;
  farmSize?: string;
}

const PropertyDescription = ({
  description,
  propertyType,
  maxGuests,
  bedrooms,
  beds,
  bathrooms,
  area,
  totalRooms,
  highlights,
  checkInTime,
  checkOutTime,
  roomTypeCounts = {},
  couplesFriendly = false,
  farmSize,
}: PropertyDescriptionProps) => {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5, ease: 'easeOut' },
    },
  };

  // Icon map for known room type keywords
  const getRoomTypeIcon = (type: string): string => {
    const t = type.toLowerCase();
    if (/\bac\b/.test(t) || t.includes('air conditioning') || t.includes('air-conditioning')) return 'Snowflake';
    if (t.includes('single')) return 'UserIcon';
    if (t.includes('double')) return 'UsersIcon';
    if (t.includes('twin')) return 'BedDouble';
    if (t.includes('suite')) return 'Sofa';
    if (t.includes('deluxe') || t.includes('delux') || t.includes('luxury')) return 'Crown';
    if (t.includes('dorm') || t.includes('bed')) return 'Bed';
    if (t.includes('cottage')) return 'HomeIcon';
    if (t.includes('private')) return 'LockClosedIcon';
    if (t.includes('shared')) return 'UserGroupIcon';
    if (t.includes('entire') || t.includes('villa') || t.includes('apartment')) return 'BuildingOfficeIcon';
    if (t.includes('standard')) return 'Bed';
    return 'BuildingStorefrontIcon';
  };

  const normalizedType = propertyType?.trim().toLowerCase() || '';
  const isHotelOrResort = normalizedType === 'hotel' || normalizedType === 'resort';

  const baseFeatures = [
    { icon: 'BuildingOfficeIcon', label: 'Total Units', value: totalRooms },
    { icon: 'HomeIcon', label: 'Bedrooms', value: bedrooms },
    { icon: 'Bed', label: 'Beds', value: beds },
    { icon: 'Bath', label: 'Bathrooms', value: bathrooms },
    { icon: 'Square3Stack3DIcon', label: 'Area', value: `${area} sq ft` },
    { icon: 'UserGroupIcon', label: 'Guests/per unit', value: maxGuests },
  ];

  // Dynamically create a card for every room type that has count > 0
  const roomTypeFeatures = Object.entries(roomTypeCounts)
    .filter(([, count]) => count > 0)
    .map(([type, count]) => ({
      icon: getRoomTypeIcon(type),
      label: type,
      value: count,
    }));

  const checkTimings = [
    { icon: 'ArrowRightEndOnRectangleIcon', label: 'Check-in', value: checkInTime || '12:00 PM' },
    { icon: 'ArrowLeftStartOnRectangleIcon', label: 'Check-out', value: checkOutTime || '11:00 AM' },
  ];

  // For Hotel and Resort, show ONLY: Total Units, Check-in, and Check-out
  const features = isHotelOrResort
    ? [
        { icon: 'BuildingOfficeIcon', label: 'Total Units', value: totalRooms },
        ...checkTimings,
      ]
    : [
        ...baseFeatures,
        ...(farmSize ? [{ icon: 'MapIcon', label: 'Farm Size', value: farmSize }] : []),
        ...roomTypeFeatures,
        ...checkTimings,
      ];

  return (
    <div className="space-y-4">
      {/* Unmarried Couples Allowed Banner (shown only when host enables it) */}
      {couplesFriendly && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full rounded-2xl bg-[#dcfce7] border-2 border-[#16a34a] px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md shadow-emerald-950/20"
        >
        <div className="flex items-center gap-3">
          {/* Couple Illustration */}
          <div className="relative flex items-center shrink-0">
            <svg width="42" height="36" viewBox="0 0 42 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              {/* Man */}
              <path d="M9 12C9 8.134 11.686 5 15 5C18.314 5 21 8.134 21 12V14H9V12Z" fill="#1e293b" />
              <circle cx="15" cy="13" r="5" fill="#fed7aa" />
              <path d="M6 31C6 24.925 10.029 20 15 20C19.971 20 24 24.925 24 31H6Z" fill="#1d4ed8" />
              {/* Woman */}
              <path d="M21 15C21 10.582 23.91 7 27.5 7C31.09 7 34 10.582 34 15V22H21V15Z" fill="#0f172a" />
              <circle cx="27.5" cy="15" r="4.5" fill="#fed7aa" />
              <path d="M20 31C20 25.477 23.358 21 27.5 21C31.642 21 35 25.477 35 31H20Z" fill="#f472b6" />
            </svg>
            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#16a34a] border-2 border-[#dcfce7] flex items-center justify-center">
              <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                <path d="M2.5 6L5 8.5L9.5 3.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>

          <div className="h-8 w-[1.5px] bg-[#16a34a]/50 hidden sm:block" />

          <div className="flex items-start sm:items-center gap-2.5">
            <span className="w-5 h-5 rounded-full bg-[#16a34a] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                <path d="M2.5 6L5 8.5L9.5 3.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <p className="text-sm md:text-base font-extrabold text-[#166534] leading-tight">
                Unmarried Couples Allowed
              </p>
              <p className="text-xs text-[#14532d]/85 font-medium mt-0.5">
                Book together without any hassle
              </p>
            </div>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#bbf7d0] border border-[#86efac] text-[#166534] text-xs font-bold shrink-0">
          Couples Friendly
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
        </span>
      </motion.div>
      )}

      <motion.div
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: '-50px' }}
        className="bg-white/[0.03] backdrop-blur-2xl border border-white/10 rounded-3xl p-5 md:p-8 relative overflow-hidden"
      >
      {/* Decorative gradient orb */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/3 pointer-events-none" />

      <motion.div variants={itemVariants} className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
          <Icon name="InformationCircleIcon" size={20} className="text-primary" />
        </div>
        <h2 className="text-2xl font-bold bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">
          About This {propertyType === 'Hostel' ? 'Dormitory' : propertyType}
        </h2>
      </motion.div>

      <motion.div variants={itemVariants} className="flex flex-wrap gap-2 md:gap-3 mb-10">
        {features.map((feature, idx) => (
          <div
            key={idx}
            className="group flex flex-col items-center justify-center p-1 sm:p-1.5 md:p-2 bg-white/[0.02] border border-white/5 rounded-2xl md:rounded-3xl hover:bg-white/[0.05] hover:border-white/10 hover:-translate-y-1 hover:shadow-lg hover:shadow-black/20 transition-all duration-300 min-h-[90px] sm:min-h-[120px] min-w-[72px] sm:min-w-[90px] flex-1 basis-[72px] sm:basis-[90px] max-w-[130px]"
          >
            <div className="w-8 h-8 sm:w-12 sm:h-12 mb-1 sm:mb-2 rounded-full bg-white/[0.03] flex items-center justify-center group-hover:scale-110 group-hover:bg-primary/20 transition-all duration-300 border border-white/5 group-hover:border-primary/30">
              <Icon name={feature.icon as string} size={24} className="text-white/60 group-hover:text-primary transition-colors w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="text-center w-full overflow-hidden">
              <p className="text-[7px] sm:text-[8px] md:text-[9px] font-medium text-white/40 tracking-tight uppercase leading-tight px-0.5 break-words line-clamp-2">{feature.label}</p>
              <p className="text-[10px] sm:text-xs md:text-sm font-bold text-white mt-0.5 sm:mt-1 px-0.5 truncate leading-tight">{feature.value}</p>
            </div>
          </div>
        ))}
      </motion.div>

      <motion.div variants={itemVariants} className="mb-10 group">
        <h3 className="text-sm font-semibold tracking-widest text-white/40 uppercase mb-4 flex items-center gap-2">
          <Icon name="DocumentTextIcon" size={16} />
          <span>Description</span>
          <div className="h-px bg-gradient-to-r from-white/10 to-transparent flex-1 ml-2 transition-all duration-500 group-hover:from-white/20" />
        </h3>
        <p className="text-base text-white/70 leading-relaxed whitespace-pre-line font-light">
          {description}
        </p>
      </motion.div>

      {!isHotelOrResort && highlights && highlights.length > 0 && (
        <motion.div variants={itemVariants}>
          <h3 className="text-sm font-semibold tracking-widest text-white/40 uppercase mb-4 flex items-center gap-2">
            <Icon name="StarIcon" size={16} />
            <span>Highlights</span>
            <div className="h-px bg-gradient-to-r from-white/10 to-transparent flex-1 ml-2 transition-all duration-500 group-hover:from-white/20" />
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:gap-4">
            {highlights.map((highlight, index) => (
              <div
                key={index}
                className="flex items-center space-x-2 sm:space-x-3 p-2 sm:p-3 bg-white/[0.02] border border-white/5 rounded-xl hover:bg-white/[0.05] hover:border-white/10 transition-colors duration-300"
              >
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-success/20 flex items-center justify-center border border-success/30 flex-shrink-0">
                  <Icon
                    name="CheckIcon"
                    size={16}
                    className="text-success w-3 h-3 sm:w-4 sm:h-4"
                  />
                </div>
                <span className="text-[11px] sm:text-sm font-medium text-white/80 leading-tight">{highlight}</span>
              </div>
            ))}
          </div>
        </motion.div>
      )}
      </motion.div>
    </div>
  );
};

export default PropertyDescription;

