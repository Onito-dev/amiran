import React from 'react';
import { Clock } from 'lucide-react';
import { getServiceIcon } from '../utils/serviceIcons.js';
import { Service } from '../types.js';
import { formatPrice } from '../utils/jalali.js';

interface ServiceCardProps {
  service: Service;
  onClick: () => void;
  key?: React.Key;
}

export default function ServiceCard({ service, onClick }: ServiceCardProps) {
  // Explicit icon map (bundle-friendly)
  const renderIcon = (iconName: string) => {
    const IconComponent = getServiceIcon(iconName);
    return <IconComponent className="w-5 h-5" />;
  };

  return (
    <div
      onClick={onClick}
      className="sleek-card p-6 cursor-pointer flex flex-col justify-between min-h-60 group rtl-dir text-right transition-all duration-300 hover:shadow-lg hover:-translate-y-1 bg-white"
    >
      <div className="space-y-3.5">
        {/* Header Icon + Category */}
        <div className="flex justify-between items-start">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100 group-hover:bg-[#9c27b0] group-hover:text-white group-hover:border-[#9c27b0] transition-all duration-300 shadow-2xs">
            {renderIcon(service.icon)}
          </div>
          <span className="text-xs font-black text-[#9c27b0] bg-purple-50 px-3 py-1 rounded-full border border-purple-100">
            {service.category}
          </span>
        </div>

        {/* Title + Desc */}
        <div className="space-y-1.5">
          <h3 className="text-base font-black text-slate-900 group-hover:text-[#9c27b0] transition-colors line-clamp-1">
            {service.title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 line-clamp-2 leading-relaxed font-medium">
            {service.description}
          </p>
        </div>
      </div>

      {/* Footer Details */}
      <div className="pt-4 border-t border-slate-100 flex justify-between items-center text-xs sm:text-sm">
        <div>
          <span className="text-slate-400 text-xs">تعرفه: </span>
          <span className="font-black text-slate-900">{formatPrice(service.price)}</span>
        </div>
        <div className="text-slate-500 flex items-center gap-1.5 font-bold text-xs">
          <Clock className="w-3.5 h-3.5 text-purple-600" />
          <span>{service.estCompletionDays} روز کاری</span>
        </div>
      </div>
    </div>
  );
}
