import React, { useState, useEffect } from 'react';
import { 
  Search, Award, Sparkles, HelpCircle, ArrowLeft, 
  Calculator, Clock, CheckCircle2, ShieldCheck, FileText, 
  SearchCheck, ChevronDown, Layers
} from 'lucide-react';
import { formatNumber, formatPrice } from '../utils/jalali.js';
import { Service } from '../types.js';

interface HeroProps {
  services: Service[];
  onSearch: (term: string) => void;
  onExplore: () => void;
  onSelectService: (service: Service) => void;
}

export default function Hero({ services, onSearch, onExplore, onSelectService }: HeroProps) {
  const [heroSearchInput, setHeroSearchInput] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  // Initialize selectedServiceId once services are loaded
  useEffect(() => {
    if (services.length > 0 && !selectedServiceId) {
      setSelectedServiceId(services[0].id);
    }
  }, [services, selectedServiceId]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (heroSearchInput.trim()) {
      onSearch(heroSearchInput.trim());
    } else {
      onExplore();
    }
  };

  const handleQuickTagClick = (tag: string) => {
    setHeroSearchInput(tag);
    onSearch(tag);
  };

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Find selected service for calculator
  const selectedService = services.find(s => s.id === selectedServiceId) || services[0] || null;

  // Quick tags are built from the LIVE catalog so every tag always returns a
  // result. (Hardcoded marketing tags used to lead to empty search pages.)
  const quickTags = services.length > 0
    ? services.slice(0, 5).map((s) => s.title)
    : [];

  return (
    <div className="relative overflow-hidden pt-8 pb-14 md:pt-14 md:pb-20 bg-gradient-to-b from-[#fbfbfe] via-[#faf8fc] to-[#f8fafc] rtl-dir border-b border-purple-100/60">
      
      {/* Ambient background decoration */}
      <div className="absolute inset-0 bg-[radial-gradient(#9c27b00d_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none"></div>
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl -z-10 pointer-events-none"></div>
      <div className="absolute bottom-0 left-10 w-96 h-96 bg-purple-900/10 rounded-full blur-3xl -z-10 pointer-events-none"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          
          {/* Right Side: Headlines, Search and CTA buttons */}
          <div className="lg:col-span-7 space-y-6 text-right">
            
            {/* Live System Status Tag */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white border border-purple-200/80 shadow-xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-black text-purple-950">پیشخوان خدمات اداری و ثبتی «امیرانت»</span>
              <span className="text-[11px] bg-purple-100 text-purple-800 font-black px-2.5 py-0.5 rounded-full">
                سامانه رسمی ثبت آنلاین
              </span>
            </div>

            {/* Main Title */}
            <div className="space-y-3.5">
              {/* text-balance keeps the gradient line from leaving a single orphan word */}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 leading-[1.32] tracking-tight text-balance">
                انجام خدمات اداری و ثبتی؛ <br />
                <span className="bg-gradient-to-r from-purple-800 via-[#9c27b0] to-purple-600 bg-clip-text text-transparent">
                  سریع، قانونی و بدون نیاز به مراجعه حضوری
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed font-medium">
                ثبت پرونده و پیگیری گام‌به‌گام خدمات اداری، مالیاتی و ثبتی شرکت‌ها و اشخاص با نظارت کارشناسان مجرب، کد رهگیری یکتا و استعلام لحظه‌ای.
              </p>
            </div>

            {/* Search Bar in Hero */}
            <form onSubmit={handleHeroSearchSubmit} className="space-y-3 max-w-xl">
              <div className="relative flex items-center bg-white rounded-2xl border-2 border-purple-100/90 focus-within:border-[#9c27b0] focus-within:ring-4 focus-within:ring-purple-500/10 shadow-lg shadow-purple-900/5 transition-all p-1.5">
                <Search className="w-5 h-5 text-purple-500 mr-3 shrink-0" />
                <input
                  type="text"
                  value={heroSearchInput}
                  onChange={(e) => setHeroSearchInput(e.target.value)}
                  placeholder="جستجوی خدمت مورد نیاز (مثلاً: کارت سوخت، سجام، اظهارنامه مالیاتی، ثبت شرکت...)"
                  className="w-full bg-transparent border-none outline-none py-2.5 px-2 text-xs sm:text-sm font-bold text-slate-800 placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="bg-[#9c27b0] hover:bg-purple-800 text-white font-black text-xs sm:text-sm px-5 py-2.5 rounded-xl transition-all shadow-md shadow-purple-900/15 shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <span>جستجو</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Tags — sourced from the live service catalog */}
              {quickTags.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                  <span className="text-[11px] font-bold text-slate-400 ml-1">خدمات پرتقاضا:</span>
                  {quickTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleQuickTagClick(tag)}
                      className="bg-white hover:bg-purple-50 hover:text-purple-900 text-[#9c27b0] border border-purple-200/80 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={onExplore}
                className="px-5 py-3 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl shadow-md shadow-purple-900/15 font-black text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                <span>مشاهده کاتالوگ جامع خدمات</span>
              </button>

              <button
                onClick={() => scrollToSection('quick-tracking')}
                className="px-4 py-3 bg-white hover:bg-purple-50 text-[#9c27b0] rounded-xl border border-purple-200 font-bold text-xs sm:text-sm transition-all flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <SearchCheck className="w-4 h-4 text-[#9c27b0]" />
                <span>پیگیری پرونده دارید؟ (استعلام)</span>
              </button>

              <button
                onClick={() => scrollToSection('how-it-works')}
                className="px-4 py-3 bg-white hover:bg-slate-50 text-slate-700 rounded-xl border border-slate-200 font-bold text-xs sm:text-sm transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-slate-400" />
                <span>مراحل کار</span>
              </button>
            </div>

          </div>

          {/* Left Side: Dedicated Instant Service & Tariff Explorer Widget */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-purple-100/90 shadow-xl shadow-purple-900/8 p-6 space-y-5 relative">
              
              {/* Header Badge */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-[#9c27b0] flex items-center justify-center">
                    <Calculator className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">محاسبه‌گر و استعلام تعرفه خدمت</h3>
                    <p className="text-[11px] text-slate-500 font-medium">مشخصات و الزامات خدمت پیش از ثبت</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>تعرفه مصوب</span>
                </span>
              </div>

              {/* Service Selection */}
              <div className="space-y-1.5 text-right">
                <label className="text-[11px] font-black text-slate-700 block">انتخاب خدمت اداری جهت استعلام:</label>
                <div className="relative">
                  <select
                    value={selectedService?.id || ''}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 hover:border-purple-300 focus:border-[#9c27b0] focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none transition-all cursor-pointer appearance-none"
                  >
                    {services.map(s => (
                      <option key={s.id} value={s.id}>{s.title} — ({s.category})</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {selectedService && (
                <div className="space-y-4 text-right">
                  {/* Price & Turnaround Days Display */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-gradient-to-br from-purple-50 to-purple-100/50 p-3.5 rounded-2xl border border-purple-200/60 space-y-1">
                      <span className="text-[10px] font-black text-purple-700 block">تعرفه قانونی مصوب:</span>
                      <p className="text-sm sm:text-base font-black text-purple-950 font-mono">
                        {formatPrice(selectedService.price)}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500 block">میانگین زمان انجام:</span>
                      <p className="text-sm sm:text-base font-black text-slate-800 flex items-center gap-1">
                        <Clock className="w-4 h-4 text-[#9c27b0]" />
                        <span>{formatNumber(selectedService.estCompletionDays)} روز کاری</span>
                      </p>
                    </div>
                  </div>

                  {/* Required Documents Checklist */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-[11px] font-black text-slate-700">
                      <span>مدارک هویتی الزامی مورد نیاز:</span>
                      <span className="text-slate-400 text-[10px]">بارگذاری آنلاین</span>
                    </div>
                    <div className="space-y-1.5 bg-slate-50/80 p-3 rounded-2xl border border-slate-200/70 max-h-32 overflow-y-auto">
                      {(Array.isArray(selectedService.requiredDocuments) && selectedService.requiredDocuments.length > 0 
                        ? selectedService.requiredDocuments 
                        : ['کارت ملی هوشمند', 'شناسنامه متقاضی']
                      ).map((doc, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-[11px] text-slate-700 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{doc}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Direct Action Button */}
                  <button
                    type="button"
                    onClick={() => onSelectService(selectedService)}
                    className="w-full py-3.5 bg-[#9c27b0] hover:bg-purple-800 text-white font-black rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-purple-900/15 cursor-pointer"
                  >
                    <span>ثبت آنلاین درخواست {selectedService.title}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
              )}

            </div>
          </div>

        </div>

        {/* Platform Core Highlights (Merged & Non-Repetitive) */}
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-10 mt-10 border-t border-purple-100/80 text-right">
          <div className="bg-white p-4.5 rounded-2xl border border-purple-100/70 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-purple-50 text-[#9c27b0] flex items-center justify-center shrink-0 border border-purple-100">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              {/* Count comes from the live catalog — never a hardcoded marketing number */}
              <p className="text-xs sm:text-sm font-black text-slate-900">
                {services.length > 0
                  ? `${formatNumber(services.length)} خدمت فعال در کاتالوگ`
                  : 'کاتالوگ خدمات اداری و ثبتی'}
              </p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">پوشش امور شرکت‌ها، مالیات و اصناف</p>
            </div>
          </div>

          <div className="bg-white p-4.5 rounded-2xl border border-purple-100/70 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900">۱۰۰٪ غیرحضوری و دیجیتال</p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">ثبت و تحویل مدارک بدون تردد شهری</p>
            </div>
          </div>

          <div className="bg-white p-4.5 rounded-2xl border border-purple-100/70 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900">کارشناس معین هر پرونده</p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">پیگیری مستقیم توسط متخصص حقوقی</p>
            </div>
          </div>

          <div className="bg-white p-4.5 rounded-2xl border border-purple-100/70 shadow-xs flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900">اتصال شاپرک و امنیت اسناد</p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">تراکنش رسمی و انتقال امن داده‌ها</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
