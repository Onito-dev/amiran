import React, { useState } from 'react';
import { Search, ShieldAlert, Zap, Award, Sparkles, HelpCircle, ChevronLeft, ArrowLeft, ArrowUpRight, Calculator, Clock, CheckCircle, FileText, Sparkle, MessageCircle } from 'lucide-react';
import { formatNumber, formatPrice } from '../utils/jalali.js';
import { Service } from '../types.js';

interface HeroProps {
  services: Service[];
  onSearch: (term: string) => void;
  onExplore: () => void;
  onSelectService: (service: Service) => void;
}

export default function Hero({ services, onSearch, onExplore, onSelectService }: HeroProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'estimator' | 'tracking'>('estimator');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchTerm);
  };

  // Find selected service for calculator
  const selectedService = services.find(s => s.id === selectedServiceId) || services[0] || null;

  return (
    <div className="relative overflow-hidden pt-12 pb-16 md:pt-20 md:pb-20 bg-gradient-to-b from-[#f8fafc] to-[#fafafa] rtl-dir">
      
      {/* Dynamic Ambient Blur Background elements */}
      <div className="absolute top-0 right-1/4 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl -z-10 animate-pulse"></div>
      <div className="absolute bottom-0 left-10 w-96 h-96 bg-purple-900/10 rounded-full blur-3xl -z-10"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          
          {/* Right Side: Headlines, Search and trust points */}
          <div className="lg:col-span-7 space-y-8 text-right">
            
            {/* Glowing Tag Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-50 border border-purple-100 text-[#9c27b0] text-xs font-bold hover:scale-105 transition-transform">
              <Sparkles className="w-3.5 h-3.5 text-[#9c27b0]" />
              <span>سامانه نسل جدید خدمات اداری و ثبتی «امیران»</span>
            </div>

            {/* Typography paired Hero title */}
            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 leading-tight tracking-tight">
                دیگر نیاز به حضور در ادارات نیست؛ <br />
                <span className="bg-gradient-to-r from-purple-800 via-[#9c27b0] to-purple-600 bg-clip-text text-transparent">
                  سریع، الکترونیکی و تماماً آنلاین
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-xl leading-relaxed font-medium">
                دفتر پیشخوان اختصاصی شما در خانه. امیران اسناد و مشخصات شما را دریافت، صحت‌سنجی الکترونیکی انجام داده و فرآیندهای اداری را تماماً بر خط توسط کارشناسان حقوقی به سرانجام می‌رساند.
              </p>
            </div>

            {/* Premium Search Bar with Glass effect */}
            <div className="bg-white p-2 rounded-2xl shadow-xl shadow-purple-900/5 border border-purple-100 flex items-center max-w-xl">
              <form onSubmit={handleSubmit} className="w-full flex">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="جستجوی سریع خدمت اداری (مثال: کارت سوخت، سجام، اظهارنامه...)"
                  className="w-full bg-transparent px-3 py-3 outline-none text-xs sm:text-sm text-slate-700 rtl-dir font-medium"
                />
                <button
                  type="submit"
                  className="bg-[#9c27b0] hover:bg-purple-800 text-white font-bold px-5 py-3 rounded-xl transition-all text-xs flex items-center gap-2 shrink-0 cursor-pointer shadow-md shadow-purple-900/20"
                >
                  <Search className="w-4 h-4" />
                  <span className="hidden sm:inline">جستجو</span>
                </button>
              </form>
            </div>

            {/* Quick action triggers */}
            <div className="flex flex-wrap gap-3">
              <button
                onClick={onExplore}
                className="px-5 py-3.5 bg-gradient-to-r from-purple-700 via-[#9c27b0] to-purple-800 hover:from-purple-800 hover:to-purple-900 text-white rounded-xl shadow-md shadow-purple-900/20 font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer border border-purple-400/20"
              >
                <span>مشاهده کاتالوگ خدمات اداری</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
              <a
                href="#how-it-works"
                className="px-5 py-3.5 bg-white hover:bg-purple-50/50 text-slate-700 rounded-xl border border-purple-100 font-bold text-xs sm:text-sm transition-all flex items-center gap-1.5"
              >
                <span>مراحل کاربری چیست؟</span>
              </a>
            </div>

            {/* Simple Trust Signals */}
            <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-purple-50">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#9c27b0]"></span>
                <span className="text-[10px] sm:text-xs font-bold text-slate-600">اتصال به ثبت احوال و سجام</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#9c27b0]"></span>
                <span className="text-[10px] sm:text-xs font-bold text-slate-600">پشتیبانی ۲۴ ساعته برخط</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#9c27b0]"></span>
                <span className="text-[10px] sm:text-xs font-bold text-slate-600">کارشناسان متخصص و مجرب</span>
              </div>
            </div>

          </div>

          {/* Left Side: Dynamic Showcase (Interactive Tool / Mockup) */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-purple-100 shadow-xl shadow-purple-900/5 p-5 space-y-5 relative">
              
              {/* Badge for visual decoration */}
              <div className="absolute -top-3 -left-3 bg-gradient-to-r from-purple-700 via-[#9c27b0] to-purple-800 text-white px-2.5 py-1 rounded-xl text-[9px] font-bold flex items-center gap-1 shadow-md">
                <Sparkle className="w-3 h-3 fill-current animate-spin-slow" />
                <span>شبیه‌ساز خدمات اداری</span>
              </div>

              {/* Tabs Switcher inside Showcase */}
              <div className="flex bg-purple-50/60 p-1 rounded-xl">
                <button
                  onClick={() => setActiveTab('estimator')}
                  className={`w-1/2 py-2 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer
                    ${activeTab === 'estimator' 
                      ? 'bg-white text-[#9c27b0] shadow-sm border border-purple-100' 
                      : 'text-slate-500 hover:text-slate-800'
                    }
                  `}
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>محاسبه‌گر هزینه و زمان اداری</span>
                </button>
                <button
                  onClick={() => setActiveTab('tracking')}
                  className={`w-1/2 py-2 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer
                    ${activeTab === 'tracking' 
                      ? 'bg-white text-[#9c27b0] shadow-sm border border-purple-100' 
                      : 'text-slate-500 hover:text-slate-800'
                    }
                  `}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>رهگیری زنده پرونده فرضی</span>
                </button>
              </div>

              {/* Tab 1: ESTIMATOR WIDGET */}
              {activeTab === 'estimator' && (
                <div className="space-y-4 text-right animate-fade-in">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase">انتخاب خدمت اداری جهت بررسی:</label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      className="w-full bg-purple-50/30 border border-purple-100 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#9c27b0]"
                    >
                      <option value="">-- یک خدمت اداری را انتخاب کنید --</option>
                      {services.map(s => (
                        <option key={s.id} value={s.id}>{s.title}</option>
                      ))}
                    </select>
                  </div>

                  {selectedService ? (
                    <div className="space-y-4">
                      {/* Grid representation */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-0.5">
                          <span className="text-[9px] text-slate-400">هزینه قانونی نهایی:</span>
                          <p className="text-xs font-bold text-slate-800">{formatPrice(selectedService.price)}</p>
                        </div>
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-0.5">
                          <span className="text-[9px] text-slate-400">میانگین مدت زمان تحویل:</span>
                          <p className="text-xs font-bold text-slate-800">{formatNumber(selectedService.estCompletionDays)} روز کاری</p>
                        </div>
                      </div>

                      {/* Documents list checklist */}
                      <div className="space-y-2">
                        <span className="text-[10px] font-bold text-slate-400">مدارک هویتی اجباری مورد نیاز:</span>
                        <div className="space-y-1 bg-slate-50/50 p-3 rounded-xl border border-slate-100">
                          {selectedService.requiredDocuments.map((doc, idx) => (
                            <div key={idx} className="flex items-center gap-1.5 text-[10px] text-slate-600 font-semibold">
                              <CheckCircle className="w-3 h-3 text-emerald-500 shrink-0" />
                              <span>{doc}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                                      {/* CTA within estimation */}
                      <button
                        onClick={() => onSelectService(selectedService)}
                        className="w-full py-2.5 bg-[#9c27b0] hover:bg-purple-800 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-purple-900/15 cursor-pointer"
                      >
                        <span>ثبت فوری درخواست {selectedService.title}</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="py-10 text-center text-xs text-slate-400">
                      لطفاً برای تخمین هزینه، مدارک و روزهای کاری، یکی از خدمات را از منوی بالا انتخاب کنید.
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: TRACKING MOCKUP */}
              {activeTab === 'tracking' && (
                <div className="space-y-4 text-right animate-fade-in">
                  {/* Header metadata */}
                  <div className="flex justify-between items-center pb-2.5 border-b border-slate-100">
                    <div>
                      <span className="text-[9px] text-slate-400 font-mono">درخواست شبیه‌سازی شده: AM-88902813</span>
                      <h4 className="text-xs font-bold text-slate-800">کارت سوخت المثنی پژو ۲۰۷</h4>
                    </div>
                    <span className="bg-purple-50 text-[#9c27b0] border border-purple-100 px-2 py-0.5 rounded text-[9px] font-bold">در حال پردازش</span>
                  </div>

                  {/* Tracking Nodes */}
                  <div className="space-y-3 relative border-r border-slate-100 pr-4 mr-1.5">
                    {[
                      { title: "ثبت پرونده و بارگذاری مدارک", date: "دیروز ۱۰:۰۰", desc: "مدارک شما تایید شده و به پلیس راهور انتقال یافت.", active: true },
                      { title: "ارسال مدارک به ناجی (راهور)", date: "دیروز ۱۴:۳۰", desc: "پرونده تایید فنی اولیه راهور را دریافت نمود.", active: true },
                      { title: "تایید اصالت سند و تخصیص پلاک", date: "امروز ۰۹:۱۵", desc: "پلاک تخصیص یافت، کارت در نوبت چاپ نهایی صادر کننده.", active: true, highlighted: true }
                    ].map((step, idx) => (
                      <div key={idx} className="relative text-xs">
                        {/* Dot */}
                        <span className={`absolute -right-[20.5px] top-1 w-2 h-2 rounded-full border border-white ring-2 ${step.highlighted ? 'bg-[#9c27b0] ring-purple-100' : 'bg-slate-300 ring-slate-100'}`}></span>
                        <div className="space-y-0.5">
                          <div className="flex justify-between font-bold text-[10.5px]">
                            <span className={step.highlighted ? 'text-[#9c27b0]' : 'text-slate-800'}>{step.title}</span>
                            <span className="text-[9px] text-slate-400 font-mono font-medium">{step.date}</span>
                          </div>
                          <p className="text-[10px] text-slate-400 leading-normal">{step.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Operator conversation excerpt */}
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 space-y-2">
                    <div className="flex items-center gap-1 text-[9px] text-slate-400 font-bold">
                      <MessageCircle className="w-3.5 h-3.5 text-[#9c27b0]" />
                      <span>آخرین گفتگو با کارشناس ارشد پرونده:</span>
                    </div>
                    <p className="text-[10px] text-slate-700 bg-white p-2 rounded-lg border border-slate-50 leading-relaxed font-semibold">
                      "جناب رضایی، پلاک تایید شد. نیازی به پرکردن فرم اضافه در پلیس+۱۰ نیست. نسخه المثنی صادر شد و شماره بارکد مرسوله پستی تا ساعات آینده در همین بخش صادر خواهد شد."
                    </p>
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>

        {/* Dynamic Stats Row with premium grid styles */}
        <div className="max-w-4xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 pt-12 mt-12 border-t border-slate-200/60 text-center">
          <div className="space-y-0.5">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">{formatNumber("145000")}+</p>
            <p className="text-[10px] sm:text-xs font-bold text-slate-400">پرونده موفق برون‌سپاری شده</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">{formatNumber("45")}</p>
            <p className="text-[10px] sm:text-xs font-bold text-slate-400">خدمت فعال دولتی و ثبتی</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">{formatNumber("10")}</p>
            <p className="text-[10px] sm:text-xs font-bold text-slate-400">دقیقه میانگین زمان ثبت نام</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-800 to-[#9c27b0] bg-clip-text text-transparent">{formatNumber("99.8")}%</p>
            <p className="text-[10px] sm:text-xs font-bold text-slate-400">رضایت و اعتماد کامل کاربران</p>
          </div>
        </div>

      </div>
    </div>
  );
}
