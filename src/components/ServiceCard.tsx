import React from 'react';
import { Clock, ArrowLeft, FileCheck } from 'lucide-react';
import { getServiceIcon } from '../utils/serviceIcons.js';
import { Service } from '../types.js';
import { formatPrice, formatNumber } from '../utils/jalali.js';

interface ServiceCardProps {
  service: Service;
  onClick: () => void;
  key?: React.Key;
}

export default function ServiceCard({ service, onClick }: ServiceCardProps) {
  const renderIcon = (iconName: string) => {
    const IconComponent = getServiceIcon(iconName);
    return <IconComponent className="w-5 h-5 transition-transform duration-300 group-hover:scale-110" />;
  };

  const docCount = Array.isArray(service.requiredDocuments) ? service.requiredDocuments.length : 0;

  // The card is clickable, so it must also be reachable and activatable by
  // keyboard: Enter/Space behave exactly like a click.
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`مشاهده و ثبت درخواست خدمت ${service.title}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      className="group relative bg-white rounded-3xl border border-slate-200/90 hover:border-purple-300/90 p-6 cursor-pointer flex flex-col justify-between min-h-[260px] rtl-dir text-right transition-all duration-300 hover:shadow-xl hover:shadow-purple-900/8 hover:-translate-y-1.5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9c27b0] focus-visible:ring-offset-2"
    >
      {/* Top Ambient Highlight on hover */}
      <div className="absolute top-0 right-8 left-8 h-1 bg-gradient-to-r from-transparent via-[#9c27b0]/0 to-transparent group-hover:via-[#9c27b0]/70 rounded-t-3xl transition-all duration-500"></div>

      <div className="space-y-4">
        {/* Header Icon & Category Badge */}
        <div className="flex justify-between items-start">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100 group-hover:bg-gradient-to-br group-hover:from-purple-700 group-hover:to-[#9c27b0] group-hover:text-white group-hover:border-purple-600 transition-all duration-300 shadow-2xs">
            {renderIcon(service.icon)}
          </div>
          <span className="text-[11px] font-black text-[#9c27b0] bg-purple-50/80 px-3 py-1 rounded-full border border-purple-100 group-hover:bg-purple-100 transition-colors">
            {service.category}
          </span>
        </div>

        {/* Title + Description */}
        <div className="space-y-1.5">
          <h3 className="text-base font-black text-slate-900 group-hover:text-[#9c27b0] transition-colors line-clamp-1">
            {service.title}
          </h3>
          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed font-medium">
            {service.description}
          </p>
        </div>

        {/* Required docs preview tag if available */}
        {docCount > 0 && (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-bold pt-0.5">
            <FileCheck className="w-3.5 h-3.5 text-slate-400 group-hover:text-purple-600 transition-colors" />
            <span>{formatNumber(docCount)} مدرک الزامی جهت ثبت</span>
          </div>
        )}
      </div>

      {/* Footer: Price, Days & Hover Arrow */}
      <div className="pt-4 mt-4 border-t border-slate-100 flex justify-between items-center text-xs">
        <div>
          <span className="text-slate-400 text-[11px] block font-medium">تعرفه قانونی:</span>
          <span className="font-black text-slate-900 text-sm font-mono group-hover:text-[#9c27b0] transition-colors">
            {formatPrice(service.price)}
          </span>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="text-slate-500 flex items-center gap-1 font-bold text-[11px] bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
            <Clock className="w-3 h-3 text-[#9c27b0]" />
            <span>{formatNumber(service.estCompletionDays)} روز کاری</span>
          </div>
          <div className="w-7 h-7 rounded-full bg-purple-50 text-[#9c27b0] flex items-center justify-center opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all duration-300">
            <ArrowLeft className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>
    </div>
  );
}
