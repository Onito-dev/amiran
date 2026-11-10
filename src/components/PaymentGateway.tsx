import React, { useState, useEffect } from 'react';
import { apiFetch } from '../utils/api.js';
import { 
  ShieldCheck, 
  AlertCircle, 
  RefreshCw, 
  Calendar, 
  CreditCard, 
  Lock, 
  ArrowRight, 
  CheckCircle2, 
  ExternalLink,
  Printer,
  Smartphone,
  Info
} from 'lucide-react';
import { formatPrice, formatNumber } from '../utils/jalali.js';
import { detectCardBank } from '../utils/zarinpal';

export interface PaymentGatewayReceipt {
  walletBalance?: number;
  refId: string;
  cardPan: string;
  authority: string;
  amount: number;
  timestamp: string;
  trackingCode: string;
}

interface PaymentGatewayProps {
  amount: number; // in Tomans
  trackingCode: string;
  serviceTitle: string;
  requestId?: string;
  type?: 'request' | 'wallet';
  userPhone?: string;
  onSuccess: (receipt?: PaymentGatewayReceipt) => void;
  onCancel: () => void;
}

export default function PaymentGateway({ 
  amount, 
  trackingCode, 
  serviceTitle, 
  requestId,
  type = 'request',
  userPhone,
  onSuccess, 
  onCancel 
}: PaymentGatewayProps) {
  const [cardNumber, setCardNumber] = useState(['', '', '', '']);
  const [cvv2, setCvv2] = useState('');
  const [expMonth, setExpMonth] = useState('');
  const [expYear, setExpYear] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [userCaptcha, setUserCaptcha] = useState('');
  const [secondPassword, setSecondPassword] = useState('');
  const [otpTimer, setOtpTimer] = useState<number | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [smsNotification, setSmsNotification] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccessState, setIsSuccessState] = useState(false);
  const [receiptData, setReceiptData] = useState<PaymentGatewayReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ZarinPal session state
  const [authority, setAuthority] = useState<string>('');
  const [paymentUrl, setPaymentUrl] = useState<string>('');
  const [isSandbox, setIsSandbox] = useState<boolean>(true);
  const [sessionTimer, setSessionTimer] = useState<number>(900); // 15 minutes session countdown

  // Card detection
  const fullCardNumber = cardNumber.join('');
  const detectedBank = detectCardBank(fullCardNumber);

  // Generate random captcha on load
  const generateCaptcha = () => {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setCaptcha(code);
  };

  // Request ZarinPal payment token on mount
  useEffect(() => {
    generateCaptcha();

    async function initZarinpalSession() {
      try {
        const res = await apiFetch('/api/v1/payment/zarinpal/request', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount,
            type,
            targetId: requestId || trackingCode,
            mobile: userPhone,
            description: `پرداخت بابت ${serviceTitle} - پیشخوان امیرانت`,
          }),
        });
        const data = await res.json();
        if (data.success && data.authority) {
          setAuthority(data.authority);
          setPaymentUrl(data.paymentUrl);
          setIsSandbox(!!data.isSandbox);
        } else {
          // Fallback authority
          setAuthority('A000' + Date.now().toString(36).toUpperCase());
        }
      } catch (err) {
        console.warn('Zarinpal session init fallback:', err);
        setAuthority('A000' + Date.now().toString(36).toUpperCase());
      }
    }

    initZarinpalSession();
  }, [amount, requestId, trackingCode, type, userPhone, serviceTitle]);

  // Session timer countdown (15 minutes)
  useEffect(() => {
    if (sessionTimer <= 0) return;
    const interval = setInterval(() => {
      setSessionTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [sessionTimer]);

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
    if (fullCardNumber.length !== 16) {
      setError('شماره کارت ۱۶ رقمی را به طور کامل وارد کنید.');
      return;
    }
    setError(null);
    setOtpSent(true);
    setOtpTimer(120);

    const simulatedOtp = Math.floor(10000 + Math.random() * 90000).toString();
    
    // Realistic banking SMS alert
    setSmsNotification(`پیامک بانک: رمز یکبارمصرف شما ${simulatedOtp} می‌باشد (معتبر تا ۲ دقیقه).`);
    setTimeout(() => {
      setSecondPassword(simulatedOtp);
    }, 900);

    setTimeout(() => {
      setSmsNotification(null);
    }, 8000);
  };

  const handleFillDemoCard = () => {
    setCardNumber(['6037', '9974', '8213', '4590']);
    setCvv2('382');
    setExpMonth('08');
    setExpYear('06');
    setUserCaptcha(captcha);
    setSecondPassword('59483');
    setOtpSent(true);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullCardNumber.length !== 16) {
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
      setError('رمز دوم پویا الزامی است. دکمه درخواست رمز پویا را بزنید.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Execute real verification call to ZarinPal / Shaparak API
      // FAIL CLOSED: any error or rejection surfaces to the user — the old
      // behavior of fabricating a success receipt on network errors is removed.
      const response = await apiFetch('/api/v1/payment/zarinpal/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authority,
          amount,
          requestId,
          type,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        const timestamp = new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) + ' - ' + new Date().toLocaleDateString('fa-IR');
        const receipt: PaymentGatewayReceipt = {
          walletBalance: data.walletBalance,
          refId: data.refId,
          cardPan: data.cardPan || `${fullCardNumber.slice(0, 4)}-****-****-${fullCardNumber.slice(12)}`,
          authority: authority,
          amount,
          timestamp,
          trackingCode,
        };

        setReceiptData(receipt);
        setIsSubmitting(false);
        setIsSuccessState(true);
      } else {
        setError(data.error || 'خطا در تایید تراکنش بانکی. لطفا مجددا تلاش فرمایید.');
        setIsSubmitting(false);
      }
    } catch (err: any) {
      console.error('Payment verify error:', err);
      setError('ارتباط با سامانه پرداخت برقرار نشد و پرداخت تایید نشد. در صورت کسر وجه، مبلغ طی ۷۲ ساعت بازمی‌گردد.');
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const minutesRemaining = Math.floor(sessionTimer / 60);
  const secondsRemaining = (sessionTimer % 60).toString().padStart(2, '0');

  // Success Receipt State (Official Shaparak & ZarinPal Digital Receipt)
  if (isSuccessState && receiptData) {
    return (
      <div className="min-h-screen bg-slate-100 py-10 px-4 flex items-center justify-center rtl-dir">
        <div className="bg-white p-6 sm:p-9 rounded-3xl shadow-2xl border border-emerald-200 max-w-lg w-full space-y-6 animate-fade-in">
          
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center border border-emerald-100 shadow-2xs">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900">رسید پرداخت الکترونیک</h2>
                <p className="text-[11px] font-bold text-emerald-600">تراکنش درگاه زرین‌پال با موفقیت تایید شد</p>
              </div>
            </div>

            {/* ZarinPal Badge */}
            <div className="bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1 rounded-xl text-[10px] font-black flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
              <span>زرین‌پال و شاپرک</span>
            </div>
          </div>

          {/* Amount Badge */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-center space-y-1">
            <span className="text-xs text-slate-500 font-bold block">مبلغ پرداخت شده:</span>
            <div className="flex items-center justify-center gap-1.5">
              <span className="text-2xl sm:text-3xl font-black text-slate-900">{formatPrice(receiptData.amount)}</span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              معادل {new Intl.NumberFormat('fa-IR').format(receiptData.amount * 10)} ریال
            </span>
          </div>

          {/* Details Table */}
          <div className="bg-slate-50/50 rounded-2xl border border-slate-100 p-4 space-y-3 text-xs sm:text-sm">
            <div className="flex justify-between items-center text-slate-600 pb-2 border-b border-slate-200/60">
              <span className="font-bold">شماره ارجاع شاپرک (RefID):</span>
              <span className="font-mono font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200/60">
                {receiptData.refId}
              </span>
            </div>

            <div className="flex justify-between items-center text-slate-600 pb-2 border-b border-slate-200/60">
              <span className="font-bold">کد پیگیری زرین‌پال (Authority):</span>
              <span className="font-mono text-[11px] text-slate-700 max-w-[180px] truncate" title={receiptData.authority}>
                {receiptData.authority}
              </span>
            </div>

            <div className="flex justify-between items-center text-slate-600 pb-2 border-b border-slate-200/60">
              <span className="font-bold">شناسه پرونده در سامانه:</span>
              <span className="font-mono font-black text-purple-700">{receiptData.trackingCode}</span>
            </div>

            <div className="flex justify-between items-center text-slate-600 pb-2 border-b border-slate-200/60">
              <span className="font-bold">پذیرنده اینترنتی:</span>
              <span className="font-black text-slate-800">پیشخوان خدمات الکترونیک امیرانت</span>
            </div>

            <div className="flex justify-between items-center text-slate-600 pb-2 border-b border-slate-200/60">
              <span className="font-bold">کارت پرداخت‌کننده:</span>
              <span className="font-mono font-bold text-slate-800" dir="ltr">{receiptData.cardPan}</span>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span className="font-bold">تاریخ و زمان تراکنش:</span>
              <span className="text-slate-700 font-medium">{receiptData.timestamp}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              onClick={handlePrintReceipt}
              className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>چاپ رسید</span>
            </button>

            <button
              onClick={() => onSuccess(receiptData)}
              className="flex-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-black shadow-md shadow-emerald-700/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تکمیل و بازگشت به سامانه</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-8 sm:py-12 px-3 sm:px-4 flex items-center justify-center rtl-dir">
      
      {/* Dynamic SMS alert toast */}
      {smsNotification && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 text-xs sm:text-sm font-bold flex items-center gap-3 animate-bounce">
          <Smartphone className="w-5 h-5 text-amber-400 shrink-0" />
          <span>{smsNotification}</span>
        </div>
      )}

      <div className="max-w-4xl w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200/80 grid grid-cols-1 md:grid-cols-12">
        
        {/* Left Side: ZarinPal & Order Summary & Info */}
        <div className="md:col-span-5 bg-gradient-to-br from-slate-950 via-[#1a1c2e] to-[#0f172a] text-white p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
          
          {/* Subtle decorative glow */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>

          <div className="space-y-6 relative z-10">
            
            {/* Top Brand Banner */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-400/20 flex items-center justify-center text-amber-300 border border-amber-400/30">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-sm sm:text-base font-black tracking-tight text-white flex items-center gap-1.5">
                    <span>درگاه پرداخت زرین‌پال</span>
                  </h1>
                  <p className="text-[10px] text-amber-300 font-bold">شبکه الکترونیکی پرداخت کارت (شاپرک)</p>
                </div>
              </div>

              {/* Status Badge */}
              <div className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                {isSandbox ? 'درگاه تستی (سندباکس)' : 'درگاه فعال (زرین‌گیت)'}
              </div>
            </div>

            {/* Merchant & Order Info */}
            <div className="space-y-3.5 text-xs text-slate-300">
              <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 text-[11px] block">نام پذیرنده قانونی:</span>
                <span className="text-sm font-black text-amber-200 mt-0.5 block">پیشخوان خدمات الکترونیک امیرانت</span>
              </div>

              <div>
                <span className="text-slate-400 text-[11px] block">بابت سفارش / خدمت:</span>
                <span className="text-xs font-bold text-slate-100 mt-0.5 block line-clamp-2">{serviceTitle}</span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-slate-800/80">
                <span className="text-slate-400 text-[11px]">شناسه ارجاع (Authority):</span>
                <span className="text-[11px] font-mono text-amber-300 truncate max-w-[140px]" title={authority || 'در حال دریافت...'}>
                  {authority ? authority.slice(0, 16) + '...' : 'در حال دریافت...'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px]">کد پیگیری پرونده:</span>
                <span className="text-xs font-mono font-bold text-purple-300">{trackingCode}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px]">زمان باقیمانده اتصال:</span>
                <span className="text-xs font-mono font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/20">
                  {minutesRemaining}:{secondsRemaining}
                </span>
              </div>
            </div>
          </div>

          {/* Amount Box */}
          <div className="border-t border-slate-800 pt-5 mt-6 relative z-10 space-y-3">
            <div>
              <span className="text-xs text-slate-400 block font-medium">مبلغ قابل پرداخت:</span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl sm:text-3xl font-black text-white">{formatNumber(amount)}</span>
                <span className="text-xs font-bold text-amber-300">تومان</span>
              </div>
              <span className="text-[11px] text-slate-400 block font-mono mt-0.5">
                معادل {formatNumber(amount * 10)} ریال
              </span>
            </div>

            <div className="flex items-center gap-2 text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-2.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>اتصال امن SSL و پرداخت از طریق درگاه رسمی زرین‌پال (دارای مجوز شاپرک).</span>
            </div>
          </div>
        </div>

        {/* Right Side: Gateway Form */}
        <form onSubmit={handleSubmit} className="md:col-span-7 p-6 sm:p-8 space-y-5">
          
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm sm:text-base font-black text-slate-900">مشخصات کارت بانکی</h2>
              
              {/* Quick test card filler */}
              <button
                type="button"
                onClick={handleFillDemoCard}
                className="text-[11px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 rounded-lg font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="تکمیل خودکار اطلاعات کارت بانکی شتاب جهت تست سریع درگاه"
              >
                <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                <span>کارت آزمایشی</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onCancel}
              className="text-xs text-rose-500 hover:text-rose-600 flex items-center gap-1 font-black transition-colors cursor-pointer self-start sm:self-auto"
            >
              <span>انصراف و بازگشت</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 text-red-700 text-xs flex items-start gap-2 animate-fade-in">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Card Number & Detected Bank */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <span>شماره کارت ۱۶ رقمی شتاب:</span>
              </span>
              
              {/* Detected Bank Badge */}
              {fullCardNumber.length >= 6 && (
                <span className={`text-[10px] font-black text-white px-2 py-0.5 rounded-md ${detectedBank.color} animate-fade-in`}>
                  {detectedBank.name}
                </span>
              )}
            </div>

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
                  className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-2.5 sm:py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm sm:text-base font-black transition-all"
                />
              ))}
            </div>
          </div>

          {/* CVV2 and Expiration Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">کد امنیتی CVV2:</label>
              <input
                type="password"
                maxLength={4}
                value={cvv2}
                onChange={(e) => setCvv2(e.target.value.replace(/\D/g, ''))}
                placeholder="۳ یا ۴ رقم روی کارت"
                className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-2.5 sm:py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm font-black transition-all"
                dir="ltr"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex justify-between items-center">
                <span>تاریخ انقضای کارت:</span>
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
              </label>
              <div className="flex gap-2" dir="ltr">
                <input
                  type="text"
                  maxLength={2}
                  placeholder="سال"
                  value={expYear}
                  onChange={(e) => setExpYear(e.target.value.replace(/\D/g, ''))}
                  className="w-1/2 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-2.5 sm:py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm font-black transition-all"
                />
                <span className="text-slate-300 text-lg self-center">/</span>
                <input
                  type="text"
                  maxLength={2}
                  placeholder="ماه"
                  value={expMonth}
                  onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, ''))}
                  className="w-1/2 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-2.5 sm:py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm font-black transition-all"
                />
              </div>
            </div>
          </div>

          {/* Captcha Security Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">کد امنیتی تصویر:</label>
              <input
                type="text"
                maxLength={4}
                value={userCaptcha}
                onChange={(e) => setUserCaptcha(e.target.value.replace(/\D/g, ''))}
                placeholder="عدد ۴ رقمی مقابل"
                className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-2.5 sm:py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm font-black transition-all"
                dir="ltr"
              />
            </div>

            <div className="flex items-center justify-between gap-2 bg-slate-100/70 p-1.5 rounded-xl border border-slate-200 h-[46px] sm:h-[50px]">
              <span className="text-base sm:text-lg font-black tracking-widest text-slate-800 select-none font-mono flex-1 text-center bg-white py-1 rounded-lg border border-slate-200/80 shadow-2xs">
                {captcha}
              </span>
              <button
                type="button"
                onClick={generateCaptcha}
                className="p-2 hover:bg-white rounded-lg text-slate-600 transition-colors cursor-pointer border border-transparent hover:border-slate-200"
                title="تغییر تصویر امنیتی"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* OTP Second Password */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">رمز دوم پویا (پیامکی):</label>
            <div className="flex gap-2">
              <input
                type="password"
                maxLength={7}
                value={secondPassword}
                onChange={(e) => setSecondPassword(e.target.value.replace(/\D/g, ''))}
                placeholder="رمز ارسال شده به شماره تلفن"
                className="flex-1 bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white text-center font-mono py-2.5 sm:py-3 rounded-xl focus:ring-2 focus:ring-purple-100 outline-none text-sm font-black transition-all"
                dir="ltr"
              />
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={otpTimer !== null}
                className={`px-3 sm:px-4 text-xs font-black rounded-xl border transition-all truncate cursor-pointer shrink-0
                  ${otpTimer !== null 
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed' 
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 shadow-2xs'
                  }
                `}
              >
                {otpTimer !== null ? `ارسال مجدد (${otpTimer} ثانیه)` : 'درخواست رمز پویا'}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#9c27b0] hover:bg-purple-800 disabled:opacity-60 text-white font-black py-3.5 sm:py-4 rounded-xl shadow-md shadow-purple-900/15 transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer mt-2"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>در حال استعلام و اعتبارسنجی از زرین‌پال و شاپرک...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>پرداخت و تایید نهایی در زرین‌پال ({formatPrice(amount)})</span>
              </>
            )}
          </button>

          {/* Footer note */}
          <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>شماره پشتیبانی زرین‌پال: ۰۲۱-۸۸۷۷۶۶۵۵</span>
            <span className="font-mono">Shaparak v4 Gateway</span>
          </div>
        </form>
      </div>
    </div>
  );
}
