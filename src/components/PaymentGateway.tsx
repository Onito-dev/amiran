import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertCircle, RefreshCw, Calendar, CreditCard, Lock, ArrowRight, CheckCircle2 } from 'lucide-react';
import { formatPrice, formatNumber } from '../utils/jalali.js';

interface PaymentGatewayProps {
  amount: number;
  trackingCode: string;
  serviceTitle: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export default function PaymentGateway({ amount, trackingCode, serviceTitle, onSuccess, onCancel }: PaymentGatewayProps) {
  const [cardNumber, setCardNumber] = useState(['', '', '', '']);
  const [cvv2, setCvv2] = useState('');
  const [expMonth, setExpMonth] = useState('');
  const [expYear, setExpYear] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [userCaptcha, setUserCaptcha] = useState('');
  const [secondPassword, setSecondPassword] = useState('');
  const [otpTimer, setOtpTimer] = useState<number | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccessState, setIsSuccessState] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Generate random captcha on load
  const generateCaptcha = () => {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setCaptcha(code);
  };

  useEffect(() => {
    generateCaptcha();
  }, []);

  // Timer countdown for Dynamic Password OTP
  useEffect(() => {
    if (otpTimer === null) return;
    if (otpTimer === 0) {
      setOtpTimer(null);
      return;
    }
    const tid = setTimeout(() => setOtpTimer(otpTimer - 1), 1000);
    return () => clearTimeout(tid);
  }, [otpTimer]);

  const handleCardNumberChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '').slice(0, 4);
    const newCardNumber = [...cardNumber];
    newCardNumber[index] = clean;
    setCardNumber(newCardNumber);

    // Auto focus next input
    if (clean.length === 4 && index < 3) {
      const nextInput = document.getElementById(`card-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleSendOtp = () => {
    const fullCard = cardNumber.join('');
    if (fullCard.length !== 16) {
      setError('شماره کارت ۱۶ رقمی را به طور کامل وارد کنید.');
      return;
    }
    setError(null);
    setOtpSent(true);
    setOtpTimer(120);
    // Auto fill a simulated OTP for the user convenience after 1 second
    setTimeout(() => {
      setSecondPassword('59483');
    }, 1200);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const fullCard = cardNumber.join('');
    if (fullCard.length !== 16) {
      setError('شماره کارت وارد شده معتبر نیست.');
      return;
    }
    if (cvv2.length < 3 || cvv2.length > 4) {
      setError('کد CVV2 نامعتبر است (باید ۳ یا ۴ رقم باشد).');
      return;
    }
    if (!expMonth || !expYear || Number(expMonth) < 1 || Number(expMonth) > 12) {
      setError('تاریخ انقضا نادرست است.');
      return;
    }
    if (userCaptcha !== captcha) {
      setError('کد امنیتی تصویر اشتباه وارد شده است.');
      generateCaptcha();
      return;
    }
    if (!secondPassword) {
      setError('رمز دوم پویا الزامی است.');
      return;
    }

    setIsSubmitting(true);
    
    // Simulate gateway verification
    setTimeout(() => {
      setIsSubmitting(false);
      setIsSuccessState(true);
      setTimeout(() => {
        onSuccess();
      }, 2000);
    }, 1500);
  };

  if (isSuccessState) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 rtl-dir">
        <div className="bg-white p-8 rounded-3xl shadow-xl border border-emerald-100 max-w-md w-full text-center space-y-6">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto animate-bounce">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-gray-900">پرداخت با موفقیت انجام شد</h2>
            <p className="text-sm text-gray-500">مبلغ تراکنش به صورت امن واریز گردید.</p>
          </div>
          <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100 text-right text-sm space-y-2">
            <div className="flex justify-between text-gray-700">
              <span>کد پیگیری پرداخت:</span>
              <span className="font-mono font-medium">PE-{Math.floor(10000000 + Math.random() * 90000000)}</span>
            </div>
            <div className="flex justify-between text-gray-700">
              <span>کد رهگیری امیران:</span>
              <span className="font-mono font-medium text-emerald-700">{trackingCode}</span>
            </div>
            <div className="flex justify-between text-gray-700">
              <span>مبلغ پرداختی:</span>
              <span className="font-semibold">{formatPrice(amount)}</span>
            </div>
          </div>
          <p className="text-xs text-gray-400 animate-pulse">در حال بازگشت به سامانه امیران...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-12 px-4 flex items-center justify-center rtl-dir">
      <div className="max-w-4xl w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200/60 grid grid-cols-1 md:grid-cols-12">
        
        {/* Left Side: Order Summary & Info */}
        <div className="md:col-span-5 bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 text-white p-8 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center text-purple-300 border border-purple-500/30">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-black tracking-tight">شبکه الکترونیکی پرداخت (شاپرک)</h1>
                <p className="text-[10px] text-slate-400">اتصال امن به درگاه بانک مرکزی</p>
              </div>
            </div>

            <div className="border-t border-slate-700/60 pt-6 space-y-4">
              <div>
                <p className="text-xs text-slate-400">نام پذیرنده:</p>
                <p className="text-sm font-bold text-slate-200 mt-1">امیران - سامانه ملی خدمات اداری</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">بابت خدمت:</p>
                <p className="text-sm font-medium text-slate-200 mt-1">{serviceTitle}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">کد پیگیری سفارش:</p>
                <p className="text-sm font-mono text-purple-300 mt-1">{trackingCode}</p>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-700/60 pt-6 mt-8 md:mt-0">
            <p className="text-xs text-slate-400">مبلغ قابل پرداخت:</p>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-2xl font-black text-white">{formatNumber(amount)}</span>
              <span className="text-xs text-slate-300">تومان</span>
            </div>
            <div className="mt-4 flex items-center gap-2 text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-2.5">
              <Lock className="w-3.5 h-3.5 flex-shrink-0" />
              <span>این درگاه تحت نظارت مستقیم شبکه شاپرک و پروتکل رمزنگاری SSL صادر شده است.</span>
            </div>
          </div>
        </div>

        {/* Right Side: Gateway Form */}
        <form onSubmit={handleSubmit} className="md:col-span-7 p-8 space-y-6">
          <div className="flex justify-between items-center pb-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-gray-800">اطلاعات کارت بانکی</h2>
            <button
              type="button"
              onClick={onCancel}
              className="text-xs text-rose-500 hover:text-rose-600 flex items-center gap-1 font-medium transition-colors cursor-pointer"
            >
              <span>انصراف و بازگشت</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-100 rounded-2xl p-4 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Card Number */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-gray-600 flex justify-between">
              <span>شماره کارت ۱۶ رقمی:</span>
              <CreditCard className="w-4 h-4 text-slate-400" />
            </label>
            <div className="grid grid-cols-4 gap-2" dir="ltr">
              {[0, 1, 2, 3].map((idx) => (
                <input
                  key={idx}
                  id={`card-${idx}`}
                  type="text"
                  maxLength={4}
                  value={cardNumber[idx]}
                  onChange={(e) => handleCardNumberChange(idx, e.target.value)}
                  placeholder="••••"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-base transition-all"
                />
              ))}
            </div>
          </div>

          {/* CVV2 and Expiration Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-600">کد امنیتی CVV2:</label>
              <input
                type="password"
                maxLength={4}
                value={cvv2}
                onChange={(e) => setCvv2(e.target.value.replace(/\D/g, ''))}
                placeholder="۳ یا ۴ رقم پشت کارت"
                className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm transition-all"
                dir="ltr"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-600 flex justify-between">
                <span>تاریخ انقضای کارت:</span>
                <Calendar className="w-4 h-4 text-slate-400" />
              </label>
              <div className="flex gap-2" dir="ltr">
                <input
                  type="text"
                  maxLength={2}
                  placeholder="سال"
                  value={expYear}
                  onChange={(e) => setExpYear(e.target.value.replace(/\D/g, ''))}
                  className="w-1/2 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm transition-all"
                />
                <span className="text-slate-300 text-xl self-center">/</span>
                <input
                  type="text"
                  maxLength={2}
                  placeholder="ماه"
                  value={expMonth}
                  onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, ''))}
                  className="w-1/2 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm transition-all"
                />
              </div>
            </div>
          </div>

          {/* Captcha Security Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-600">کد امنیتی تصویر:</label>
              <input
                type="text"
                maxLength={4}
                value={userCaptcha}
                onChange={(e) => setUserCaptcha(e.target.value.replace(/\D/g, ''))}
                placeholder="عدد ۴ رقمی بالا"
                className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm transition-all"
                dir="ltr"
              />
            </div>

            <div className="flex items-center justify-between gap-3 bg-slate-50 p-2 rounded-xl border border-slate-200 h-[50px]">
              <span className="text-lg font-black tracking-widest text-slate-700 select-none font-mono flex-1 text-center bg-slate-200/50 py-1.5 rounded-lg">
                {captcha}
              </span>
              <button
                type="button"
                onClick={generateCaptcha}
                className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-500 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* OTP Second Password */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-gray-600">رمز دوم پویا:</label>
            <div className="flex gap-2">
              <input
                type="password"
                maxLength={6}
                value={secondPassword}
                onChange={(e) => setSecondPassword(e.target.value.replace(/\D/g, ''))}
                placeholder="رمز ارسال شده به شماره شما"
                className="flex-1 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm transition-all"
                dir="ltr"
              />
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={otpTimer !== null}
                className={`px-4 text-xs font-semibold rounded-xl border transition-all truncate cursor-pointer
                  ${otpTimer !== null 
                    ? 'bg-slate-50 text-slate-400 border-slate-200' 
                    : 'bg-purple-50 hover:bg-purple-100 text-[#9c27b0] border-purple-200'
                  }
                `}
              >
                {otpTimer !== null ? `ارسال مجدد (${otpTimer})` : 'درخواست رمز پویا'}
              </button>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#9c27b0] hover:bg-purple-800 text-white font-extrabold py-4 rounded-xl shadow-md shadow-purple-900/15 transition-all text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>در حال پرداخت و بررسی تراکنش...</span>
              </>
            ) : (
              <span>پرداخت نهایی {formatPrice(amount)}</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
