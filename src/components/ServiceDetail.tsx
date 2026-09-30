import React from 'react';
import { Service } from '../types.js';
import { Clock, ShieldAlert, ArrowRight, CheckCircle, FileText, ChevronLeft, HelpCircle } from 'lucide-react';
import { formatPrice } from '../utils/jalali.js';

interface ServiceDetailProps {
  service: Service;
  onBack: () => void;
  onStartRequest: () => void;
  isLoggedIn: boolean;
  onOpenAuth: () => void;
}

export default function ServiceDetail({ service, onBack, onStartRequest, isLoggedIn, onOpenAuth }: ServiceDetailProps) {
  // Static mock FAQ list for any service to enrich layout
  const faqs = [
    { q: "آیا برای انجام این خدمت نیاز به مراجعه حضوری است؟", a: "خیر، فرآیند امیرانت به صورت صد در صد آنلاین است. کلیه کارشناسان ما به عنوان وکیل ثبتی و اداری شما کارهای فیزیکی را به نمایندگی انجام می‌دهند." },
    { q: "چه مدت زمان می‌برد تا فایل نهایی یا مدرک صادر شود؟", a: `میانگین زمان پردازش برای این خدمت مشخصاً ${service.estCompletionDays} روز کاری از زمان تایید مدارک توسط اپراتور است.` },
    { q: "چگونه وضعیت پیشرفت کارم را پیگیری کنم؟", a: "از بخش کارتابل کاربری می‌توانید به صورت مرحله به مرحله روی نمودار زمانی کارتان را رصد کنید و با پشتیبان اختصاصی خود چت کنید." }
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 rtl-dir text-right space-y-8 animate-fade-in">
      
      {/* Back Button */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#9c27b0] font-bold transition-colors cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>بازگشت به لیست خدمات</span>
      </button>

      {/* Hero Header Area */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-purple-100 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        
        {/* Left Stats Info */}
        <div className="md:col-span-8 space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-[#9c27b0] text-[10px] font-bold border border-purple-100">
            <span>{service.category}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
            {service.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed font-medium">
            {service.description}
          </p>

          <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-500">
            <span className="flex items-center gap-1 font-medium">
              <Clock className="w-4 h-4 text-[#9c27b0]" />
              <span>زمان حدودی تکمیل: <strong>{service.estCompletionDays} روز کاری</strong></span>
            </span>
            <span className="flex items-center gap-1 font-medium">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span>پشتیبانی آنلاین و اپراتوری</span>
            </span>
          </div>
        </div>

        {/* Right Pricing Order Action */}
        <div className="md:col-span-4 bg-purple-50/30 p-6 rounded-2xl border border-purple-100 text-center space-y-4">
          <div>
            <p className="text-xs text-slate-400 font-bold">هزینه کامل و نهایی خدمت:</p>
            <p className="text-2xl font-black text-[#9c27b0] mt-1">{formatPrice(service.price)}</p>
          </div>
          
          <button
            onClick={isLoggedIn ? onStartRequest : onOpenAuth}
            className="w-full bg-[#9c27b0] hover:bg-purple-800 text-white font-extrabold py-3 rounded-xl shadow-md shadow-purple-900/15 text-xs transition-all cursor-pointer"
          >
            {isLoggedIn ? 'شروع فرآیند ثبت درخواست' : 'ورود جهت شروع درخواست'}
          </button>
          
          <p className="text-[10px] text-slate-400 font-bold">انتقال مستقیم به مرحله بارگذاری مدارک و پرداخت آنلاین</p>
        </div>
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        
        {/* Left Col: Required Documents */}
        <div className="md:col-span-7 bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#9c27b0]" />
            <span>مدارک مورد نیاز جهت بارگذاری</span>
          </h3>
          <p className="text-xs text-gray-400">جهت شروع فرآیند اداری، بارگذاری مدارک زیر با کیفیت بالا و به صورت خوانا الزامی می‌باشد:</p>

          <div className="space-y-3">
            {(Array.isArray(service.requiredDocuments) && service.requiredDocuments.length > 0 ? service.requiredDocuments : ['کارت ملی هوشمند']).map((doc, idx) => (
              <div key={idx} className="flex items-start gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <span className="w-5 h-5 rounded-full bg-purple-50 text-[#9c27b0] border border-purple-100 text-xs font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-xs font-semibold text-gray-700 leading-normal">{doc}</span>
              </div>
            ))}
          </div>

          <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100 text-amber-800 text-xs flex gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <span>مدارک اسکن شده باید بدون روتوش، خوانا و با فرمت‌های رایج تصویر یا PDF باشند. عکس‌های موبایلی واضح نیز مورد تایید اپراتور است.</span>
          </div>
        </div>

        {/* Right Col: FAQ */}
        <div className="md:col-span-5 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#9c27b0]" />
            <span>پرسش‌های متداول خدمت</span>
          </h3>

          <div className="space-y-4">
            {faqs.map((faq, idx) => (
              <div key={idx} className="space-y-1 pb-4 border-b border-gray-100 last:border-b-0">
                <h4 className="text-xs font-bold text-gray-800">{faq.q}</h4>
                <p className="text-xs text-gray-400 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>

      </div>

    </div>
  );
}
