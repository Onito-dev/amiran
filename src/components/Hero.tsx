import React, { useState, useEffect } from 'react';
import { Search, ShieldAlert, Zap, Award, Sparkles, HelpCircle, ChevronLeft, ArrowLeft, ArrowRight, Calculator, Clock, CheckCircle, FileText, Sparkle, MessageCircle, ShieldCheck, CheckCircle2 } from 'lucide-react';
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
  const [activeTab, setActiveTab] = useState<'estimator' | 'tracking'>('estimator');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  
  // Tracking simulator state
  const [trackingCodeInput, setTrackingCodeInput] = useState('');
  const [trackingSearched, setTrackingSearched] = useState(true);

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

  // Find selected service for calculator
  const selectedService = services.find(s => s.id === selectedServiceId) || services[0] || null;

  return (
    <div className="relative overflow-hidden pt-10 pb-16 md:pt-16 md:pb-20 bg-gradient-to-b from-[#fbfbfe] via-[#faf8fc] to-[#f8fafc] rtl-dir">
      
      {/* Background radial grid and ambient blur elements */}
      <div className="absolute inset-0 bg-[radial-gradient(#9c27b00d_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none"></div>
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl -z-10 pointer-events-none"></div>
      <div className="absolute bottom-0 left-10 w-96 h-96 bg-purple-900/10 rounded-full blur-3xl -z-10 pointer-events-none"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          
          {/* Right Side: Headlines, Search and trust points */}
          <div className="lg:col-span-7 space-y-7 text-right">
            
            {/* Live System Status Tag */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white border border-purple-200/80 shadow-xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-[11px] font-black text-purple-950">پیشخوان خدمات اداری و ثبتی آنلاین «امیران»</span>
              <span className="text-[10px] bg-purple-100/70 text-purple-800 font-bold px-2 py-0.5 rounded-full">ثبت پرونده در ۴ گام</span>
            </div>

            {/* Typography paired Hero title */}
            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 leading-[1.25] tracking-tight">
                انجام خدمات اداری و ثبتی؛ <br />
                <span className="bg-gradient-to-r from-purple-800 via-[#9c27b0] to-purple-600 bg-clip-text text-transparent">
                  سریع، قانونی و بدون نیاز به مراجعه حضوری
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed font-medium">
                ثبت آنلاین و پیگیری پرونده‌های اداری، مالیاتی و ثبتی توسط کارشناسان امیران؛ با کد رهگیری و اطلاع‌رسانی پیامکی در هر مرحله.
              </p>
            </div>

            {/* Prominent Search Bar directly in Hero */}
            <form onSubmit={handleHeroSearchSubmit} className="space-y-2.5 max-w-xl">
              <div className="relative flex items-center bg-white rounded-2xl border-2 border-purple-100 focus-within:border-[#9c27b0] focus-within:ring-4 focus-within:ring-purple-500/10 shadow-lg shadow-purple-900/5 transition-all p-1.5">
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

              {/* Quick Suggestion Tags */}
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <span className="text-[11px] font-bold text-slate-400 ml-1">خدمات پرتقاضا:</span>
                {[
                  'کارت سوخت المثنی',
                  'ثبت نام سجام',
                  'اظهارنامه مالیاتی',
                  'تأسیس شرکت',
                  'کارت بهداشت'
                ].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleQuickTagClick(tag)}
                    className="bg-purple-50/80 hover:bg-purple-100 hover:text-purple-900 text-[#9c27b0] border border-purple-200/60 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all cursor-pointer"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </form>

            {/* Quick action triggers */}
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={onExplore}
                className="px-5 py-3 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl shadow-md shadow-purple-900/15 font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer"
              >
                <span>مشاهده کاتالوگ جامع خدمات</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
              <a
                href="#how-it-works"
                className="px-5 py-3 bg-white hover:bg-purple-50 text-slate-700 rounded-xl border border-slate-200 font-bold text-xs sm:text-sm transition-all flex items-center gap-1.5 shadow-xs"
              >
                <HelpCircle className="w-4 h-4 text-purple-600" />
                <span>فرآیند انجام کار چگونه است؟</span>
              </a>
            </div>

            {/* Trust Signals */}
            <div className="grid grid-cols-3 gap-3 pt-3 max-w-lg border-t border-slate-200/80">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-[11px] font-bold text-slate-700">ورود امن با کد پیامکی</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#9c27b0] shrink-0" />
                <span className="text-[11px] font-bold text-slate-700">اطلاع‌رسانی پیامکی مراحل</span>
              </div>
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-[11px] font-bold text-slate-700">کارشناس اختصاصی هر پرونده</span>
              </div>
            </div>

          </div>

          {/* Left Side: Dynamic Showcase (Interactive Tool / Mockup) */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-purple-100 shadow-xl shadow-purple-900/5 p-5 space-y-5 relative">
              
              {/* Badge for visual decoration */}
              <div className="absolute -top-3 -left-3 bg-gradient-to-r from-purple-700 via-[#9c27b0] to-purple-800 text-white px-3 py-1 rounded-xl text-[10px] font-bold flex items-center gap-1.5 shadow-md">
                <Sparkles className="w-3.5 h-3.5 fill-current text-amber-300" />
                <span>استعلام تعرفه و زمان</span>
              </div>

              {/* Tabs Switcher inside Showcase */}
              <div className="flex bg-slate-100/80 p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('estimator')}
                  className={`w-1/2 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer
                    ${activeTab === 'estimator' 
                      ? 'bg-white text-[#9c27b0] shadow-sm font-black' 
                      : 'text-slate-600 hover:text-slate-900'
                    }
                  `}
                >
                  <Calculator className="w-4 h-4" />
                  <span>محاسبه‌گر تعرفه و زمان</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tracking')}
                  className={`w-1/2 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer
                    ${activeTab === 'tracking' 
                      ? 'bg-white text-[#9c27b0] shadow-sm font-black' 
                      : 'text-slate-600 hover:text-slate-900'
                    }
                  `}
                >
                  <Clock className="w-4 h-4" />
                  <span>رهگیری زنده پرونده</span>
                </button>
              </div>

              {/* Tab 1: ESTIMATOR WIDGET */}
              {activeTab === 'estimator' && (
                <div className="space-y-4 text-right animate-fade-in">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-700">انتخاب خدمت اداری جهت استعلام مشخصات:</label>
                    <div className="relative">
                      <select
                        value={selectedService?.id || ''}
                        onChange={(e) => setSelectedServiceId(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 hover:border-purple-300 focus:border-[#9c27b0] focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none transition-all cursor-pointer"
                      >
                        {services.map(s => (
                          <option key={s.id} value={s.id}>{s.title} ({s.category})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selectedService && (
                    <div className="space-y-4">
                      {/* Grid representation */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-purple-50/60 p-3 rounded-2xl border border-purple-100 space-y-1">
                          <span className="text-[10px] font-bold text-purple-700">تعرفه قانونی مصوب:</span>
                          <p className="text-sm font-black text-purple-950">{formatPrice(selectedService.price)}</p>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 space-y-1">
                          <span className="text-[10px] font-bold text-slate-500">میانگین زمان تحویل:</span>
                          <p className="text-sm font-black text-slate-800">{formatNumber(selectedService.estCompletionDays)} روز کاری</p>
                        </div>
                      </div>

                      {/* Documents list checklist */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold text-slate-700">مدارک هویتی الزامی مورد نیاز:</span>
                        <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200/70 max-h-36 overflow-y-auto">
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

                      {/* CTA within estimation */}
                      <button
                        type="button"
                        onClick={() => onSelectService(selectedService)}
                        className="w-full py-3 bg-[#9c27b0] hover:bg-purple-800 text-white font-black rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-purple-900/15 cursor-pointer"
                      >
                        <span>ثبت فوری درخواست {selectedService.title}</span>
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: TRACKING MOCKUP */}
              {activeTab === 'tracking' && (
                <div className="space-y-4 text-right animate-fade-in">
                  
                  {/* Tracking Search Input */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={trackingCodeInput}
                      onChange={(e) => setTrackingCodeInput(e.target.value)}
                      placeholder="کد رهگیری پرونده"
                      className="flex-1 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-800 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setTrackingSearched(true)}
                      className="bg-[#9c27b0] hover:bg-purple-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      استعلام
                    </button>
                  </div>

                  {/* Tracking result state */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-purple-100 space-y-2 text-right">
                    <MessageCircle className="w-5 h-5 text-[#9c27b0]" />
                    <p className="text-xs text-slate-700 leading-relaxed font-medium">
                      کد رهگیری پس از ثبت پرونده و پرداخت، از طریق پیامک برای شما ارسال می‌شود.
                      با وارد کردن کد در همین بخش، وضعیت لحظه‌ای پرونده، مراحل انجام‌شده و پیام کارشناس را می‌بینید.
                    </p>
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>

        {/* Concrete, honest facts — no invented numbers */}
        <div className="max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 pt-12 mt-12 border-t border-slate-200/80 text-center">
          <div className="bg-white p-4 rounded-2xl border border-purple-50 shadow-xs space-y-1">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">آنلاین</p>
            <p className="text-xs font-bold text-slate-600">ثبت پرونده بدون مراجعه حضوری</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-purple-50 shadow-xs space-y-1">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">پیامکی</p>
            <p className="text-xs font-bold text-slate-600">اطلاع از هر تغییر وضعیت پرونده</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-purple-50 shadow-xs space-y-1">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">شفاف</p>
            <p className="text-xs font-bold text-slate-600">تعرفه هر خدمت، پیش از پرداخت</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-purple-50 shadow-xs space-y-1">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">پاسخ‌گو</p>
            <p className="text-xs font-bold text-slate-600">چت مستقیم با کارشناس پرونده</p>
          </div>
        </div>

      </div>
    </div>
  );
}
