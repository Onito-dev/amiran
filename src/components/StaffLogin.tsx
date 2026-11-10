import React, { useState, useEffect, useCallback } from 'react';
import {
  Phone, LogIn, Lock, ArrowRight, ShieldAlert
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

  return <div className="staff-login-page">
    <div className="staff-login-card app-panel">
      <div className="staff-login-heading"><span className="panel-icon"><ShieldAlert size={24} aria-hidden="true" /></span><span className="section-kicker">فضای کاری کارکنان</span><h1>{step === 'phone' ? 'ورود به پنل مدیریت' : 'تأیید شماره همراه'}</h1><p>{step === 'phone' ? 'با شمارهٔ ثبت‌شدهٔ خود وارد شوید.' : 'کد پنج‌رقمی ارسال‌شده به شمارهٔ خود را وارد کنید.'}</p></div>
      {error && <div role="alert" className="tracking-error">{error}</div>}
      {successInfo && <p role="status" className="staff-login-success">{successInfo}</p>}
      {step === 'phone' ? <form onSubmit={handleRequestOtp}>
        <label htmlFor="staff-phone">شماره همراه کارکنان</label><div className="staff-login-input"><Phone size={18} aria-hidden="true" /><input id="staff-phone" type="tel" dir="ltr" autoComplete="tel" maxLength={11} value={phoneNumber} onChange={event => setPhoneNumber(event.target.value.replace(/\D/g, ''))} placeholder="09123456789" required autoFocus /></div>
        <p className="field-hint">ورود فقط برای مدیر و کارشناسان مجاز فعال است.</p>
        <button type="submit" className="primary-button" disabled={isLoading || cleanPhone.length < 11}>{isLoading ? 'در حال ارسال کد…' : 'دریافت کد ورود'}<LogIn size={17} aria-hidden="true" /></button>
      </form> : <form onSubmit={handleVerifyOtp}>
        <div className="staff-phone-preview"><span dir="ltr">{formatPhoneNumber(phoneNumber)}</span><button type="button" className="text-button" onClick={() => { setStep('phone'); setError(null); setSuccessInfo(null); setOtpCode(''); }}>ویرایش شماره</button></div>
        {devCode && <div className="staff-preview-code"><span>کد پیش‌نمایش: <b dir="ltr">{devCode}</b></span><button type="button" onClick={() => setOtpCode(devCode)}>درج کد</button></div>}
        <label htmlFor="staff-otp">کد تأیید پنج‌رقمی</label><input id="staff-otp" className="staff-otp-input" type="text" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={5} value={otpCode} onChange={event => setOtpCode(event.target.value.replace(/\D/g, ''))} placeholder="• • • • •" required autoFocus />
        <p className="field-hint">زمان باقی‌مانده: <span dir="ltr">{formatTimer(timerSeconds)}</span></p>
        <button type="submit" className="primary-button" disabled={isLoading || otpCode.length !== 5}>{isLoading ? 'در حال بررسی…' : 'ورود به فضای کاری'}<LogIn size={17} aria-hidden="true" /></button>
        <button type="button" className="text-button staff-resend" disabled={timerSeconds > 0 || isLoading || isResending} onClick={() => void requestOtp(true)}>{isResending ? 'در حال ارسال…' : timerSeconds > 0 ? 'ارسال مجدد پس از پایان زمان' : 'ارسال مجدد کد'}</button>
      </form>}
      <div className="staff-login-note"><Lock size={17} aria-hidden="true" /><p>متقاضی خدمات هستید؟ از پیشخوان عمومی وارد حساب خود شوید.</p></div><button className="text-button staff-back" onClick={onBackToSite}>بازگشت به پیشخوان عمومی <ArrowRight size={16} aria-hidden="true" /></button>
    </div>
  </div>;
}
