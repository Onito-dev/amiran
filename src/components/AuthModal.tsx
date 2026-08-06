import React, { useState } from 'react';
import { Shield, Key, Phone, User as UserIcon, LogIn, Sparkles, X, Mail } from 'lucide-react';
import { User } from '../types.js';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
}

export default function AuthModal({ isOpen, onClose, onLoginSuccess }: AuthModalProps) {
  const [isRegister, setIsRegister] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    if (!phoneNumber.startsWith('09') || phoneNumber.length !== 11) {
      setError('شماره موبایل وارد شده باید ۱۱ رقمی بوده و با ۰۹ شروع شود.');
      setIsLoading(false);
      return;
    }

    try {
      const endpoint = isRegister ? '/api/v1/auth/register' : '/api/v1/auth/login';
      const body = isRegister 
        ? { phoneNumber, firstName, lastName, email }
        : { phoneNumber };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'خطایی در ورود/ثبت‌نام رخ داد.');
      }

      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      setError(err.message || 'اتصال برقرار نشد.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in rtl-dir">
      <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl border border-slate-100 overflow-hidden relative">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute left-4 top-4 p-1.5 hover:bg-slate-50 text-gray-400 hover:text-gray-600 rounded-xl transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Content */}
        <div className="p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 bg-purple-50 text-[#9c27b0] rounded-2xl flex items-center justify-center mx-auto border border-purple-100 shadow-sm">
              <Shield className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-gray-900">
              {isRegister ? 'ایجاد حساب کاربری امیران' : 'ورود به سامانه امیران'}
            </h2>
            <p className="text-xs text-gray-400">
              {isRegister ? 'لطفاً مشخصات هویتی خود را وارد نمایید' : 'شماره تلفن همراه خود را جهت دریافت رمز پویا وارد کنید'}
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-100 text-red-600 text-xs p-3.5 rounded-xl text-right">
              {error}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            
            {/* Phone Number */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-600">شماره تلفن همراه:</label>
              <div className="relative">
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                  <Phone className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  maxLength={11}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="مثال: ۰۹۱۲۳۴۵۶۷۸۹"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-3 pr-11 pl-4 rounded-xl text-sm transition-all"
                />
              </div>
            </div>

            {/* Registration Fields */}
            {isRegister && (
              <div className="space-y-4 animate-fade-in">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600">نام:</label>
                    <div className="relative">
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                        <UserIcon className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="آرمان"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-3 pr-11 pl-4 rounded-xl text-sm transition-all"
                        required
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600">نام خانوادگی:</label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="رضایی"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-3 px-4 rounded-xl text-sm transition-all"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">آدرس ایمیل (اختیاری):</label>
                  <div className="relative">
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                      <Mail className="w-4 h-4" />
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="info@amiran.ir"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none py-3 pr-11 pl-4 rounded-xl text-sm transition-all"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#9c27b0] hover:bg-purple-800 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-purple-900/15 transition-colors text-sm flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <span>درحال بررسی...</span>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>{isRegister ? 'ثبت‌نام و عضویت' : 'ورود با رمز پیامکی'}</span>
                </>
              )}
            </button>
          </form>

          {/* Switch Register/Login */}
          <div className="text-center">
            <button
              onClick={() => {
                setIsRegister(!isRegister);
                setError(null);
              }}
              className="text-xs text-[#9c27b0] hover:underline font-bold"
            >
              {isRegister ? 'قبلاً ثبت‌نام کرده‌اید؟ ورود به کاربری' : 'هنوز حساب کاربری ندارید؟ ثبت‌نام رایگان'}
            </button>
          </div>

          {/* Simulated Credentials info for demo */}
          <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100/80 space-y-2">
            <p className="text-[10px] font-bold text-gray-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-500" />
              <span>پیشنهاد برای آزمایش کل پلتفرم:</span>
            </p>
            <p className="text-[10px] text-gray-400 leading-normal">
              هر سه نقش پیش‌فرض برای تست فرآیند در منوی ناوبری بالا از طریق «سوئیچر نقش» قابل آزمایش هستند. برای ثبت درخواست جدید به عنوان مشتری از شماره <strong className="font-mono text-gray-700">09121111111</strong> استفاده کنید.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
