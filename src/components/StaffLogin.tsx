import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck, Phone, KeyRound, LogIn, RotateCcw, Lock, Building2,
  AlertTriangle, CheckCircle2, ArrowRight, ShieldAlert
} from 'lucide-react';
import { User } from '../types.js';
import { setToken } from '../utils/api.js';
import { formatPhoneNumber } from '../utils/jalali.js';

interface StaffLoginProps {
  onLoginSuccess: (user: User) => void;
  onBackToSite: () => void;
}

/**
 * Dedicated staff sign-in for the /admin portal.
 *
 * This is a completely separate door from the public "ورود / عضویت" form:
 * every request is tagged with scope="staff", and the server refuses any
 * number that does not belong to an admin (مدیر کل) or operator account.
 */
export default function StaffLogin({ onLoginSuccess, onBackToSite }: StaffLoginProps) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [isLiveSms, setIsLiveSms] = useState<boolean>(false);
  const [timerSeconds, setTimerSeconds] = useState(120);

  useEffect(() => {
    if (step !== 'otp' || timerSeconds <= 0) return;
    const interval = setInterval(() => {
      setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [step, timerSeconds]);

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const cleanPhone = phoneNumber.replace(/\D/g, '');

  const requestOtp = useCallback(async (isResend: boolean) => {
    setError(null);
    setSuccessInfo(null);
    if (isResend) setIsResending(true); else setIsLoading(true);

    try {
      const response = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // scope: "staff" — the server rejects every non-staff number here.
        body: JSON.stringify({ phoneNumber: cleanPhone, scope: 'staff' }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'خطا در ارسال کد تایید مدیریتی');
      }

      setIsLiveSms(!!data.isLive);
      setDevCode(data.devCode || null);
      setTimerSeconds(data.expiresIn || 120);
      setStep('otp');
      setSuccessInfo(isResend ? 'کد تایید جدید ارسال گردید.' : (data.message || 'کد تایید ارسال شد.'));
    } catch (err: any) {
      setError(err.message || 'خطا در برقراری ارتباط با سامانه پیامک.');
    } finally {
      setIsLoading(false);
      setIsResending(false);
    }
  }, [cleanPhone]);

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (cleanPhone.length !== 11) {
      setError('شماره تلفن همراه باید ۱۱ رقم و با ۰۹ آغاز شود.');
      return;
    }
    void requestOtp(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = otpCode.replace(/\D/g, '');
    if (code.length < 5) {
      setError('لطفاً کد تایید ۵ رقمی را به صورت کامل وارد کنید.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: cleanPhone, code, scope: 'staff' }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'کد تایید نامعتبر است.');
      }
      if (data.token?.accessToken) {
        setToken(data.token.accessToken);
      }
      onLoginSuccess(data.user);
    } catch (err: any) {
      setError(err.message || 'خطا در اعتبارسنجی کد مدیریتی.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-10 rtl-dir text-right">
      <div className="w-full max-w-md">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl shadow-black/40 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-l from-slate-950 via-slate-900 to-slate-800 border-b border-slate-800 p-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h1 className="text-sm font-black text-white">درگاه اختصاصی مدیریت</h1>
                <p className="text-[11px] text-slate-400 font-medium">دسترسی مدیر کل و کارشناسان پرونده</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToSite}
              className="text-[11px] font-bold text-slate-300 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>سایت عمومی</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            {/* Notice */}
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 text-[11px] text-slate-400 leading-relaxed flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                این درگاه فقط برای شماره‌های ثبت‌شده در نقش‌های مدیریتی سامانه فعال است.
                حساب‌های متقاضیان خدمات باید از فرم عمومی ورود استفاده کنند.
              </span>
            </div>

            <div className="text-center space-y-1.5">
              <h2 className="text-base font-black text-white">
                {step === 'phone' ? 'ورود کارکنان به پنل مدیریت' : 'تایید شماره مدیریتی'}
              </h2>
              <p className="text-[11px] text-slate-400 font-medium">
                {step === 'phone' ? (
                  'رمز یکبار مصرف به شماره مدیریتی شما پیامک می‌شود'
                ) : (
                  <span>
                    کد ۵ رقمی ارسال‌شده به{' '}
                    <span dir="ltr" className="font-bold font-mono text-slate-200 inline-block" style={{ unicodeBidi: 'isolate' }}>
                      {formatPhoneNumber(phoneNumber)}
                    </span>{' '}
                    را وارد کنید
                  </span>
                )}
              </p>
            </div>

            {error && (
              <div className="bg-rose-950/60 border border-rose-800/70 text-rose-200 text-[11px] p-3 rounded-xl font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successInfo && (
              <div className="bg-emerald-950/60 border border-emerald-800/70 text-emerald-200 text-[11px] p-3 rounded-xl font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{successInfo}</span>
              </div>
            )}

            {step === 'phone' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300">شماره تلفن همراه مدیریتی:</label>
                  <div className="relative">
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                      <Phone className="w-4 h-4" />
                    </span>
                    <input
                      type="tel"
                      maxLength={11}
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                      placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                      dir="ltr"
                      autoFocus
                      className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 focus:ring-4 focus:ring-amber-400/10 outline-none py-3 pr-11 pl-4 rounded-xl text-sm font-mono tracking-widest text-white transition-all text-left placeholder:text-slate-600"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || cleanPhone.length < 11}
                  className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black py-3.5 rounded-xl transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLoading ? (
                    <span>در حال ارسال کد مدیریتی...</span>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>دریافت کد تایید مدیریتی</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="flex items-center justify-between bg-slate-950 border border-slate-800 p-3 rounded-xl text-xs">
                  <div>
                    <span className="text-slate-500 block text-[11px]">شماره گیرنده:</span>
                    <span className="font-bold font-mono text-slate-100 text-sm">{phoneNumber}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('phone');
                      setError(null);
                      setSuccessInfo(null);
                      setOtpCode('');
                    }}
                    className="text-amber-400 hover:text-amber-300 font-bold text-[11px] underline cursor-pointer"
                  >
                    ویرایش شماره
                  </button>
                </div>

                {devCode && (
                  <div className="bg-amber-950/50 border border-amber-800/60 p-3 rounded-xl text-xs text-amber-100 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-amber-200 block text-[11px]">کد پیامکی (حالت پیش‌نمایش):</span>
                      <span className="font-mono font-black text-lg tracking-widest">{devCode}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtpCode(devCode)}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      درج خودکار کد
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center text-[11px]">
                    <label className="font-bold text-slate-300 flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                      <span>کد تایید ۵ رقمی:</span>
                    </label>
                    <span className="font-mono text-slate-400">
                      زمان باقیمانده: <strong className={timerSeconds < 20 ? 'text-rose-400' : 'text-slate-200'}>{formatTimer(timerSeconds)}</strong>
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={5}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="• • • • •"
                    dir="ltr"
                    autoFocus
                    className="w-full bg-slate-950 border-2 border-slate-700 focus:border-amber-400 outline-none py-3.5 px-4 rounded-xl text-center text-2xl font-mono tracking-[0.5em] text-white transition-all placeholder:text-slate-700"
                    required
                  />
                </div>

                <div className="flex justify-between items-center text-[11px] pt-1">
                  {timerSeconds > 0 ? (
                    <span className="text-slate-500">ارسال مجدد تا {timerSeconds} ثانیه دیگر</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void requestOtp(true)}
                      disabled={isResending}
                      className="text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>ارسال مجدد کد مدیریتی</span>
                    </button>
                  )}
                  <span className="text-[10px] text-slate-500">
                    {isLiveSms ? 'پیامک واقعی' : 'حالت پیش‌نمایش'}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isLoading || otpCode.length < 5}
                  className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black py-3.5 rounded-xl transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLoading ? (
                    <span>در حال بررسی کد...</span>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>تایید و ورود به پنل مدیریت</span>
                    </>
                  )}
                </button>
              </form>
            )}

            <div className="pt-1 border-t border-slate-800 text-center">
              <p className="text-[10px] text-slate-500 flex items-center justify-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>دسترسی‌های این درگاه در سمت سرور کنترل و ثبت می‌شود.</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
