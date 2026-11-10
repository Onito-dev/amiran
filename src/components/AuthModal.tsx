import React, { useState, useEffect, useRef } from 'react';
import { Shield, Phone, User as UserIcon, LogIn, X, Mail, KeyRound, ArrowRight, RotateCcw, CheckCircle2, MessageSquare } from 'lucide-react';
import { User } from '../types.js';
import { setToken, getToken, apiFetch } from '../utils/api.js';
import { formatPhoneNumber } from '../utils/jalali.js';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
}

export default function AuthModal({ isOpen, onClose, onLoginSuccess }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLInputElement>('#auth-phone, #auth-otp')?.focus();
    return () => { dialog.close(); if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus(); };
  }, [isOpen]);
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [isRegister, setIsRegister] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [isLiveSms, setIsLiveSms] = useState<boolean>(false);

  // Timer for OTP expiration (120 seconds)
  const [timerSeconds, setTimerSeconds] = useState(120);

  useEffect(() => {
    let interval: any = null;
    if (step === 'otp' && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [step, timerSeconds]);

  // Reset modal state on close or open
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccessInfo(null);
      setOtpCode('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Format seconds to mm:ss in Persian
  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    const mStr = m.toString().padStart(2, '0');
    const sStr = s.toString().padStart(2, '0');
    return `${mStr}:${sStr}`;
  };

  // Step 1: Request OTP (Central SMS Gateway, or legacy IPPanel Pattern fallback)
  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setSuccessInfo(null);
    setIsLoading(true);

    const cleanPhone = phoneNumber.replace(/\D/g, '');
    if (!cleanPhone.startsWith('09') || cleanPhone.length !== 11) {
      setError('شماره موبایل وارد شده باید ۱۱ رقمی بوده و با ۰۹ شروع شود (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
      setIsLoading(false);
      return;
    }

    if (isRegister && (!firstName.trim() || !lastName.trim())) {
      setError('لطفاً نام و نام خانوادگی خود را برای تکمیل ثبت نام وارد فرمایید.');
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // scope: "customer" — the public door never admits staff numbers.
        body: JSON.stringify({ phoneNumber: cleanPhone, scope: 'customer' })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'خطا در ارسال کد تایید پیامکی');
      }

      setIsLiveSms(!!data.isLive);
      if (data.devCode) {
        setDevCode(data.devCode);
      } else {
        setDevCode(null);
      }

      setTimerSeconds(data.expiresIn || 120);
      setStep('otp');
      setSuccessInfo(data.message || 'کد تایید پیامکی ارسال شد.');
    } catch (err: any) {
      setError(err.message || 'خطا در برقراری ارتباط با سامانه پیامک.');
    } finally {
      setIsLoading(false);
    }
  };

  // Resend OTP Code
  const handleResendOtp = async () => {
    if (timerSeconds > 0) return;
    setIsResending(true);
    setError(null);
    setSuccessInfo(null);

    try {
      const response = await fetch('/api/v1/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: phoneNumber.replace(/\D/g, ''), scope: 'customer' })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'خطا در ارسال مجدد کد پیامکی');
      }

      setIsLiveSms(!!data.isLive);
      if (data.devCode) {
        setDevCode(data.devCode);
      }
      setTimerSeconds(data.expiresIn || 120);
      setSuccessInfo('کد تایید جدید پیامکی ارسال گردید.');
    } catch (err: any) {
      setError(err.message || 'خطا در ارسال مجدد کد.');
    } finally {
      setIsResending(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    const cleanCode = otpCode.replace(/\D/g, '');
    if (cleanCode.length < 5) {
      setError('لطفاً کد تایید ۵ رقمی را به صورت کامل وارد کنید.');
      setIsLoading(false);
      return;
    }

    try {
      const response = await apiFetch('/api/v1/auth/verify-otp', {
        auth: false,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: phoneNumber.replace(/\D/g, ''),
          code: cleanCode,
          firstName: isRegister ? firstName.trim() : undefined,
          lastName: isRegister ? lastName.trim() : undefined,
          email: isRegister && email.trim() ? email.trim() : undefined,
          isRegister,
          scope: 'customer'
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'کد تایید نامعتبر است.');
      }

      // Persist the server-issued session token for subsequent API calls
      if (data.token?.accessToken) {
        setToken(data.token.accessToken);
      }

      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      setError(err.message || 'خطا در اعتبارسنجی کد پیامکی.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <dialog ref={dialogRef} className="auth-dialog rtl-dir" aria-labelledby="auth-title" onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-100 overflow-hidden relative">
        
        {/* Top Header Pattern Bar */}
        <div className="auth-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur-xs">
              <Shield className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-xs font-black">حساب کاربری امیرانت</h3>
              <p className="text-[10px] text-purple-200">ثبت درخواست و پیگیری پرونده‌ها</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="بستن پنجره ورود"
            className="p-1.5 hover:bg-white/20 text-white/80 hover:text-white rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 sm:p-7 space-y-5">

          {/* Heading */}
          <div className="text-center space-y-1.5">
            <h2 id="auth-title" className="text-lg font-black text-slate-900">
              {step === 'phone'
                ? isRegister ? 'ثبت‌نام در پیشخوان امیرانت' : 'ورود با رمز یکبار مصرف'
                : 'تایید شماره تلفن همراه'}
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              {step === 'phone' ? (
                'رمز یکبار مصرف (OTP) از طریق پیامک به خط شما ارسال خواهد شد'
              ) : (
                <span>
                  کد ۵ رقمی ارسال شده به شماره{' '}
                  <span dir="ltr" className="font-bold font-mono text-slate-800 inline-block" style={{ unicodeBidi: 'isolate' }}>
                    {formatPhoneNumber(phoneNumber)}
                  </span>{' '}
                  را وارد کنید
                </span>
              )}
            </p>
          </div>

          {/* Alert Messages */}
          {error && (
            <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl text-right font-medium">
              {error}
            </div>
          )}

          {successInfo && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs p-3 rounded-xl text-right font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successInfo}</span>
            </div>
          )}

          {/* STEP 1: Phone & Basic Profile */}
          {step === 'phone' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              
              {/* Phone Number Input */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <label htmlFor="auth-phone" className="font-bold text-slate-700">شماره تلفن همراه:</label>
                  <span className="text-[10px] text-slate-400 font-medium">۱۱ رقم، با پیش‌شماره ۰۹</span>
                </div>
                <div className="relative">
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <Phone className="w-4 h-4" />
                  </span>
                  <input
                    id="auth-phone"
                    autoComplete="tel"
                    type="tel"
                    maxLength={11}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                    placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                    dir="ltr"
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-3 pr-11 pl-4 rounded-xl text-sm font-mono tracking-widest text-slate-900 transition-all text-left"
                    required
                    autoFocus
                  />
                </div>
              </div>

              {/* Registration Extra Fields */}
              {isRegister && (
                <div className="space-y-3 pt-1 border-t border-slate-100 animate-fade-in">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="auth-first-name" className="text-xs font-bold text-slate-700">نام:</label>
                      <input
                        type="text"
                        id="auth-first-name"
                        autoComplete="given-name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="آرمان"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-2.5 px-3 rounded-xl text-xs text-slate-800 transition-all"
                        required
                      />
                    </div>
                    
                    <div className="space-y-1">
                      <label htmlFor="auth-last-name" className="text-xs font-bold text-slate-700">نام خانوادگی:</label>
                      <input
                        type="text"
                        id="auth-last-name"
                        autoComplete="family-name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="رضایی"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-2.5 px-3 rounded-xl text-xs text-slate-800 transition-all"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="auth-email" className="text-xs font-bold text-slate-700">آدرس ایمیل (اختیاری):</label>
                    <div className="relative">
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                        <Mail className="w-3.5 h-3.5" />
                      </span>
                      <input
                        type="email"
                        id="auth-email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="user@example.com"
                        dir="ltr"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-2.5 pr-9 pl-3 rounded-xl text-xs text-slate-800 transition-all text-left font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Delivery notice — provider internals (pattern code / sender line)
                  are intentionally never exposed to end users. */}
              <div className="bg-purple-50/70 border border-purple-200/70 rounded-xl p-3 text-[11px] text-purple-900 flex items-start gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-[#9c27b0] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  کد تایید یکبارمصرف از طریق سامانهٔ پیامک رسمی امیرانت برای شماره شما ارسال می‌شود و
                  اعتبار آن ۲ دقیقه است.
                </span>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading || !phoneNumber || phoneNumber.length < 11}
                className="w-full bg-[#9c27b0] hover:bg-purple-800 disabled:opacity-50 text-white font-black py-3.5 rounded-xl shadow-lg shadow-purple-900/15 transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <span>در حال ارسال پیامک...</span>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>دریافت کد تایید یکبار مصرف</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* STEP 2: Enter OTP Code */}
          {step === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4 animate-fade-in">
              
              {/* Phone display & Edit action */}
              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block text-[11px]">شماره گیرنده:</span>
                  <span dir="ltr" className="font-bold font-mono text-slate-800 text-sm inline-block" style={{ unicodeBidi: 'isolate' }}>
                    {formatPhoneNumber(phoneNumber)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setError(null);
                    setSuccessInfo(null);
                  }}
                  className="text-purple-700 hover:text-purple-900 font-bold text-xs underline cursor-pointer"
                >
                  ویرایش شماره
                </button>
              </div>

              {/* Dev/Preview Code Quick Helper (when live API key is not yet provided or in test) */}
              {devCode && (
                <div className="bg-purple-50 border border-purple-200 p-3 rounded-xl text-xs text-purple-900 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-purple-800 block text-[11px]">کد پیامکی (حالت پیش‌نمایش):</span>
                    <span className="font-mono font-black text-lg text-[#9c27b0] tracking-widest">{devCode}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtpCode(devCode)}
                    className="bg-[#9c27b0] hover:bg-purple-800 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    درج خودکار کد
                  </button>
                </div>
              )}

              {/* OTP Input Field */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <label htmlFor="auth-otp" className="font-bold text-slate-700 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#9c27b0]" />
                    <span>کد تایید ۵ رقمی:</span>
                  </label>
                  <span className="text-[11px] font-mono text-slate-500">
                    زمان باقیمانده: <strong className={timerSeconds < 20 ? 'text-rose-600' : 'text-slate-700'}>{formatTimer(timerSeconds)}</strong>
                  </span>
                </div>
                
                <input
                  type="text"
                  maxLength={5}
                  id="auth-otp"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="• • • • •"
                  dir="ltr"
                  className="w-full bg-slate-50 border-2 border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-3.5 px-4 rounded-xl text-center text-2xl font-mono tracking-[0.5em] text-slate-900 transition-all"
                  required
                  autoFocus
                />
              </div>

              {/* Resend button */}
              <div className="flex justify-between items-center text-xs pt-1">
                {timerSeconds > 0 ? (
                  <span className="text-slate-400 text-[11px]">
                    ارسال مجدد تا {timerSeconds} ثانیه دیگر
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isResending}
                    className="text-[#9c27b0] hover:text-purple-800 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ارسال مجدد کد پیامکی</span>
                  </button>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading || otpCode.length < 5}
                className="w-full bg-[#9c27b0] hover:bg-purple-800 disabled:opacity-50 text-white font-black py-3.5 rounded-xl shadow-lg shadow-purple-900/15 transition-all text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <span>در حال بررسی کد...</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isRegister ? 'تکمیل ثبت‌نام و ورود' : 'تایید و ورود به سامانه'}</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Switch Register / Login Mode (Only on step 1) */}
          {step === 'phone' && (
            <div className="text-center pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setError(null);
                  setSuccessInfo(null);
                }}
                className="text-xs text-[#9c27b0] hover:text-purple-800 hover:underline font-bold cursor-pointer"
              >
                {isRegister ? 'قبلاً ثبت‌نام کرده‌اید؟ ورود به کاربری' : 'هنوز حساب کاربری ندارید؟ ثبت‌نام جدید'}
              </button>
            </div>
          )}        </div>
      </div>
    </dialog>
  );
}
