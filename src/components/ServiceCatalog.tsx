import React, { useState, useMemo } from 'react';
import { Service } from '../types.js';
import ServiceCard from './ServiceCard.js';
import { LayoutGrid, Search, X, Sparkles, Filter } from 'lucide-react';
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

  const totalActive = (services || []).filter(s => s.isActive !== false).length;

  return (
    <div className="space-y-8 rtl-dir text-right max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16" id="services-catalog">
      
      {/* Title & Integrated Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 pb-6 border-b border-slate-200">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-[#9c27b0] text-xs font-black border border-purple-100">
            <Sparkles className="w-3.5 h-3.5" />
            <span>کاتالوگ جامع خدمات</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            خدمات پیشخوان الکترونیک امیرانت
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-xl">
            خدمت مورد نظر خود را انتخاب کنید تا مشخصات مدارک، تعرفه رسمی و مدت زمان انجام کار را مشاهده فرمایید.
          </p>
        </div>

        {/* Minimalist Local Filter/Search */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <input
              type="text"
              placeholder="جستجوی سریع بین خدمات..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="w-full bg-white border border-slate-200 focus:border-[#9c27b0] focus:ring-4 focus:ring-purple-500/10 outline-none rounded-2xl py-2.5 px-4 pl-10 pr-10 text-xs sm:text-sm font-bold text-slate-800 transition-all shadow-xs"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Category Filter Pills & Results Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none flex-1">
          <button
            onClick={() => setSelectedCategory('همه')}
            className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition-all shrink-0 cursor-pointer flex items-center gap-2
              ${selectedCategory === 'همه' 
                ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/20' 
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-50 hover:text-[#9c27b0] shadow-2xs'
              }
            `}
          >
            <span>همه دسته‌ها</span>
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
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-purple-50 hover:text-[#9c27b0] shadow-2xs'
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

        {/* Counter */}
        <div className="text-xs text-slate-500 font-bold shrink-0 self-end sm:self-center">
          نمایش <span className="font-black text-[#9c27b0]">{formatNumber(filteredServices.length)}</span> از {formatNumber(totalActive)} خدمت
        </div>
      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 shadow-xs space-y-3">
          <div className="w-14 h-14 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center mx-auto border border-purple-100">
            <LayoutGrid className="w-6 h-6" />
          </div>
          <p className="text-base font-black text-slate-900">هیچ خدمتی مطابق با فیلتر شما یافت نشد</p>
          <p className="text-xs text-slate-500 font-medium max-w-sm mx-auto">
            لطفاً عبارت دیگری را جستجو کنید یا فیلتر دسته‌بندی را تغییر دهید.
          </p>
          {(localSearch || selectedCategory !== 'همه') && (
            <button
              onClick={() => {
                setLocalSearch('');
                setSelectedCategory('همه');
              }}
              className="mt-2 text-xs font-black text-[#9c27b0] hover:text-purple-800 underline cursor-pointer"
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
