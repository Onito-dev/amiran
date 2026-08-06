import React, { useState, useMemo } from 'react';
import { Service } from '../types.js';
import ServiceCard from './ServiceCard.js';
import { LayoutGrid, Filter, Search } from 'lucide-react';

interface ServiceCatalogProps {
  services: Service[];
  categories: string[];
  onSelectService: (service: Service) => void;
  searchTerm?: string;
}

export default function ServiceCatalog({ services, categories, onSelectService, searchTerm = '' }: ServiceCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('همه');
  const [localSearch, setLocalSearch] = useState('');

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const matchCategory = selectedCategory === 'همه' || s.category === selectedCategory;
      const matchSearch = 
        s.title.toLowerCase().includes(localSearch.toLowerCase()) ||
        s.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.description.toLowerCase().includes(localSearch.toLowerCase()) ||
        s.description.toLowerCase().includes(searchTerm.toLowerCase());
      return matchCategory && matchSearch && s.isActive;
    });
  }, [services, selectedCategory, localSearch, searchTerm]);

  return (
    <div className="space-y-8 rtl-dir text-right max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10" id="services-catalog">
      
      {/* Title & Category Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-gray-100">
        <div>
          <h2 className="text-xl font-bold text-gray-900">کاتالوگ جامع خدمات اداری</h2>
          <p className="text-xs text-gray-400 mt-1">خدمت دولتی یا اداری مورد نیاز خود را برای شروع پرونده آنلاین انتخاب کنید.</p>
        </div>

        {/* Local Search input */}
        <div className="max-w-xs w-full relative">
          <input
            type="text"
            placeholder="جستجوی سریع..."
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            className="w-full bg-white border border-purple-100 focus:border-[#9c27b0] outline-none rounded-xl py-2 px-3 pl-10 text-xs font-medium transition-all"
          />
          <Search className="w-4 h-4 text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('همه')}
          className={`px-4 py-2 rounded-full text-xs font-extrabold transition-all shrink-0 cursor-pointer
            ${selectedCategory === 'همه' 
              ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/15' 
              : 'bg-white text-slate-600 border border-purple-100 hover:bg-purple-50/50'
            }
          `}
        >
          همه خدمات
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold transition-all shrink-0 cursor-pointer
              ${selectedCategory === cat 
                ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/15' 
                : 'bg-white text-slate-600 border border-purple-100 hover:bg-purple-50/50'
              }
            `}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-gray-100 space-y-3">
          <div className="w-12 h-12 bg-gray-50 text-gray-400 rounded-full flex items-center justify-center mx-auto">
            <LayoutGrid className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-gray-800">خدمتی پیدا نشد</p>
          <p className="text-xs text-gray-400">جستجوی دیگری را امتحان کنید یا فیلتر دسته‌بندی را تغییر دهید.</p>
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
