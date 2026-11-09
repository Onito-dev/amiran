import React, { useMemo, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getServicePath } from '../utils/serviceRoutes';
import { Service } from '../types.js';
import { 
  LayoutGrid, List, Search, ArrowRight, Clock, 
  CheckCircle2, FileText, ChevronLeft, Award, HelpCircle, 
  X, Filter, ArrowUpDown, ShieldCheck, Sparkles
} from 'lucide-react';
import { getServiceIcon } from '../utils/serviceIcons.js';
import { formatPrice, formatNumber } from '../utils/jalali.js';

interface ServiceCatalogPageProps {
  initialSearch?: string;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  services: Service[];
  categories: string[];
  onSelectService: (service: Service) => void;
  onStartRequest?: (service: Service) => void;
  onBackToHome: () => void;
  isLoggedIn: boolean;
  onOpenAuth: () => void;
}

type SortOption = 'default' | 'price-asc' | 'price-desc' | 'days-asc' | 'days-desc' | 'alphabetical';
type ViewMode = 'grid' | 'list';

export default function ServiceCatalogPage({
  initialSearch = '',
  loading = false,
  error = false,
  onRetry,
  services,
  categories,
  onSelectService,
  onStartRequest,
  onBackToHome,
  isLoggedIn,
  onOpenAuth
}: ServiceCatalogPageProps) {
  const params = useSearchParams();
  const selectedCategory = params?.get('category') || 'همه';
  const queryFromUrl = params ? (params.get('q') || '') : initialSearch;
  const [searchTerm, setSearchInput] = useState(queryFromUrl);
  useEffect(() => setSearchInput(queryFromUrl), [queryFromUrl]);
  const sorts = ['default', 'price-asc', 'price-desc', 'days-asc', 'days-desc', 'alphabetical'];
  const sortBy = (sorts.includes(params?.get('sort') || '') ? params?.get('sort') : 'default') as SortOption;
  const viewMode: ViewMode = params?.get('view') === 'list' ? 'list' : 'grid';
  const rawPage = params?.get('page') || '1';
  const requestedPage = /^[1-9]\d*$/.test(rawPage) ? Math.min(Number(rawPage), Number.MAX_SAFE_INTEGER) : 1;
  function updateFilters(changes: Record<string, string>, replace = false) {
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    const url = `/services${next.size ? `?${next}` : ''}`;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  }
  const setSelectedCategory = (value: string) => updateFilters({ category: value === 'همه' ? '' : value, page: '' });
  const setSearchTerm = (value: string) => { setSearchInput(value); updateFilters({ q: value, page: '' }, true); };
  const setSortBy = (value: SortOption) => updateFilters({ sort: value === 'default' ? '' : value, page: '' });
  const setViewMode = (value: ViewMode) => updateFilters({ view: value === 'grid' ? '' : value });

  // Explicit icon map (bundle-friendly)
  const renderIcon = (iconName: string, className = "w-6 h-6") => {
    const IconComponent = getServiceIcon(iconName);
    return <IconComponent className={className} />;
  };

  // Filter and sort services
  const filteredAndSortedServices = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    const filtered = (services || []).filter((s) => {
      if (!s || s.isActive === false) return false;
      const matchCategory = selectedCategory === 'همه' || s.category === selectedCategory;
      const title = (s.title || '').toLowerCase();
      const desc = (s.description || '').toLowerCase();
      const docs = (s.requiredDocuments || []).join(' ').toLowerCase();
      const matchSearch = !term || title.includes(term) || desc.includes(term) || docs.includes(term);
      return matchCategory && matchSearch;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'days-asc':
          return a.estCompletionDays - b.estCompletionDays;
        case 'days-desc':
          return b.estCompletionDays - a.estCompletionDays;
        case 'alphabetical':
          return a.title.localeCompare(b.title, 'fa');
        default:
          return 0; // Default order
      }
    });
  }, [services, selectedCategory, searchTerm, sortBy]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedServices.length / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const paginatedServices = filteredAndSortedServices.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    if (!loading && (requestedPage !== currentPage || rawPage !== String(requestedPage))) {
      updateFilters({ page: currentPage === 1 ? '' : String(currentPage) }, true);
    }
  }, [loading, requestedPage, currentPage, rawPage]);
  function pageHref(page: number) {
    const next = new URLSearchParams(params?.toString());
    if (page === 1) next.delete('page'); else next.set('page', String(page));
    return `/services${next.size ? `?${next}` : ''}#catalog-results`;
  }

  // Average turnaround across the active catalog — computed from real service
  // data instead of a hardcoded claim.
  const averageDays = useMemo(() => {
    const days = (services || [])
      .filter((s) => s && s.isActive !== false && Number(s.estCompletionDays) > 0)
      .map((s) => Number(s.estCompletionDays));
    if (days.length === 0) return null;
    return Math.round(days.reduce((sum, d) => sum + d, 0) / days.length);
  }, [services]);

  // Counts by category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      'همه': (services || []).filter(s => s.isActive !== false).length
    };
    (categories || []).forEach(cat => {
      counts[cat] = (services || []).filter(s => s.category === cat && s.isActive !== false).length;
    });
    return counts;
  }, [services, categories]);

  const handleActionClick = (service: Service, directStart = false) => {
    if (directStart && onStartRequest) {
      if (!isLoggedIn) {
        onOpenAuth();
      } else {
        onStartRequest(service);
      }
    } else {
      onSelectService(service);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 rtl-dir text-right pb-20">
      
      {/* 1. Header Banner & Breadcrumb */}
      <div className="bg-gradient-to-b from-purple-950 via-purple-900 to-[#4a148c] text-white pt-8 pb-14 px-4 sm:px-6 lg:px-8 border-b border-purple-800/40 relative overflow-hidden">
        {/* Ambient background decoration */}
        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#d8b4fe_1px,transparent_1px)] [background-size:20px_20px]"></div>
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-purple-500/20 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute top-1/2 -right-24 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-7xl mx-auto space-y-6 relative z-10">
          
          {/* Breadcrumb & Back */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2 text-purple-200">
              <button 
                onClick={onBackToHome}
                className="hover:text-white transition-colors cursor-pointer font-bold flex items-center gap-1"
              >
                <span>صفحه اصلی</span>
              </button>
              <ChevronLeft className="w-3.5 h-3.5 text-purple-300/70" />
              <span className="text-white font-extrabold">کاتالوگ جامع خدمات</span>
            </div>

            <button
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-xs font-bold text-white transition-all cursor-pointer backdrop-blur-md"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به خانه</span>
            </button>
          </div>

          {/* Title & Introduction */}
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/30 text-purple-200 text-xs font-bold backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>پیشخوان خدمات الکترونیک امیرانت</span>
            </div>
            
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white leading-tight">
              فهرست کامل خدمات اداری، ثبتی و دولتی
            </h1>
            
            <p className="text-xs sm:text-sm text-purple-100/90 leading-relaxed font-normal max-w-2xl">
              در این بخش می‌توانید تعرفه مصوب، مدارک لازم و شرایط ثبت درخواست هر یک از خدمات را بررسی کرده و به صورت آنلاین اقدام نمایید.
            </p>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="bg-white/10 backdrop-blur-md border border-white/15 p-3 rounded-2xl">
              <span className="text-[11px] text-purple-200 block font-bold">تعداد کل خدمات:</span>
              <span className="text-lg sm:text-xl font-black text-white">{formatNumber(categoryCounts['همه'] || 0)} خدمت فعال</span>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/15 p-3 rounded-2xl">
              <span className="text-[11px] text-purple-200 block font-bold">دسته‌بندی‌های تخصصی:</span>
              <span className="text-lg sm:text-xl font-black text-white">{formatNumber(categories.length)} گروه موضوعی</span>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/15 p-3 rounded-2xl">
              <span className="text-[11px] text-purple-200 block font-bold">میانگین زمان انجام:</span>
              <span className="text-lg sm:text-xl font-black text-white">
                {averageDays === null ? '—' : `حدود ${formatNumber(averageDays)} روز کاری`}
              </span>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/15 p-3 rounded-2xl">
              <span className="text-[11px] text-purple-200 block font-bold">تضمین و پشتیبانی:</span>
              <span className="text-lg sm:text-xl font-black text-emerald-300">۱۰۰٪ معتبر و قانونی</span>
            </div>
          </div>

        </div>
      </div>

      {/* 2. Main Catalog Body with Controls & Filter Bar */}<span id="catalog-results" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
        
        {/* Floating Search & Filter Toolbar */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-lg shadow-purple-950/5 border border-purple-100/90 space-y-4">
          
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <input
                type="text"
                aria-label="جستجوی خدمات"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="جستجو در عنوان، شرح خدمت یا مدارک مورد نیاز (مثلاً: کارت سوخت، سجام، مالیات، ثبت شرکت...)"
                className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none rounded-2xl py-3 px-4 pl-10 text-xs sm:text-sm font-semibold text-slate-800 transition-all shadow-2xs"
              />
              {searchTerm ? (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-full"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <Search className="w-4 h-4 text-purple-500 absolute left-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {/* Controls: Sort Dropdown & View Mode Switcher */}
            <div className="flex items-center gap-2.5 shrink-0 justify-between sm:justify-end">
              
              {/* Sort selector */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs font-bold text-slate-700">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#9c27b0] shrink-0" />
                <span className="text-slate-400 text-[11px] hidden sm:inline">مرتب‌سازی:</span>
                <select
                  aria-label="مرتب‌سازی خدمات"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="bg-transparent outline-none cursor-pointer font-bold text-slate-800 text-xs"
                >
                  <option value="default">پیش‌فرض (محبوب‌ترین)</option>
                  <option value="price-asc">ارزان‌ترین تعرفه</option>
                  <option value="price-desc">بالاترین تعرفه</option>
                  <option value="days-asc">سریع‌ترین زمان انجام</option>
                  <option value="days-desc">بیشترین زمان انجام</option>
                  <option value="alphabetical">الفبایی (عنوان خدمت)</option>
                </select>
              </div>

              {/* View Toggle */}
              <div className="flex items-center bg-slate-100 p-1 rounded-2xl border border-slate-200/80">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-2 rounded-xl transition-all cursor-pointer ${
                    viewMode === 'grid' 
                      ? 'bg-white text-[#9c27b0] shadow-xs font-bold' 
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                  title="نمای شبکه‌ای"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-2 rounded-xl transition-all cursor-pointer ${
                    viewMode === 'list' 
                      ? 'bg-white text-[#9c27b0] shadow-xs font-bold' 
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                  title="نمای جدولی و فهرستی"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>

            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none pt-1 border-t border-slate-100">
            <button
              onClick={() => setSelectedCategory('همه')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                selectedCategory === 'همه'
                  ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/15'
                  : 'bg-slate-50 text-slate-700 border border-slate-200/80 hover:bg-purple-50 hover:text-[#9c27b0]'
              }`}
            >
              <span>همه خدمات</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                selectedCategory === 'همه' ? 'bg-white/25 text-white' : 'bg-slate-200/80 text-slate-600'
              }`}>
                {formatNumber(categoryCounts['همه'] || 0)}
              </span>
            </button>

            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  selectedCategory === cat
                    ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/15'
                    : 'bg-slate-50 text-slate-700 border border-slate-200/80 hover:bg-purple-50 hover:text-[#9c27b0]'
                }`}
              >
                <span>{cat}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  selectedCategory === cat ? 'bg-white/25 text-white' : 'bg-slate-200/80 text-slate-600'
                }`}>
                  {formatNumber(categoryCounts[cat] || 0)}
                </span>
              </button>
            ))}
          </div>

        </div>

        {/* Status Bar: Results summary */}
        <div className="flex items-center justify-between py-4 px-1 text-xs text-slate-500 font-bold">
          <div>
            نمایش <span className="text-[#9c27b0] font-black">{formatNumber(filteredAndSortedServices.length)}</span> خدمت از مجموع {formatNumber(categoryCounts['همه'])} خدمت فعال
            {selectedCategory !== 'همه' && <span> در دسته «{selectedCategory}»</span>}
            {searchTerm && <span> برای عبارت «{searchTerm}»</span>}
          </div>
          {(selectedCategory !== 'همه' || searchTerm) && (
            <button
              onClick={() => {
                setSearchInput(''); updateFilters({ category: '', q: '', page: '' });
              }}
              className="text-[#9c27b0] hover:underline cursor-pointer flex items-center gap-1"
            >
              <X className="w-3 h-3" />
              <span>حذف همه فیلترها</span>
            </button>
          )}
        </div>

        {/* 3. Services Listing */}
        {loading ? <div role="status" className="py-16 text-center text-purple-800">در حال دریافت خدمات…</div> : error ? <div role="status" className="py-16 text-center space-y-4"><p>دریافت خدمات ممکن نشد.</p><button className="primary-button" onClick={onRetry}>تلاش دوباره</button></div> : filteredAndSortedServices.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-3xl border border-slate-200/80 space-y-4 shadow-2xs my-4">
            <div className="w-16 h-16 bg-purple-50 text-[#9c27b0] rounded-2xl flex items-center justify-center mx-auto border border-purple-100">
              <Search className="w-8 h-8" />
            </div>
            <h3 className="text-base font-black text-slate-900">هیچ خدمتی مطابق با جستجوی شما یافت نشد!</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              لطفاً عبارت دیگری را جستجو کنید، فیلتر دسته‌بندی را تغییر دهید، یا نام خدمت را به زبان ساده بنویسید.
            </p>
            <button
              onClick={() => {
                setSearchInput(''); updateFilters({ category: '', q: '', page: '' });
              }}
              className="px-5 py-2.5 bg-[#9c27b0] hover:bg-purple-800 text-white text-xs font-black rounded-xl shadow-md transition-all cursor-pointer inline-flex items-center gap-1.5"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>پاک کردن فیلترها و مشاهده همه خدمات</span>
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          /* GRID VIEW */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
            {paginatedServices.map((service) => (
              <div
                key={service.id}
                className="bg-white rounded-3xl p-6 border border-slate-200/80 hover:border-purple-300 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  {/* Top: Icon + Category Badge */}
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100 group-hover:bg-[#9c27b0] group-hover:text-white group-hover:border-[#9c27b0] transition-all duration-300 shadow-2xs">
                      {renderIcon(service.icon)}
                    </div>
                    <span className="text-[11px] font-black text-[#9c27b0] bg-purple-50 px-3 py-1 rounded-full border border-purple-100">
                      {service.category}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <div className="space-y-1.5">
                    <h3 
                      onClick={() => handleActionClick(service)}
                      className="text-base font-black text-slate-900 group-hover:text-[#9c27b0] transition-colors cursor-pointer"
                    >
                      {service.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed font-medium line-clamp-3">
                      {service.description}
                    </p>
                  </div>

                  {/* Required Documents tags preview */}
                  {service.requiredDocuments && service.requiredDocuments.length > 0 && (
                    <div className="pt-2">
                      <div className="text-[10px] font-bold text-slate-400 mb-1.5 flex items-center gap-1">
                        <FileText className="w-3 h-3 text-purple-400" />
                        <span>مدارک مورد نیاز جهت بارگذاری:</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {service.requiredDocuments.slice(0, 3).map((doc, idx) => (
                          <span key={idx} className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-medium">
                            {doc}
                          </span>
                        ))}
                        {service.requiredDocuments.length > 3 && (
                          <span className="text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-md font-black">
                            +{service.requiredDocuments.length - 3} مدرک دیگر
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer: Price, Time & Action Buttons */}
                <div className="pt-5 mt-4 border-t border-slate-100 space-y-3">
                  <div className="flex justify-between items-center text-xs">
                    <div>
                      <span className="text-slate-400 text-[11px] block">تعرفه قانونی:</span>
                      <span className="text-sm font-black text-slate-900">{formatPrice(service.price)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 text-[11px] block">زمان تحویل:</span>
                      <div className="flex items-center gap-1 font-black text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-[#9c27b0]" />
                        <span>{service.estCompletionDays} روز کاری</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link href={getServicePath(service)}
                      className="py-2.5 px-3 bg-purple-50 hover:bg-purple-100 text-[#9c27b0] text-xs font-black rounded-xl transition-all cursor-pointer text-center"
                    >
                      شرایط و مدارک
                    </Link>
                    <Link href={`${getServicePath(service)}/request`}
                      className="py-2.5 px-3 bg-[#9c27b0] hover:bg-purple-800 text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer text-center flex items-center justify-center gap-1"
                    >
                      <span>شروع درخواست</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* DETAILED LIST VIEW */
          <div className="space-y-4 pt-2">
            {paginatedServices.map((service) => (
              <div
                key={service.id}
                className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 hover:border-purple-300 transition-all duration-200 hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-5 group"
              >
                {/* Right: Icon & Text Info */}
                <div className="flex items-start gap-4 flex-1">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100 group-hover:bg-[#9c27b0] group-hover:text-white transition-colors shrink-0 shadow-2xs mt-0.5">
                    {renderIcon(service.icon, "w-6 h-6 sm:w-7 sm:h-7")}
                  </div>

                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 
                        onClick={() => handleActionClick(service)}
                        className="text-base font-black text-slate-900 group-hover:text-[#9c27b0] transition-colors cursor-pointer"
                      >
                        {service.title}
                      </h3>
                      <span className="text-[10px] font-black text-[#9c27b0] bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-100">
                        {service.category}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed font-medium line-clamp-2 max-w-2xl">
                      {service.description}
                    </p>

                    {/* Requirements summary */}
                    {service.requiredDocuments && service.requiredDocuments.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-600 font-medium">
                        <span className="text-slate-400 font-bold">مدارک:</span>
                        {service.requiredDocuments.map((doc, idx) => (
                          <span key={idx} className="bg-slate-100 px-2 py-0.5 rounded-md text-[10px] text-slate-700">
                            {doc}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Left: Price, Days & CTAs */}
                <div className="flex flex-row md:flex-col items-center md:items-end justify-between md:justify-center gap-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0">
                  <div className="text-right flex md:flex-col items-baseline md:items-end gap-3 md:gap-0.5">
                    <span className="text-base font-black text-slate-900">{formatPrice(service.price)}</span>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#9c27b0]" />
                      <span>{service.estCompletionDays} روز کاری</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link href={getServicePath(service)}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-all cursor-pointer"
                    >
                      شرایط و مدارک
                    </Link>
                    <Link href={`${getServicePath(service)}/request`}
                      className="px-4 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1"
                    >
                      <span>شروع فرآیند</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && !error && filteredAndSortedServices.length > 0 && <nav className="catalog-pagination" aria-label="صفحه‌بندی خدمات">
          <p aria-live="polite">نمایش {formatNumber((currentPage - 1) * pageSize + 1)} تا {formatNumber(Math.min(currentPage * pageSize, filteredAndSortedServices.length))} از {formatNumber(filteredAndSortedServices.length)} خدمت</p>
          <div>{currentPage > 1 ? <Link href={pageHref(currentPage - 1)}>قبلی</Link> : <span aria-disabled="true">قبلی</span>}
          {Array.from({ length: totalPages }, (_, i) => i + 1).filter(page => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1).map((page, index, pages) => <React.Fragment key={page}>{index > 0 && page - pages[index - 1] > 1 && <span>…</span>}<Link href={pageHref(page)} aria-current={page === currentPage ? 'page' : undefined}>{formatNumber(page)}</Link></React.Fragment>)}
          {currentPage < totalPages ? <Link href={pageHref(currentPage + 1)}>بعدی</Link> : <span aria-disabled="true">بعدی</span>}</div>
        </nav>}

        {/* 4. Support & Custom Request Banner */}
        <div className="mt-14 bg-gradient-to-r from-purple-50 via-slate-50 to-purple-50 border border-purple-200/70 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center sm:text-right">
            <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#9c27b0] bg-white px-3 py-1 rounded-full border border-purple-100 shadow-2xs">
              <HelpCircle className="w-3.5 h-3.5 text-[#9c27b0]" />
              <span>خدمت اختصاصی یا نامشخص دارید؟</span>
            </div>
            <h4 className="text-base sm:text-lg font-black text-slate-900">
              خدمت اداری مدنظرتان در لیست بالا قرار ندارد؟
            </h4>
            <p className="text-xs text-slate-500 max-w-xl leading-relaxed">
              کارشناسان حقوقی و ثبتی پیشخوان امیرانت آماده پیگیری انواع درخواست‌ها و پرونده‌های ویژه اداری شما هستند. با پشتیبانی آنلاین تماس بگیرید.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => alert("کارشناسان امیرانت در روزهای کاری از ساعت ۸ الی ۱۸ پاسخگوی شما هستند. تلفن پشتیبانی: \u202A۰۲۱-۸۸۹۹۰۰۱۱\u202C")}
              className="px-5 py-3 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-2xl text-xs font-black transition-all cursor-pointer text-center"
            >
              تماس با واحد پشتیبانی
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="px-5 py-3 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-2xl text-xs font-black shadow-md transition-all cursor-pointer text-center"
            >
              مشاهده راهنمای مراحل سامانه
            </button>
          </div>
        </div>


      </div>

    </div>
  );
}
