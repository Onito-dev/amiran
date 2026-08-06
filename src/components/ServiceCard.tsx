import React from 'react';
import * as LucideIcons from 'lucide-react';
import { Service } from '../types.js';
import { formatPrice } from '../utils/jalali.js';

interface ServiceCardProps {
  service: Service;
  onClick: () => void;
  key?: React.Key;
}

export default function ServiceCard({ service, onClick }: ServiceCardProps) {
  // Safe dynamic lucide icon loader
  const renderIcon = (iconName: string) => {
    const IconComponent = (LucideIcons as any)[iconName];
    if (IconComponent) {
      return <IconComponent className="w-5 h-5" />;
    }
    return <LucideIcons.Briefcase className="w-5 h-5" />;
  };

  return (
    <div
      onClick={onClick}
      className="sleek-card p-5 cursor-pointer flex flex-col justify-between h-56 group rtl-dir text-right"
    >
      <div className="space-y-3">
        {/* Header Icon + Category */}
        <div className="flex justify-between items-start">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100 group-hover:bg-[#9c27b0] group-hover:text-white group-hover:border-[#9c27b0] transition-all">
            {renderIcon(service.icon)}
          </div>
          <span className="text-[10px] font-bold text-[#9c27b0] bg-purple-50 px-2.5 py-1 rounded-full border border-purple-100">
            {service.category}
          </span>
        </div>

        {/* Title + Desc */}
        <div className="space-y-1">
          <h3 className="text-sm font-black text-slate-900 group-hover:text-[#9c27b0] transition-colors line-clamp-1">
            {service.title}
          </h3>
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed font-medium">
            {service.description}
          </p>
        </div>
      </div>

      {/* Footer Details */}
      <div className="pt-4 border-t border-slate-100 flex justify-between items-center text-xs">
        <div>
          <span className="text-slate-400">هزینه خدمت: </span>
          <span className="font-bold text-slate-800">{formatPrice(service.price)}</span>
        </div>
        <div className="text-slate-400 flex items-center gap-1">
          <LucideIcons.Clock className="w-3.5 h-3.5" />
          <span>{service.estCompletionDays} روز کاری</span>
        </div>
      </div>
    </div>
  );
}
