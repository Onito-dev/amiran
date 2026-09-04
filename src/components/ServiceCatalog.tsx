import React, { useState, useMemo } from 'react';
import { Service } from '../types.js';
import ServiceCard from './ServiceCard.js';
import { LayoutGrid, Filter, Search, X, Sparkles } from 'lucide-react';
import { formatNumber } from '../utils/jalali.js';

interface ServiceCatalogProps {
  services: Service[];
  categories: string[];
  onSelectService: (service: Service) => void;
  searchTerm?: string;
}

export default function ServiceCatalog({ services, categories, onSelectService, searchTerm = '' }: ServiceCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('همه');
  const [localSearch, setLocalSearch] = useState('');

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'همه': (services || []).filter(s => s.isActive !== false).length
    };
    (categories || []).forEach(cat => {
      counts[cat] = (services || []).filter(s => s.category === cat && s.isActive !== false).length;
    });
    return counts;
  }, [services, categories]);

  const filteredServices = useMemo(() => {
    const term = (localSearch || searchTerm || '').trim().toLowerCase();
    return (services || []).filter((s) => {
      if (!s) return false;
      const matchCategory = selectedCategory === 'همه' || s.category === selectedCategory;
      const title = (s.title || '').toLowerCase();
      const desc = (s.description || '').toLowerCase();
      const matchSearch = !term || title.includes(term) || desc.includes(term);
      const isAct = s.isActive !== false;
      return matchCategory && matchSearch && isAct;
    });
  }, [services, selectedCategory, localSearch, searchTerm]);

  return (
    <div className="space-y-8 rtl-dir text-right max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12" id="services-catalog">
      
      {/* Title & Category Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>دسته‌بندی و دسترسی سریع</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">خدمات پیشخوان الکترونیک امیران</h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 font-medium">خدمت اداری، ثبتی یا دولتی مورد نظر خود را انتخاب کرده و مراحل ثبت و رهگیری را آغاز فرمایید.</p>
        </div>

        {/* Local Search input */}
        <div className="max-w-sm w-full relative">
          <input
            type="text"
            placeholder="جستجوی سریع خدمت یا موضوع..."
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            className="w-full bg-white border border-slate-200 focus:border-[#9c27b0] focus:ring-3 focus:ring-purple-500/10 outline-none rounded-2xl py-3 px-4 pl-10 pr-10 text-xs sm:text-sm font-bold text-slate-800 transition-all shadow-xs"
          />
          <Search className="w-4 h-4 text-purple-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          {localSearch && (
            <button
              type="button"
              onClick={() => setLocalSearch('')}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('همه')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all shrink-0 cursor-pointer flex items-center gap-2
            ${selectedCategory === 'همه' 
              ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/20' 
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-50 hover:text-[#9c27b0]'
            }
          `}
        >
          <span>همه خدمات</span>
          <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-mono ${selectedCategory === 'همه' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
            {formatNumber(categoryCounts['همه'] || 0)}
          </span>
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all shrink-0 cursor-pointer flex items-center gap-2
              ${selectedCategory === cat 
                ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/20' 
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-50 hover:text-[#9c27b0]'
              }
            `}
          >
            <span>{cat}</span>
            {categoryCounts[cat] !== undefined && (
              <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-mono ${selectedCategory === cat ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {formatNumber(categoryCounts[cat])}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-14 h-14 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center mx-auto border border-purple-100">
            <LayoutGrid className="w-6 h-6" />
          </div>
          <p className="text-base font-black text-slate-900">هیچ خدمتی مطابق با جستجوی شما یافت نشد</p>
          <p className="text-xs text-slate-500 font-medium max-w-sm mx-auto">لطفاً عبارت دیگری را جستجو کنید یا فیلتر دسته‌بندی را به «همه خدمات» بازگردانید.</p>
          {(localSearch || selectedCategory !== 'همه') && (
            <button
              onClick={() => {
                setLocalSearch('');
                setSelectedCategory('همه');
              }}
              className="mt-2 text-xs font-bold text-[#9c27b0] hover:text-purple-800 underline cursor-pointer"
            >
              مشاهده تمامی خدمات
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredServices.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              onClick={() => onSelectService(service)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
