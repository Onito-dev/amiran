import Link from 'next/link';
import { getRequestStatusLabel } from '../utils/requestStatus';
import { normalizeDigits } from '../lib/form-validation';
import { validateIdentity } from '../lib/identity-validation';
import { documentTitle, readableFileName, visibleRequestFields } from '../lib/document-display';
import React, { useState, useEffect, useRef } from 'react';
import { ServiceRequest, Service, Message, UploadedFile, User } from '../types.js';
import { apiFetch } from '../utils/api.js';
import ChatBox from './ChatBox.js';
import RequestDocuments from './RequestDocuments';
import { getDue, dueLeft, formatDue } from '../utils/due';
import ReferralCard from './ReferralCard';
import PaymentGateway, { PaymentGatewayReceipt } from './PaymentGateway.js';
import { 
  Clock, Eye, MessageSquare, CheckCircle2, FileText, AlertTriangle, ArrowRight, 
  ClipboardList, Sparkles, UserCheck, CreditCard, LayoutDashboard, FolderOpen, 
  Bot, ShieldCheck, User as UserIcon, Send, CheckCircle, Trash, Download, Plus, 
  Sparkle, AlertCircle, RefreshCw, Wallet, ArrowUpRight, ArrowDownLeft, Shield, 
  HelpCircle, Receipt, Check, Search, X, Ban, Star, Award, ThumbsUp
} from 'lucide-react';
import { formatPrice, formatNumber, formatPhoneNumber } from '../utils/jalali.js';

interface DashboardUserProps {
  currentUser: User;
  requests: ServiceRequest[];
  services: Service[];
  onSendMessage: (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => void;
  onRefreshRequests: () => void;
  onUserUpdate?: (user: User) => void;
}

export default function DashboardUser({ 
  currentUser, 
  requests, 
  services, 
  onSendMessage, 
  onRefreshRequests,
  onUserUpdate 
}: DashboardUserProps) {
  // Navigation State
  const [activeMenu, setActiveMenu] = useState<'overview' | 'cases' | 'wallet' | 'vault' | 'profile'>('overview');
  const [selectedReq, setSelectedReq] = useState<ServiceRequest | null>(null);

  // Cases Filter & Search State
  const [caseSearchTerm, setCaseSearchTerm] = useState('');
  const [caseStatusFilter, setCaseStatusFilter] = useState<'all' | 'under_review' | 'waiting_for_documents' | 'completed' | 'cancelled'>('all');

  // Request Cancellation Modal & State
  const [cancelModalReq, setCancelModalReq] = useState<ServiceRequest | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState<string | null>(null);

  // Wallet State
  const [walletBalance, setWalletBalance] = useState<number>(currentUser.walletBalance || 0);
  const [topupAmount, setTopupAmount] = useState<string>('200000');
  const [isTopupLoading, setIsTopupLoading] = useState(false);
  const [topupSuccessMessage, setTopupSuccessMessage] = useState<string | null>(null);
  const [activeZarinpalTopup, setActiveZarinpalTopup] = useState<{ amount: number } | null>(null);
  const [payingRequestZarinpal, setPayingRequestZarinpal] = useState<ServiceRequest | null>(null);

  // Document Vault State
  const [vaultFiles, setVaultFiles] = useState<Array<{ id: string, name: string, url: string, requestId: string, size: string, uploadedAt: string, status: string, serviceTitle: string }>>([]);
  const [vaultFeedback, setVaultFeedback] = useState('');

  // Profile editable details — a newly registered account has NO identity data
  // pre-filled. The panel stays empty until the user fills it from this tab.
  const [profileData, setProfileData] = useState({
    firstName: currentUser.firstName,
    lastName: currentUser.lastName,
    nationalId: currentUser.nationalId || '',
    mobile: currentUser.phoneNumber || '',
    postalCode: currentUser.postalCode || '',
    gender: currentUser.gender || '',
    birthDate: currentUser.birthDate || '',
    occupation: currentUser.occupation || '',
    address: currentUser.address || ''
  });

  // Identity data counts as complete only when the user has actually filled it
  const isIdentityComplete = Boolean(
    currentUser.firstName.trim() && currentUser.lastName.trim() && /^\d{10}$/.test(normalizeDigits(currentUser.nationalId || ''))
  );

  // Phone verification (OTP login) and the wallet are always ready for a fresh
  // account; filling the identity details is the only remaining step.
  const identityProgress = isIdentityComplete ? 100 : 67;
  const [isProfileSaved, setIsProfileSaved] = useState(false);
  const [isProfileSaving, setIsProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const profileErrorRef = useRef<HTMLDivElement>(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState<Partial<Record<keyof typeof profileData, string>>>({});
  useEffect(() => {
    if (profileError) profileErrorRef.current?.focus();
  }, [profileError]);

  const validateProfile = () => {
    const errors: typeof profileFieldErrors = validateIdentity(profileData);
    if (!/^09\d{9}$/.test(normalizeDigits(profileData.mobile.trim()))) errors.mobile = 'شماره همراه باید ۱۱ رقم باشد و با ۰۹ شروع شود.';
    return errors;
  };
  const profileFieldProps = (field: keyof typeof profileData) => ({
    'aria-invalid': Boolean(profileFieldErrors[field]),
    'aria-describedby': profileFieldErrors[field] ? `profile-${field}-error` : undefined,
  });
  const profileFieldError = (field: keyof typeof profileData) => profileFieldErrors[field]
    ? <p id={`profile-${field}-error`} className="text-xs text-rose-700">{profileFieldErrors[field]}</p>
    : null;

  // Rating and Review State
  const [ratingStars, setRatingStars] = useState<number>(5);
  const [hoverStars, setHoverStars] = useState<number>(0);
  const [speedRating, setSpeedRating] = useState<number>(5);
  const [accuracyRating, setAccuracyRating] = useState<number>(5);
  const [reviewText, setReviewText] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewSuccessMessage, setReviewSuccessMessage] = useState<string | null>(null);
  const [isEditingReview, setIsEditingReview] = useState(false);

  // Sync review state when selectedReq changes
  useEffect(() => {
    if (selectedReq?.review) {
      setRatingStars(selectedReq.review.rating || 5);
      setReviewText(selectedReq.review.reviewText || '');
      setSpeedRating(selectedReq.review.speedRating || 5);
      setAccuracyRating(selectedReq.review.accuracyRating || 5);
      setIsEditingReview(false);
    } else {
      setRatingStars(5);
      setReviewText('');
      setSpeedRating(5);
      setAccuracyRating(5);
      setIsEditingReview(true);
    }
    setReviewSuccessMessage(null);
  }, [selectedReq?.id, selectedReq?.review]);

  // Handle Review Submission
  const handleSubmitReview = async () => {
    if (!selectedReq) return;
    setIsSubmittingReview(true);
    try {
      const res = await apiFetch(`/api/v1/requests/${selectedReq.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: ratingStars,
          reviewText,
          speedRating,
          accuracyRating,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setReviewSuccessMessage("نظر و امتیاز شما با موفقیت ثبت شد. از همراهی شما با سامانه امیرانت سپاسگزاریم.");
        setIsEditingReview(false);
        onRefreshRequests();
        if (data.request) {
          setSelectedReq(data.request);
        }
      } else {
        alert(data.error || "خطا در ثبت نظر");
      }
    } catch (e) {
      console.error("Failed to submit review:", e);
      alert("خطا در برقراری ارتباط با سرور");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Keep walletBalance in sync with currentUser prop
  useEffect(() => {
    if (currentUser.walletBalance !== undefined) {
      setWalletBalance(currentUser.walletBalance);
    }
  }, [currentUser.walletBalance]);

  // Load persisted identity details whenever the profile arrives or updates
  useEffect(() => {
    setProfileData({
      firstName: currentUser.firstName || '',
      lastName: currentUser.lastName || '',
      nationalId: currentUser.nationalId || '',
      mobile: currentUser.phoneNumber || '',
      postalCode: currentUser.postalCode || '',
      gender: currentUser.gender || '',
      birthDate: currentUser.birthDate || '',
      occupation: currentUser.occupation || '',
      address: currentUser.address || ''
    });
  }, [
    currentUser.id,
    currentUser.firstName,
    currentUser.lastName,
    currentUser.phoneNumber,
    currentUser.nationalId,
    currentUser.postalCode,
    currentUser.gender,
    currentUser.birthDate,
    currentUser.occupation,
    currentUser.address
  ]);

  // Handle Request Cancellation with Refund
  const handleConfirmCancel = async () => {
    if (!cancelModalReq) return;
    setIsCancelling(true);
    try {
      const res = await apiFetch(`/api/v1/requests/${cancelModalReq.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'انصراف کاربر از پیگیری پرونده و استرداد وجه' })
      });
      const data = await res.json();
      if (res.ok) {
        setCancelFeedback(`پرونده «${cancelModalReq.trackingCode}» لغو گردید و مبلغ ${formatPrice(data.refundAmount || 0)} بلافاصله به کیف پول شما استرداد شد.`);
        setCancelModalReq(null);
        onRefreshRequests();
        if (data.newWalletBalance !== undefined) {
          setWalletBalance(data.newWalletBalance);
          if (onUserUpdate) {
            onUserUpdate({ ...currentUser, walletBalance: data.newWalletBalance });
          }
        }
        setTimeout(() => setCancelFeedback(null), 6000);
      } else {
        alert(data.error || "خطا در لغو پرونده");
      }
    } catch (err) {
      alert("خطا در برقراری ارتباط با سرور");
    } finally {
      setIsCancelling(false);
    }
  };

  // Handle Profile Update Persistence
  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProfileSaved(false);
    const errors = validateProfile();
    setProfileFieldErrors(errors);
    if (Object.keys(errors).length) {
      setProfileError('لطفاً خطاهای مشخص‌شده را اصلاح کنید.');
      requestAnimationFrame(() => profileErrorRef.current?.focus());
      return;
    }
    setIsProfileSaving(true);
    setProfileError('');
    try {
      const res = await apiFetch(`/api/v1/users/${currentUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: profileData.firstName.trim(),
          lastName: profileData.lastName.trim(),
          phoneNumber: normalizeDigits(profileData.mobile.trim()),
          nationalId: normalizeDigits(profileData.nationalId.trim()),
          postalCode: normalizeDigits(profileData.postalCode.trim()),
          gender: profileData.gender,
          birthDate: normalizeDigits(profileData.birthDate.trim()),
          occupation: profileData.occupation.trim(),
          address: profileData.address.trim(),
        })
      });
      const data = await res.json();
      if (res.ok) {
        setIsProfileSaved(true);
        if (onUserUpdate && data.user) {
          // Prefer the server-persisted values (falling back to local state)
          onUserUpdate({
            ...currentUser,
            ...data.user,
            nationalId: data.user.nationalId ?? profileData.nationalId,
            address: data.user.address ?? profileData.address,
            postalCode: data.user.postalCode ?? profileData.postalCode
          });
        }
        setTimeout(() => setIsProfileSaved(false), 3500);
      } else {
        setProfileError(data.error || "خطا در ذخیره مشخصات");
        if (data.fieldErrors) setProfileFieldErrors(data.fieldErrors);
      }
    } catch (err) {
      setProfileError("خطا در برقراری ارتباط با سرور؛ دوباره تلاش کنید.");
    } finally {
      setIsProfileSaving(false);
    }
  };

  // Filter requests belonging to current user
  const userRequests = requests.filter((r) => r.customerId === currentUser.id);

  // Auto-sync selectedReq when requests prop updates
  useEffect(() => {
    if (selectedReq) {
      const updated = requests.find((r) => r.id === selectedReq.id);
      if (updated) {
        setSelectedReq(updated);
      }
    }
  }, [requests, selectedReq?.id]);

  // App owns polling for the dashboard so receiving messages never resets its timer.

  // Auto-generate Vault Files on load from user requests
  useEffect(() => {
    const list: typeof vaultFiles = [];
    userRequests.forEach(req => {
      const sTitle = services.find(s => s.id === req.serviceId)?.title || "خدمت عمومی";
      req.documents.forEach(doc => {
        list.push({
          id: doc.id,
          name: doc.docName ? `${doc.docName} — ${readableFileName(doc.name)}` : readableFileName(doc.name),
          url: doc.url,
          requestId: req.id,
          size: doc.size,
          uploadedAt: req.created_at,
          status: doc.status,
          serviceTitle: sTitle
        });
      });
    });
    // No fake/placeholder documents: a new account's vault starts empty and
    // only fills up with documents the user actually uploads.
    setVaultFiles(list);
  }, [requests]);

  const getServiceTitle = (id: string) => {
    return services.find((s) => s.id === id)?.title || "خدمت عمومی";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <span className="status-pill status-success text-xs">تکمیل شده</span>;
      case 'in_progress':
        return <span className="status-pill status-progress text-xs">در حال انجام</span>;
      case 'under_review':
        return <span className="status-pill status-progress text-xs">بررسی مدارک</span>;
      case 'waiting_for_documents':
        return <span className="status-pill status-waiting text-xs">نیاز به اصلاح مدارک</span>;
      case 'pending':
        return <span className="status-pill status-pending text-xs">منتظر پرداخت</span>;
      case 'rejected':
        return <span className="status-pill status-waiting text-xs">رد شده (مبلغ عودت داده شد)</span>;
      case 'cancelled':
        return <span className="status-pill status-waiting text-xs">لغو شده (مبلغ عودت داده شد)</span>;
      default:
        return <span className="status-pill status-waiting text-xs">{getRequestStatusLabel(status)}</span>;
    }
  };

  const activeRequests = userRequests.filter(r => r.status !== 'completed' && r.status !== 'rejected' && r.status !== 'cancelled');
  const completedRequests = userRequests.filter(r => r.status === 'completed');

  // Compute transaction records from requests and refunds
  const transactionHistory = [
    ...userRequests
      .filter(r => r.invoice && r.invoice.status === 'paid')
      .map(r => ({
        id: `tx-pay-${r.id}`,
        title: `پرداخت هزینه پرونده: ${getServiceTitle(r.serviceId)}`,
        trackingCode: r.trackingCode,
        amount: -r.invoice!.amount,
        date: r.invoice!.paid_at || r.created_at,
        type: 'debit' as const,
        status: 'موفق'
      })),
    ...userRequests
      .filter(r => (r.status === 'cancelled' || r.status === 'rejected') && r.invoice && r.invoice.refunded)
      .map(r => ({
        id: `tx-ref-${r.id}`,
        title: `بازگشت وجه به علت لغو پرونده: ${getServiceTitle(r.serviceId)}`,
        trackingCode: r.trackingCode,
        amount: r.invoice!.amount,
        date: r.invoice!.refunded_at || r.updated_at,
        type: 'refund' as const,
        status: 'واریز شد'
      }))
  ].sort((a, b) => b.id.localeCompare(a.id));

  // Handle Wallet Top-up via ZarinPal Gateway
  const handleTopup = (amountToAdd: number) => {
    if (!amountToAdd || amountToAdd <= 0) return;
    setActiveZarinpalTopup({ amount: amountToAdd });
  };

  const handleVaultDownload = async (file: typeof vaultFiles[number]) => {
    setVaultFeedback('');
    try {
      const response = await apiFetch(file.url);
      if (!response.ok) throw new Error('دریافت فایل انجام نشد. دوباره تلاش کنید.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = file.name; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setVaultFeedback('دریافت فایل انجام نشد. دوباره تلاش کنید.');
    }
  };

  return (
    <div className="app-page dashboard-page rtl-dir text-right animate-fade-in">
      
      {/* Header Profile Title section */}
      <div className="dashboard-profile app-panel flex flex-col md:flex-row justify-between items-start md:items-center gap-5 min-w-0">
        <div className="flex items-center gap-3.5 sm:gap-5 min-w-0">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-purple-50 text-[#9c27b0] rounded-2xl flex items-center justify-center font-black text-xl sm:text-2xl border border-purple-200 shadow-xs shrink-0">
            {currentUser.firstName[0]}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 truncate">{currentUser.firstName} {currentUser.lastName}</h1>
              {isIdentityComplete ? (
                <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold border border-emerald-200 flex items-center gap-1 shadow-2xs shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>اطلاعات هویتی تکمیل شده</span>
                </span>
              ) : (
                <span className="bg-amber-50 text-amber-700 px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-bold border border-amber-200 flex items-center gap-1 shadow-2xs shrink-0">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>تکمیل اطلاعات هویتی باقی مانده است</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 font-medium flex flex-wrap items-center gap-1">
              <span>سامانه خدمات اداری و ثبتی امیرانت</span>
              <span>•</span>
              <span>شماره همراه:</span>
              <span dir="ltr" className="font-mono text-slate-700 font-bold inline-block" style={{ unicodeBidi: 'isolate' }}>
                {formatPhoneNumber(currentUser.phoneNumber)}
              </span>
            </p>
          </div>
        </div>
        
        {/* Quick Actions in Header */}
        <div className="flex items-center gap-2 sm:gap-3 self-stretch md:self-auto w-full md:w-auto">
          {/* Quick Wallet chip in header */}
          <button
            onClick={() => setActiveMenu('wallet')}
            className="flex-1 md:flex-initial px-3 sm:px-4 py-2 sm:py-2.5 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer shadow-2xs"
          >
            <Wallet className="w-4 h-4 text-purple-700 shrink-0" />
            <span>موجودی: {formatPrice(walletBalance)}</span>
          </button>

          <button
            onClick={onRefreshRequests}
            className="px-3 sm:px-4 py-2 sm:py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-700 transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer justify-center shrink-0"
            title="بروزرسانی داده‌ها"
          >
            <RefreshCw className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="hidden sm:inline">بروزرسانی</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Sidebar Menu + Tab Contents */}
      <div className="dashboard-layout">
        
        {/* Sidebar Navigation */}
        <div className="dashboard-tabs" role="group" aria-label="بخش‌های کارتابل">
          <span className="text-xs font-black text-slate-400 px-3 uppercase tracking-wider block mb-3">منوی دسترسی کاربری</span>
          {[
            { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
            { id: 'cases', label: 'پرونده‌های من', icon: FolderOpen, count: userRequests.length },
            { id: 'wallet', label: 'کیف پول', icon: Wallet, highlight: true },
            { id: 'vault', label: 'مدارک من', icon: FileText },
            { id: 'profile', label: 'حساب کاربری', icon: UserIcon }
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeMenu === item.id;
            return (
              <button
                key={item.id}
                aria-pressed={isCurrent}
                onClick={() => {
                  setActiveMenu(item.id as any);
                  setSelectedReq(null);
                }}
                className={`w-full px-4 py-3.5 text-xs sm:text-sm font-black rounded-2xl transition-all flex items-center justify-between cursor-pointer
                  ${isCurrent 
                    ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/15' 
                    : item.highlight 
                    ? 'text-slate-700 hover:bg-purple-50'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }
                `}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-5 h-5 shrink-0 ${isCurrent ? 'text-white' : item.highlight ? 'text-purple-700' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </div>
                
                {/* Count / Badge */}
                {item.count !== undefined && item.count > 0 ? (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-black 
                    ${isCurrent ? 'bg-purple-800 text-white' : 'bg-slate-100 text-slate-700'}
                  `}>                        {formatNumber(item.count)}
                  </span>
                ) : item.highlight ? (
                  <span className={`text-[11px] font-black px-2 py-0.5 rounded-md ${isCurrent ? 'bg-purple-800 text-white' : 'bg-purple-100 text-purple-900'}`}>
                    {formatPrice(walletBalance)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Tab content area */}
        <div className="dashboard-content">
          
          {/* Sub-state: Viewing single request drilldown */}
          {selectedReq ? (
            <div className="space-y-6">
              <button
                onClick={() => setSelectedReq(null)}
                className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#9c27b0] hover:text-purple-800 font-black transition-colors cursor-pointer bg-purple-50 hover:bg-purple-100 px-4 py-2 rounded-xl border border-purple-200"
              >
                <ArrowRight className="w-4 h-4" />
                <span>بازگشت به کارتابل پرونده‌ها</span>
              </button>

              {/* Request Detail Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Left Column: Timeline, Docs */}
                <div className="lg:col-span-7 space-y-6">
                  
                  {/* Header Box */}
                  <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-xs text-slate-500 font-mono font-bold block">کد رهگیری پرونده: {selectedReq.trackingCode}</span>
                        <h2 className="text-base sm:text-lg font-black text-slate-900 mt-1">{getServiceTitle(selectedReq.serviceId)}</h2>
                      </div>
                      {getStatusBadge(selectedReq.status)}
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600 border-t border-slate-100 pt-4 font-semibold">
                      <div>تاریخ ثبت پرونده: <strong className="text-slate-800">{selectedReq.created_at}</strong></div>
                      <div>آخرین بروزرسانی: <strong className="text-slate-800">{selectedReq.updated_at}</strong></div>
                    </div>
                    <DueLine request={selectedReq} />
                  </div>

                  {/* Form fields */}
                  <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <ClipboardList className="w-5 h-5 text-[#9c27b0]" />
                      <span>مشخصات ثبت شده در فرم درخواست</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm bg-slate-50/70 p-4 rounded-2xl border border-slate-200/60 font-semibold">
                      {visibleRequestFields(selectedReq.formData, services.find(service => service.id === selectedReq.serviceId)).map(({ key, label, value }) => (
                        <div key={key} className="min-w-0 flex flex-wrap justify-between gap-2 p-2 border-b border-slate-200/60 last:border-b-0">
                          <span className="text-slate-500">{label}:</span>
                          <span className="min-w-0 break-words font-bold text-slate-900" dir="auto">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Documents with feedback */}
                  <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <h3 className="text-sm font-black text-slate-900">وضعیت و اصالت مدارک بارگذاری شده</h3>
                    {selectedReq.documents.length === 0 && <p className="text-sm text-slate-600">هنوز مدرکی برای این پرونده ثبت نشده است.</p>}
                    <div className="space-y-3">
                      {selectedReq.documents.map((doc, index) => (
                        <div key={doc.id} className="min-w-0 flex flex-col gap-3 p-4 bg-slate-50/70 border border-slate-200/80 rounded-2xl text-xs sm:text-sm">
                          <div className="min-w-0 flex-1 flex items-center gap-3">
                            <FileText className="w-5 h-5 text-slate-400 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="font-black text-slate-900 break-words" dir="auto">{documentTitle(doc, index, services.find(service => service.id === selectedReq.serviceId))}</p>
                              <p className="truncate text-xs text-slate-500" dir="auto" title={readableFileName(doc.name)}>{readableFileName(doc.name)}</p>
                              <p className="text-xs text-slate-500 font-mono mt-0.5">{doc.size}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            {doc.status === 'approved' ? (
                              <span className="inline-flex whitespace-nowrap text-xs font-black bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md border border-emerald-200">تایید شده</span>
                            ) : doc.status === 'rejected' ? (
                              <div className="text-right space-y-0.5">
                                <span className="inline-flex whitespace-nowrap text-xs font-black bg-rose-50 text-rose-700 px-2.5 py-1 rounded-md border border-rose-200">نیاز به اصلاح</span>
                                {doc.feedback && <p className="text-xs text-rose-600 font-bold">{doc.feedback}</p>}
                              </div>
                            ) : (
                              <span className="inline-flex whitespace-nowrap text-xs font-black bg-amber-50 text-amber-700 px-2.5 py-1 rounded-md border border-amber-200">در حال ارزیابی</span>
                            )}
                          </div>
                          {doc.status === 'rejected' && doc.uploadedBy === selectedReq.customerId && !doc.id.startsWith('doc-res-') && doc.url !== selectedReq.finalDocument?.url && <RequestDocuments request={selectedReq} replaceDocument={doc} title={documentTitle(doc, index, services.find(service => service.id === selectedReq.serviceId))} onSaved={updates => {
                            setSelectedReq(current => current?.id === selectedReq.id ? { ...current, ...updates } : current);
                            onRefreshRequests();
                          }} />}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs">
                    <RequestDocuments key={selectedReq.id} request={selectedReq} onSaved={updates => {
                      setSelectedReq(current => current?.id === selectedReq.id ? { ...current, ...updates } : current);
                      onRefreshRequests();
                    }} />
                  </div>

                  {/* Timeline */}
                  <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <h3 className="text-sm font-black text-slate-900">مراحل زمان‌بندی و پیگیری پرونده</h3>
                    <div className="space-y-6 relative border-r-2 border-slate-200 pr-5 mr-3">
                      {selectedReq.timeline.map((event) => (
                        <div key={event.id} className="relative group">
                          <div className="absolute -right-[27px] top-1 w-3.5 h-3.5 rounded-full bg-purple-600 border-2 border-white ring-4 ring-purple-100"></div>
                          <div>
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs sm:text-sm font-black text-slate-900">{event.title}</h4>
                              <span className="text-xs text-slate-400 font-mono">{event.timestamp}</span>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-600 mt-1 font-medium leading-relaxed">{event.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* OFFICIAL FINAL DOCUMENT ISSUED BY OPERATOR */}
                  {(selectedReq.status === 'completed' || selectedReq.finalDocument) && (
                    <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white p-6 sm:p-7 rounded-3xl shadow-lg relative overflow-hidden space-y-4">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0">
                            <Award className="w-7 h-7 text-amber-300" />
                          </div>
                          <div>
                            <div className="inline-flex items-center gap-1.5 bg-white/20 px-2.5 py-0.5 rounded-full text-[10px] font-bold mb-1 border border-white/20">
                              <CheckCircle2 className="w-3 h-3 text-emerald-200" />
                              <span>تاییدیه نهایی اداری و ممهور به مهر پیشخوان</span>
                            </div>
                            <h3 className="text-base sm:text-lg font-black">
                              {selectedReq.finalDocument?.documentType || "سند و گواهی رسمی صادر شده"}
                            </h3>
                          </div>
                        </div>

                        <div className="text-left sm:text-right bg-black/15 px-3 py-1.5 rounded-xl border border-white/10">
                          <span className="text-[10px] text-emerald-200 block">شماره ثبت رسمی:</span>
                          <span className="font-mono text-xs font-black tracking-wider text-amber-200">
                            {selectedReq.finalDocument?.certNumber || `AMT-${selectedReq.trackingCode.replace(/\D/g, '') || '924102'}`}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div className="text-xs space-y-0.5">
                          <p className="font-bold">
                            نام فایل: <span className="font-mono text-emerald-100" dir="ltr">{selectedReq.finalDocument?.name || `نتیجه_نهایی_${selectedReq.trackingCode}.pdf`}</span>
                          </p>
                          <p className="text-[11px] text-emerald-200">
                            حجم سند: {selectedReq.finalDocument?.size || '1.8 MB'} • تاریخ صدور: {selectedReq.finalDocument?.issuedAt || selectedReq.updated_at}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => alert(`دانلود سند رسمی «${selectedReq.finalDocument?.name || 'گواهی_نهایی.pdf'}» با تاییدیه دیجیتال پیشخوان امیرانت با موفقیت آغاز شد.`)}
                          className="w-full sm:w-auto px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>دانلود مستقیم سند نهایی</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* CUSTOMER RATING & REVIEW SYSTEM (When Completed) */}
                  {selectedReq.status === 'completed' && (
                    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
                      <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200/80">
                            <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
                          </div>
                          <div>
                            <h3 className="text-sm sm:text-base font-black text-slate-900">
                              ثبت امتیاز و نظر سنجی کیفیت خدمت
                            </h3>
                            <p className="text-[11px] text-slate-500">
                              بازخورد شما موجب ارتقای سطح کیفی و دقت کارشناسان پیشخوان خواهد بود.
                            </p>
                          </div>
                        </div>

                        {selectedReq.review && !isEditingReview && (
                          <button
                            type="button"
                            onClick={() => setIsEditingReview(true)}
                            className="text-xs text-[#9c27b0] hover:underline font-black cursor-pointer"
                          >
                            ویرایش نظر
                          </button>
                        )}
                      </div>

                      {/* Success Feedback Alert */}
                      {reviewSuccessMessage && (
                        <div className="p-4 bg-emerald-50 text-emerald-800 text-xs font-bold rounded-2xl border border-emerald-200 flex items-center gap-2 animate-fade-in">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>{reviewSuccessMessage}</span>
                        </div>
                      )}

                      {/* Display already submitted review in read-only state */}
                      {selectedReq.review && !isEditingReview ? (
                        <div className="bg-gradient-to-r from-amber-50/70 via-orange-50/50 to-amber-50/70 p-5 rounded-2xl border border-amber-200/80 space-y-3">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1 text-amber-400">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`w-5 h-5 ${star <= selectedReq.review!.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                                  />
                                ))}
                              </div>
                              <span className="text-xs font-black text-amber-950">
                                ({selectedReq.review.rating} از ۵ ستاره)
                              </span>
                            </div>

                            <span className="text-[11px] font-mono text-slate-400">
                              ثبت شده در: {selectedReq.review.created_at}
                            </span>
                          </div>

                          {selectedReq.review.reviewText && (
                            <p className="text-xs text-slate-800 font-medium bg-white/90 p-3.5 rounded-xl border border-amber-100 leading-relaxed">
                              «{selectedReq.review.reviewText}»
                            </p>
                          )}

                          <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-600 font-bold">
                            <span>سرعت انجام کار: <strong className="text-amber-800 font-black">{selectedReq.review.speedRating || 5} از ۵</strong></span>
                            <span>•</span>
                            <span>دقت و پاسخگویی: <strong className="text-amber-800 font-black">{selectedReq.review.accuracyRating || 5} از ۵</strong></span>
                          </div>
                        </div>
                      ) : (
                        /* Rating Form */
                        <div className="space-y-4 animate-fade-in">
                          {/* 5-Star interactive picker */}
                          <div className="text-center py-2 space-y-2">
                            <span className="text-xs font-bold text-slate-600 block">
                              به طور کلی چقدر از انجام این خدمت رضایت داشتید؟
                            </span>
                            
                            <div className="flex items-center justify-center gap-2 py-1" dir="ltr">
                              {[1, 2, 3, 4, 5].map((star) => {
                                const isFilled = (hoverStars || ratingStars) >= star;
                                return (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() => setRatingStars(star)}
                                    onMouseEnter={() => setHoverStars(star)}
                                    onMouseLeave={() => setHoverStars(0)}
                                    className="p-1 transition-transform hover:scale-125 cursor-pointer focus:outline-none"
                                  >
                                    <Star
                                      className={`w-8 h-8 transition-colors ${
                                        isFilled ? 'fill-amber-400 text-amber-400 drop-shadow-xs' : 'text-slate-200'
                                      }`}
                                    />
                                  </button>
                                );
                              })}
                            </div>

                            <span className="inline-block text-xs font-black text-[#9c27b0] bg-purple-50 px-3 py-1 rounded-full border border-purple-100">
                              {ratingStars === 5 ? 'عالی و بی‌نقص ⭐⭐⭐⭐⭐' :
                               ratingStars === 4 ? 'خیلی خوب و منظم ⭐⭐⭐⭐' :
                               ratingStars === 3 ? 'خوب و قابل قبول ⭐⭐⭐' :
                               ratingStars === 2 ? 'متوسط و نیازمند بهبود ⭐⭐' : 'ضعیف و ناراضی ⭐'}
                            </span>
                          </div>

                          {/* Sub-ratings: Speed & Accuracy */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-1.5">
                              <label className="text-[11px] font-bold text-slate-600 block">سرعت انجام کار اداری:</label>
                              <div className="flex gap-1.5">
                                {[5, 4, 3, 2, 1].map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => setSpeedRating(num)}
                                    className={`flex-1 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
                                      speedRating === num
                                        ? 'bg-[#9c27b0] text-white shadow-xs'
                                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                                    }`}
                                  >
                                    {num}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-1.5">
                              <label className="text-[11px] font-bold text-slate-600 block">دقت و پاسخگویی کارشناس:</label>
                              <div className="flex gap-1.5">
                                {[5, 4, 3, 2, 1].map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => setAccuracyRating(num)}
                                    className={`flex-1 py-1.5 text-xs font-black rounded-lg transition-all cursor-pointer ${
                                      accuracyRating === num
                                        ? 'bg-[#9c27b0] text-white shadow-xs'
                                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                                    }`}
                                  >
                                    {num}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* Review Text Input */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 block">
                              تجربه، نظر یا پیشنهاد شما برای کارشناس (اختیاری):
                            </label>
                            <textarea
                              rows={3}
                              placeholder="توضیحات خود درباره پیگیری، زمان‌بندی و کیفیت خدمت را بنویسید..."
                              value={reviewText}
                              onChange={(e) => setReviewText(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3.5 rounded-2xl text-xs font-medium text-slate-800 leading-relaxed"
                            />
                          </div>

                          {/* Submit button */}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={isSubmittingReview}
                              onClick={handleSubmitReview}
                              className="flex-1 py-3 bg-[#9c27b0] hover:bg-purple-800 text-white font-black rounded-2xl text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                              {isSubmittingReview ? (
                                <>
                                  <RefreshCw className="w-4 h-4 animate-spin" />
                                  <span>در حال ثبت نظر...</span>
                                </>
                              ) : (
                                <>
                                  <Star className="w-4 h-4 fill-white" />
                                  <span>ثبت نهایی امتیاز و نظر</span>
                                </>
                              )}
                            </button>

                            {selectedReq.review && (
                              <button
                                type="button"
                                onClick={() => setIsEditingReview(false)}
                                className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs cursor-pointer"
                              >
                                انصراف
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Financial Status & Cancellation/Refund Card */}
                  <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <Receipt className="w-5 h-5 text-[#9c27b0]" />
                        <span>وضعیت مالی و فاکتور پرونده</span>
                      </h3>
                      <span className="text-xs font-mono font-bold text-slate-500">
                        شناسه فاکتور: {selectedReq.invoice?.id || selectedReq.trackingCode}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-100 font-semibold">
                      <div>
                        <span className="text-slate-400 block mb-1">مبلغ پرداختی:</span>
                        <span className="font-black text-slate-900 text-sm">{formatPrice(selectedReq.invoice?.amount || 0)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-1">شیوه پرداخت:</span>
                        <span className="font-bold text-purple-800">
                          {selectedReq.invoice?.paymentMethod === 'wallet' ? 'کیف پول الکترونیکی' : 'درگاه امن زرین‌پال و شاپرک'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-1">وضعیت تسویه:</span>
                        {selectedReq.status === 'cancelled' ? (
                          <span className="text-rose-700 font-bold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                            مسترد شده به کیف پول
                          </span>
                        ) : selectedReq.invoice?.status === 'paid' ? (
                          <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            پرداخت قطعی و تایید شده
                          </span>
                        ) : (
                          <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            در انتظار پرداخت
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Show Zarinpal Reference code if paid */}
                    {selectedReq.paymentTrackingCode && (
                      <div className="flex justify-between items-center text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">
                        <span className="font-bold text-slate-600">شماره تراکنش شاپرک (RefID):</span>
                        <span className="font-mono font-black text-emerald-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {selectedReq.paymentTrackingCode}
                        </span>
                      </div>
                    )}

                    {/* If unpaid, show ZarinPal Payment button */}
                    {selectedReq.invoice && selectedReq.invoice.status !== 'paid' && selectedReq.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => setPayingRequestZarinpal(selectedReq)}
                        className="w-full mt-2 py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>پرداخت آنلاین با درگاه زرین‌پال ({formatPrice(selectedReq.invoice.amount)})</span>
                      </button>
                    )}

                    {/* If cancellable */}
                    {['pending', 'waiting_for_documents', 'under_review'].includes(selectedReq.status) && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setCancelModalReq(selectedReq)}
                          className="w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                        >
                          <Ban className="w-4 h-4" />
                          <span>انصراف از پرونده و استرداد فوری وجه به کیف پول ({formatPrice(selectedReq.invoice?.amount || 0)})</span>
                        </button>
                        <p className="text-[11px] text-slate-400 text-center mt-1.5 font-medium">
                          در صورت انصراف، ۱۰۰٪ مبلغ پرداختی بلافاصله به حساب کیف پول کاربری شما افزوده می‌گردد.
                        </p>
                      </div>
                    )}

                    {selectedReq.status === 'cancelled' && (
                      <div className="bg-rose-50/70 border border-rose-200 p-4 rounded-2xl text-xs text-rose-800 font-bold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>این پرونده لغو گردیده و وجه آن به طور کامل به کیف پول شما استرداد شده است.</span>
                      </div>
                    )}
                  </div>

                </div>

                {/* Right Column: Live Chat with Operator */}
                <div className="lg:col-span-5">
                  <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sticky top-24">
                    <ChatBox
                      messages={selectedReq.messages}
                      currentUserId={currentUser.id}
                      currentUserName={`${currentUser.firstName} ${currentUser.lastName}`}
                      currentUserRole="customer"
                      onSendMessage={(content, attName, attUrl) => onSendMessage(selectedReq.id, content, attName, attUrl)}
                    />
                  </div>
                </div>

              </div>
            </div>
          ) : (
            <div>
              {/* TAB 1: OVERVIEW */}
              {activeMenu === 'overview' && (
                <div className="space-y-8">
                  
                  <div className="dashboard-stats">
                    {[{ label: 'کل پرونده‌ها', value: formatNumber(userRequests.length), icon: FolderOpen }, { label: 'در حال انجام', value: formatNumber(activeRequests.length), icon: Clock }, { label: 'تکمیل‌شده', value: formatNumber(completedRequests.length), icon: CheckCircle2 }].map(({ label, value, icon: Icon }) => <div className="app-panel dashboard-stat" key={label}><span className="dashboard-stat-label"><Icon size={19} aria-hidden="true" />{label}</span><b>{value}<small>پرونده</small></b></div>)}
                    <div className="app-panel dashboard-stat"><span className="dashboard-stat-label"><Wallet size={19} aria-hidden="true" />موجودی کیف پول</span><b className="dashboard-wallet-value">{formatPrice(walletBalance)}</b><button className="text-button" onClick={() => setActiveMenu('wallet')}>مدیریت کیف پول <ArrowUpRight size={15} aria-hidden="true" /></button></div>
                  </div>
                  <div className="dashboard-quick-action app-panel"><span><b>کار تازه‌ای دارید؟</b><small>خدمت را انتخاب کنید و درخواست خود را ثبت کنید.</small></span><Link href="/services" className="primary-button"><Plus size={17} aria-hidden="true" />درخواست جدید</Link></div>

                  {/* Layout split: active requests on right, checklist on left */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    
                    {/* Active Requests overview summary */}
                    <div className="md:col-span-7 bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                      <div className="flex justify-between items-center">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                          <FolderOpen className="w-5 h-5 text-[#9c27b0]" />
                          <span>آخرین پرونده‌های فعال</span>
                        </h3>
                        <button
                          onClick={() => setActiveMenu('cases')}
                          className="text-xs font-bold text-[#9c27b0] hover:underline cursor-pointer"
                        >
                          مشاهده همه
                        </button>
                      </div>
                      
                      {activeRequests.length === 0 ? (
                        <div className="text-center py-10 bg-slate-50 rounded-2xl text-xs sm:text-sm text-slate-500 font-semibold p-4">
                          هیچ پرونده در جریانی وجود ندارد. برای ثبت درخواست به کاتالوگ خدمات مراجعه کنید.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {activeRequests.slice(0, 3).map((req) => (
                            <div key={req.id} className="flex justify-between items-center p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/70 hover:border-purple-200 transition-all">
                              <div>
                                <span className="text-xs text-slate-500 font-mono font-bold block">کد رهگیری: {req.trackingCode}</span>
                                <h4 className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">{getServiceTitle(req.serviceId)}</h4>
                                <DueLine request={req} compact />
                              </div>
                              <div className="flex items-center gap-3">
                                {getStatusBadge(req.status)}
                                <button
                                  onClick={() => {
                                    setSelectedReq(req);
                                    setActiveMenu('cases');
                                  }}
                                  className="p-2 bg-white hover:bg-purple-50 hover:text-[#9c27b0] rounded-xl border border-slate-200 text-slate-600 transition-all cursor-pointer"
                                  title="پیگیری"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Verification Checklist card */}
                    <div className="md:col-span-5 bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                      <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                        <UserCheck className="w-5 h-5 text-[#9c27b0]" />
                        <span>امنیت و هویت کاربری</span>
                      </h3>
                      
                      {/* Circle progress bar */}
                      <div className="flex items-center gap-4 pb-3 border-b border-slate-100">
                        <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                          <div className="absolute inset-0 rounded-full border-4 border-slate-100"></div>
                          <div className={`absolute inset-0 rounded-full border-4 ${isIdentityComplete ? 'border-[#9c27b0]' : 'border-amber-400'} border-t-transparent border-l-transparent`}></div>
                          <span className="text-xs font-black text-slate-900">{formatNumber(identityProgress)}٪</span>
                        </div>
                        <div>
                          <p className="text-xs sm:text-sm font-black text-slate-900">
                            {isIdentityComplete ? 'اطلاعات هویتی کامل' : 'اطلاعات هویتی ناقص'}
                          </p>
                          <p className="text-xs text-slate-500 font-medium">
                            {isIdentityComplete
                              ? 'مشخصات هویتی شما ثبت شده است.'
                              : 'برای تسریع صدور پرونده، مشخصات هویتی خود را تکمیل کنید.'}
                          </p>
                        </div>
                      </div>

                      {/* Checklist items */}
                      <div className="space-y-3 text-xs sm:text-sm font-semibold">
                        <div className="flex items-center gap-2.5 text-emerald-700">
                          <CheckCircle className="w-4 h-4 text-emerald-500" />
                          <span>تایید برخط شماره همراه با رمز یکبارمصرف</span>
                        </div>
                        <div className={`flex items-center gap-2.5 ${isIdentityComplete ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {isIdentityComplete
                            ? <CheckCircle className="w-4 h-4 text-emerald-500" />
                            : <AlertCircle className="w-4 h-4 text-amber-500" />}
                          <span>تکمیل اطلاعات هویتی</span>
                        </div>
                        <div className="flex items-center gap-2.5 text-emerald-700">
                          <CheckCircle className="w-4 h-4 text-emerald-500" />
                          <span>کیف پول الکترونیکی اختصاصی فعال</span>
                        </div>
                      </div>

                      {!isIdentityComplete && (
                        <button
                          onClick={() => setActiveMenu('profile')}
                          className="w-full py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-black transition-all cursor-pointer"
                        >
                          تکمیل اطلاعات هویتی
                        </button>
                      )}
                    </div>

                  </div>

                </div>
              )}

              {/* TAB 2: CASES CARTEBLE */}
              {activeMenu === 'cases' && (() => {
                const filteredUserRequests = userRequests.filter(r => {
                  const sTitle = getServiceTitle(r.serviceId);
                  const matchSearch = !caseSearchTerm || 
                    r.trackingCode.toLowerCase().includes(caseSearchTerm.toLowerCase()) ||
                    sTitle.toLowerCase().includes(caseSearchTerm.toLowerCase());
                  
                  if (!matchSearch) return false;
                  if (caseStatusFilter === 'all') return true;
                  if (caseStatusFilter === 'cancelled') return r.status === 'cancelled';
                  if (caseStatusFilter === 'completed') return r.status === 'completed';
                  if (caseStatusFilter === 'waiting_for_documents') return r.status === 'waiting_for_documents';
                  if (caseStatusFilter === 'under_review') return ['pending', 'under_review'].includes(r.status);
                  return true;
                });

                const countUnderReview = userRequests.filter(r => ['pending', 'under_review'].includes(r.status)).length;
                const countDocs = userRequests.filter(r => r.status === 'waiting_for_documents').length;
                const countDone = userRequests.filter(r => r.status === 'completed').length;
                const countCancelled = userRequests.filter(r => r.status === 'cancelled').length;

                return (
                  <div className="space-y-6">
                    {/* Cancellation Success Feedback */}
                    {cancelFeedback && (
                      <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 animate-fade-in">
                        <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>{cancelFeedback}</span>
                      </div>
                    )}

                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-3 border-b border-slate-200">
                      <div>
                        <h2 className="text-lg font-black text-slate-900">لیست پرونده‌ها و درخواست‌ها</h2>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">مشاهده وضعیت و پیگیری کلیه درخواست‌های ثبت‌شده شما در پیشخوان امیرانت.</p>
                      </div>

                      {/* Search Input */}
                      <div className="relative w-full md:w-72">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                        <input
                          type="text"
                          placeholder="جستجوی کد رهگیری یا نام خدمت..."
                          value={caseSearchTerm}
                          onChange={(e) => setCaseSearchTerm(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl pr-10 pl-8 py-2 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-900 shadow-2xs"
                        />
                        {caseSearchTerm && (
                          <button
                            onClick={() => setCaseSearchTerm('')}
                            className="absolute left-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Filter Tabs */}
                    <div className="flex flex-wrap gap-2">
                      {[
                        { id: 'all', label: 'همه پرونده‌ها', count: userRequests.length },
                        { id: 'under_review', label: 'در حال بررسی', count: countUnderReview },
                        { id: 'waiting_for_documents', label: 'نیازمند مدرک', count: countDocs },
                        { id: 'completed', label: 'تکمیل شده', count: countDone },
                        { id: 'cancelled', label: 'لغو شده و مسترد', count: countCancelled },
                      ].map(tab => (
                        <button
                          key={tab.id}
                          onClick={() => setCaseStatusFilter(tab.id as any)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer ${
                            caseStatusFilter === tab.id
                              ? 'bg-[#9c27b0] text-white shadow-xs'
                              : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                            caseStatusFilter === tab.id ? 'bg-purple-800 text-white' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {formatNumber(tab.count)}
                          </span>
                        </button>
                      ))}
                    </div>

                    {filteredUserRequests.length === 0 ? (
                      <div className="text-center py-16 bg-white rounded-3xl border border-slate-200/80 space-y-4">
                        <div className="w-14 h-14 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto border border-slate-200">
                          <FolderOpen className="w-7 h-7" />
                        </div>
                        <h3 className="text-sm font-black text-slate-900">
                          {caseSearchTerm || caseStatusFilter !== 'all' ? 'پرونده‌ای با این مشخصات یافت نشد' : 'هنوز پرونده‌ای ثبت نکرده‌اید'}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500">
                          {caseSearchTerm || caseStatusFilter !== 'all' 
                            ? 'لطفاً فیلترها را پاک کنید یا عبارت جستجو را تغییر دهید.' 
                            : 'برای شروع کافیست خدمت مورد نظر خود را از صفحه اصلی انتخاب و مدارک را بارگذاری نمایید.'}
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        {filteredUserRequests.map((req) => {
                          const isCancellable = ['pending', 'waiting_for_documents', 'under_review'].includes(req.status);
                          return (
                            <div
                              key={req.id}
                              className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between hover:border-purple-300 hover:shadow-md transition-all space-y-4"
                            >
                              <div className="space-y-3">
                                <div className="flex justify-between items-start">
                                  <div>
                                    <span className="text-xs text-slate-500 font-mono font-bold">کد رهگیری: {req.trackingCode}</span>
                                    <h3 className="text-sm sm:text-base font-black text-slate-900 mt-1">{getServiceTitle(req.serviceId)}</h3>
                                    <DueLine request={req} compact />
                                  </div>
                                  {getStatusBadge(req.status)}
                                </div>

                                <div className="flex justify-between text-xs sm:text-sm text-slate-600 font-semibold bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                                  <span>مبلغ: <strong className="text-slate-900">{formatPrice(req.invoice?.amount || 0)}</strong></span>
                                  <span>بروزرسانی: <strong className="text-slate-800">{req.updated_at}</strong></span>
                                </div>

                                {req.status === 'completed' && (
                                  <div className="space-y-1.5">
                                    <div className="text-[11px] text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl font-bold border border-emerald-200 flex items-center justify-between">
                                      <div className="flex items-center gap-1.5">
                                        <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                        <span>سند نهایی رسمی صادر گردید</span>
                                      </div>
                                      <span className="font-mono text-[10px] text-emerald-700 font-black">
                                        {req.finalDocument?.certNumber || 'صادر شده'}
                                      </span>
                                    </div>

                                    {req.review ? (
                                      <div className="text-[11px] text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl font-bold border border-amber-200 flex items-center justify-between">
                                        <div className="flex items-center gap-1">
                                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                          <span>امتیاز ثبت شده شما:</span>
                                        </div>
                                        <span className="font-black text-amber-950">{req.review.rating} از ۵ ستاره</span>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedReq(req)}
                                        className="w-full text-[11px] text-amber-900 bg-amber-100/70 hover:bg-amber-200/80 px-3 py-1.5 rounded-xl font-black border border-amber-300/80 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                      >
                                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                                        <span>ثبت نظر و امتیاز پایانی برای این پرونده</span>
                                      </button>
                                    )}
                                  </div>
                                )}

                                {req.status === 'cancelled' && (
                                  <div className="text-[11px] text-rose-700 bg-rose-50 px-3 py-1.5 rounded-xl font-bold border border-rose-100 flex items-center gap-1.5">
                                    <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                    <span>لغو شده - مبلغ به کیف پول مسترد شد</span>
                                  </div>
                                )}
                              </div>

                              <div className="pt-3 border-t border-slate-100 flex justify-between items-center gap-2">
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => setSelectedReq(req)}
                                    className="px-4 py-2 bg-purple-50 hover:bg-[#9c27b0] hover:text-white text-[#9c27b0] rounded-xl text-xs sm:text-sm font-black border border-purple-200 transition-all flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Eye className="w-4 h-4" />
                                    <span>پیگیری و چت زنده</span>
                                  </button>

                                  {isCancellable && (
                                    <button
                                      onClick={() => setCancelModalReq(req)}
                                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-black border border-rose-200 transition-all flex items-center gap-1 cursor-pointer"
                                      title="انصراف و استرداد آنی وجه به کیف پول"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>لغو و استرداد</span>
                                    </button>
                                  )}
                                </div>

                                {req.messages.length > 0 && (
                                  <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-900 text-xs font-black">
                                    {formatNumber(req.messages.length)} پیام
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB 3: DEDICATED WALLET TAB */}
              {activeMenu === 'wallet' && (
                <div className="space-y-8 animate-fade-in">
                  <ReferralCard />
                  
                  {/* Top Notification if recharged */}
                  {topupSuccessMessage && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 animate-fade-in">
                      <Check className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>{topupSuccessMessage}</span>
                    </div>
                  )}

                  {/* Main Wallet Balance & Quick Charge Card */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                    
                    {/* Left: Beautiful Balance Card */}
                    <div className="wallet-balance-card app-panel lg:col-span-5 p-7 flex flex-col justify-between relative">

                      
                      <div className="space-y-4 relative z-10">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-purple-200 uppercase tracking-wider">کیف پول الکترونیکی امیرانت</span>
                          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center backdrop-blur-xs border border-white/20">
                            <Wallet className="w-5 h-5 text-amber-300" />
                          </div>
                        </div>

                        <div>
                          <span className="text-xs text-purple-200 font-medium block">موجودی فعلی حساب:</span>
                          <h2 className="text-3xl font-black text-white mt-1 tracking-tight">{formatPrice(walletBalance)}</h2>
                        </div>
                      </div>

                      <div className="pt-8 border-t border-white/10 relative z-10 space-y-2 text-xs text-purple-200">
                        <div className="flex justify-between">
                          <span>صاحب حساب:</span>
                          <span className="font-bold text-white">{currentUser.firstName} {currentUser.lastName}</span>
                        </div>
                        <div className="flex justify-between font-mono">
                          <span>شناسه کیف پول:</span>
                          <span className="font-bold text-amber-300" dir="ltr">{currentUser.id}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Quick Recharge Form */}
                    <div className="lg:col-span-7 bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-5 flex flex-col justify-between">
                      <div>
                        <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                          <Plus className="w-5 h-5 text-[#9c27b0]" />
                          <span>افزایش اعتبار کیف پول (شارژ آنلاین)</span>
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">یکی از مبالغ پیشنهادی را انتخاب نموده یا مبلغ دلخواه را به تومان وارد کنید:</p>
                      </div>

                      {/* Fast Choice Chips */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {[
                          { val: '100000', label: '۱۰۰,۰۰۰ تومان' },
                          { val: '200000', label: '۲۰۰,۰۰۰ تومان' },
                          { val: '500000', label: '۵۰۰,۰۰۰ تومان' },
                          { val: '1000000', label: '۱,۰۰۰,۰۰۰ تومان' }
                        ].map((item) => (
                          <button
                            key={item.val}
                            type="button"
                            onClick={() => setTopupAmount(item.val)}
                            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black border transition-all cursor-pointer text-center
                              ${topupAmount === item.val
                                ? 'bg-purple-50 border-[#9c27b0] text-[#9c27b0] shadow-xs'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }
                            `}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>

                      {/* Custom Input */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-black text-slate-600 block">مبلغ دلخواه برای شارژ (تومان):</label>
                        <div className="relative">
                          <input
                            type="number"
                            value={topupAmount}
                            onChange={(e) => setTopupAmount(e.target.value)}
                            placeholder="مثال: 300000"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-black text-slate-900 outline-none focus:border-[#9c27b0] pl-16 font-mono"
                          />
                          <span className="absolute left-4 top-3 text-xs font-bold text-slate-400">تومان</span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleTopup(Number(topupAmount))}
                        disabled={isTopupLoading || !topupAmount || Number(topupAmount) <= 0}
                        className="w-full py-3.5 bg-[#9c27b0] hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-black shadow-md shadow-purple-900/15 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4 text-amber-300" />
                        <span>اتصال به درگاه زرین‌پال و شارژ {topupAmount ? new Intl.NumberFormat('fa-IR').format(Number(topupAmount)) : 0} تومان</span>
                      </button>
                    </div>

                  </div>

                  {/* Guaranteed Refund Rules Box */}
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <Shield className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-emerald-900">تضمین ۱۰۰٪ امنیت مالی و بازگشت خودکار وجه</h4>
                      <p className="text-xs sm:text-sm text-emerald-800 mt-1 leading-relaxed font-medium">
                        در صورت رد یا لغو هرگونه سفارش به دلیل عدم تطابق مدارک یا انصراف متقاضی، مبلغ پرداخت شده بلادرنگ به کیف پول کاربری شما عودت داده می‌شود و می‌توانید از آن برای سایر خدمات اداری استفاده نمایید.
                      </p>
                    </div>
                  </div>

                  {/* Transactions Table */}
                  <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-4">
                    <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                      <Receipt className="w-5 h-5 text-[#9c27b0]" />
                      <span>تاریخچه گردش مالی و تراکنش‌ها</span>
                    </h3>

                    {transactionHistory.length === 0 ? (
                      <div className="text-center py-10 text-xs sm:text-sm text-slate-500 font-semibold">
                        تراکنشی ثبت نشده است. پس از ثبت سفارش یا شارژ کیف پول، سوابق در اینجا نمایش می‌یابد.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-right text-xs sm:text-sm">
                          <thead className="bg-slate-50 text-slate-500 font-black border-b border-slate-200">
                            <tr>
                              <th className="p-3.5">نوع تراکنش</th>
                              <th className="p-3.5">شرح عملیات</th>
                              <th className="p-3.5">کد پیگیری</th>
                              <th className="p-3.5">تاریخ و زمان</th>
                              <th className="p-3.5">مبلغ (تومان)</th>
                              <th className="p-3.5">وضعیت</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                            {transactionHistory.map((tx) => (
                              <tr key={tx.id} className="hover:bg-slate-50/60">
                                <td className="p-3.5 flex items-center gap-2">
                                  {tx.type === 'refund' ? (
                                    <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                                      <ArrowDownLeft className="w-4 h-4" />
                                    </span>
                                  ) : (
                                    <span className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                                      <ArrowUpRight className="w-4 h-4" />
                                    </span>
                                  )}
                                  <span className="font-black text-slate-900">
                                    {tx.type === 'refund' ? 'بازگشت وجه' : 'پرداخت خدمت'}
                                  </span>
                                </td>
                                <td className="p-3.5">{tx.title}</td>
                                <td className="p-3.5 font-mono text-xs text-slate-500">{tx.trackingCode}</td>
                                <td className="p-3.5 text-slate-500 text-xs font-mono">{tx.date}</td>
                                <td className="p-3.5">
                                  <span className={`font-black font-mono ${tx.amount > 0 ? 'text-emerald-600' : 'text-slate-800'}`}>
                                    {tx.amount > 0 ? `+${new Intl.NumberFormat('fa-IR').format(tx.amount)}` : new Intl.NumberFormat('fa-IR').format(Math.abs(tx.amount))}
                                  </span>
                                </td>
                                <td className="p-3.5">
                                  <span className="inline-flex whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {tx.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                </div>
              )}

              {/* TAB 4: VAULT FILE ARCHIVE */}
              {activeMenu === 'vault' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                      <h2 className="text-lg font-black text-slate-900">صندوق بایگانی مدارک الکترونیک</h2>
                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">مدارک هویتی و ثبتی که برای بررسی ارسال کرده‌اید یا اسناد نهایی صادر شده.</p>
                    </div>

                    <button type="button" onClick={() => { setActiveMenu('cases'); setSelectedReq(null); }} className="min-h-11 px-4 py-2.5 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center gap-2 shadow-md shadow-purple-900/15">
                      <Plus className="w-4 h-4" />
                      <span>بارگذاری یا اصلاح مدارک پرونده</span>
                    </button>
                  </div>

                  <p className="text-sm text-slate-600">برای بارگذاری یا اصلاح اسناد، پرونده مربوط را از کارتابل انتخاب کنید. گزینه اصلاح هر سند نیز در جدول زیر در دسترس است.</p>
                  {vaultFeedback && <p role="alert" className="text-sm text-rose-700">{vaultFeedback}</p>}
                  {/* Documents table */}
                  <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="vault-table w-full text-right text-xs sm:text-sm">
                        <thead className="bg-slate-50 text-slate-500 font-black border-b border-slate-200">
                          <tr>
                            <th className="p-4">عنوان فایل</th>
                            <th className="p-4">حجم</th>
                            <th className="p-4">مربوط به خدمت</th>
                            <th className="p-4">تاریخ بارگذاری</th>
                            <th className="p-4">وضعیت اصالت</th>
                            <th className="p-4">دریافت فایل</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                          {vaultFiles.length === 0 && (
                            <tr>
                              <td colSpan={6} className="p-10 text-center text-xs sm:text-sm text-slate-500 font-semibold leading-relaxed">
                                هنوز سندی در بایگانی شما ثبت نشده است. پس از ارسال مدارک در پرونده‌ها، فایل‌های شما اینجا نمایش داده می‌شود.
                              </td>
                            </tr>
                          )}
                          {vaultFiles.map((f, idx) => (
                            <tr key={f.id || idx} className="hover:bg-slate-50/50">
                              <td className="p-4 flex items-center gap-2.5">
                                <FileText className="w-5 h-5 text-slate-400 shrink-0" />
                                <span className="max-w-[180px] truncate font-black text-slate-900" dir="ltr">{f.name}</span>
                              </td>
                              <td className="p-4 font-mono text-slate-500 text-xs">{f.size}</td>
                              <td className="p-4 font-bold">{f.serviceTitle}</td>
                              <td className="p-4 text-slate-500 text-xs">{f.uploadedAt}</td>
                              <td className="p-4">
                                {f.status === 'approved' ? (
                                  <span className="inline-flex whitespace-nowrap text-xs font-black bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md border border-emerald-200">تایید شده</span>
                                ) : f.status === 'rejected' ? (
                                  <span className="inline-flex whitespace-nowrap text-xs font-black text-rose-700">نیاز به اصلاح</span>
                                ) : (
                                  <span className="inline-flex whitespace-nowrap text-xs font-black bg-amber-50 text-amber-700 px-2.5 py-1 rounded-md border border-amber-200">در حال ارزیابی</span>
                                )}
                              </td>
                              <td className="p-4">
                                <button
                                  onClick={() => handleVaultDownload(f)}
                                  className="text-[#9c27b0] hover:text-purple-800 hover:underline flex items-center gap-1 cursor-pointer font-black text-xs sm:text-sm"
                                >
                                  <Download className="w-4 h-4" />
                                  <span>دانلود</span>
                                </button>
                                <button type="button" onClick={() => { setActiveMenu('cases'); setSelectedReq(userRequests.find(req => req.id === f.requestId) || null); }} className="min-h-11 text-purple-800 font-bold text-xs">مشاهده پرونده و اصلاح سند</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: USER PROFILE */}
              {activeMenu === 'profile' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-black text-slate-900">مشخصات کاربری و نشانی محل سکونت</h2>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">اطلاعات شخصی خود را ویرایش و ذخیره کنید تا هنگام ثبت خدمت خودکار وارد شوند. در فرم هر درخواست می‌توانید اطلاعات دیگری استفاده کنید.</p>
                  </div>

                  <form noValidate onSubmit={handleProfileSubmit} onBlur={event => {
                    if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement)) return;
                    const field = event.target.name as keyof typeof profileData;
                    if (field in profileData) setProfileFieldErrors(previous => ({ ...previous, [field]: validateProfile()[field] }));
                  }} className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-xs space-y-6">
                    {profileError && <div ref={profileErrorRef} tabIndex={-1} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                      <p>{profileError}</p>
                      <ul>{Object.entries(profileFieldErrors).filter(([, message]) => message).map(([field, message]) => <li key={field}><a className="underline" href={`#profile-${field}`}>{message}</a></li>)}</ul>
                    </div>}
                    {isProfileSaved && (
                      <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2 animate-fade-in">
                        <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>مشخصات کاربری شما با موفقیت در پایگاه داده ثبت و ذخیره گردید.</span>
                      </div>
                    )}

                    {!isIdentityComplete && (
                      <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-start sm:items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                        <span>لطفاً نام، نام خانوادگی و کد ملی را وارد و ذخیره کنید. سایر اطلاعات اختیاری هستند.</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div className="space-y-2 text-right">
                        <label htmlFor="profile-firstName" className="text-xs font-black text-slate-700">نام (مطابق شناسنامه) *</label>
                        <input
                          type="text"
                          id="profile-firstName"
                          {...profileFieldProps('firstName')}
                          name="firstName"
                          autoComplete="given-name"
                          required
                          value={profileData.firstName}
                          onChange={(e) => setProfileData(prev => ({ ...prev, firstName: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold outline-none focus:border-[#9c27b0] text-slate-900"
                        />
                        {profileFieldError('firstName')}
                      </div>

                      <div className="space-y-2 text-right">
                        <label htmlFor="profile-lastName" className="text-xs font-black text-slate-700">نام خانوادگی (مطابق شناسنامه) *</label>
                        <input
                          type="text"
                          id="profile-lastName"
                          {...profileFieldProps('lastName')}
                          name="lastName"
                          autoComplete="family-name"
                          required
                          value={profileData.lastName}
                          onChange={(e) => setProfileData(prev => ({ ...prev, lastName: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold outline-none focus:border-[#9c27b0] text-slate-900"
                        />
                        {profileFieldError('lastName')}
                      </div>

                      <div className="space-y-2 text-right">
                        <label htmlFor="profile-nationalId" className="text-xs font-black text-slate-700">کد ملی ده رقمی *</label>
                        <input
                          type="text"
                          id="profile-nationalId"
                          required
                          {...profileFieldProps('nationalId')}
                          name="nationalId"
                          inputMode="numeric"
                          pattern="[0-9۰-۹٠-٩]{10}"
                          maxLength={10}
                          value={profileData.nationalId}
                          onChange={(e) => setProfileData(prev => ({ ...prev, nationalId: e.target.value }))}
                          placeholder="کد ملی ۱۰ رقمی خود را وارد کنید"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold outline-none focus:border-[#9c27b0] text-slate-900 font-mono text-left"
                          dir="ltr"
                        />
                        {profileFieldError('nationalId')}
                      </div>

                      <div className="space-y-2 text-right">
                        <label htmlFor="profile-mobile" className="text-xs font-black text-slate-700">تلفن همراه حساب کاربری:</label>
                        <input
                          type="text"
                          id="profile-mobile"
                          {...profileFieldProps('mobile')}
                          name="mobile"
                          autoComplete="tel"
                          value={profileData.mobile}
                          onChange={(e) => setProfileData(prev => ({ ...prev, mobile: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold outline-none focus:border-[#9c27b0] text-slate-900 font-mono text-left"
                          dir="ltr"
                        />
                        {profileFieldError('mobile')}
                      </div>

                      <div className="space-y-2 text-right sm:col-span-2">
                        <label htmlFor="profile-postalCode" className="text-xs font-black text-slate-700">کد پستی ده رقمی محل سکونت:</label>
                        <input
                          type="text"
                          id="profile-postalCode"
                          {...profileFieldProps('postalCode')}
                          name="postalCode"
                          autoComplete="postal-code"
                          inputMode="numeric"
                          pattern="[0-9۰-۹٠-٩]{10}"
                          maxLength={10}
                          value={profileData.postalCode}
                          onChange={(e) => setProfileData(prev => ({ ...prev, postalCode: e.target.value }))}
                          placeholder="کد پستی ۱۰ رقمی محل سکونت"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold outline-none focus:border-[#9c27b0] text-slate-900 font-mono"
                        />
                        {profileFieldError('postalCode')}
                      </div>

                      <div className="space-y-2 text-right sm:col-span-2">
                        <label htmlFor="profile-address" className="text-xs font-black text-slate-700">نشانی دقیق پستی محل دریافت مدارک:</label>
                        <textarea
                          rows={3}
                          id="profile-address"
                          {...profileFieldProps('address')}
                          name="address"
                          autoComplete="street-address"
                          value={profileData.address}
                          onChange={(e) => setProfileData(prev => ({ ...prev, address: e.target.value }))}
                          placeholder="نشانی کامل محل سکونت (شهر، خیابان، پلاک و واحد)"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold outline-none focus:border-[#9c27b0] text-slate-900 leading-relaxed"
                        />
                        {profileFieldError('address')}
                      </div>
                      <div className="space-y-2 text-right">
                        <label htmlFor="profile-gender" className="text-xs font-black text-slate-700">جنسیت (اختیاری)</label>
                        <select id="profile-gender" name="gender" {...profileFieldProps('gender')} value={profileData.gender} onChange={e => setProfileData(previous => ({ ...previous, gender: e.target.value }))} className="w-full min-h-11 rounded-xl border border-slate-200 bg-slate-50 px-4">
                          <option value="">انتخاب کنید</option><option value="female">زن</option><option value="male">مرد</option><option value="other">سایر</option>
                        </select>{profileFieldError('gender')}
                      </div>
                      <div className="space-y-2 text-right">
                        <label htmlFor="profile-birthDate" className="text-xs font-black text-slate-700">تاریخ تولد شمسی (اختیاری)</label>
                        <input id="profile-birthDate" name="birthDate" {...profileFieldProps('birthDate')} dir="ltr" placeholder="۱۳۷۰/۰۱/۰۱" maxLength={10} value={profileData.birthDate} onChange={e => setProfileData(previous => ({ ...previous, birthDate: normalizeDigits(e.target.value) }))} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" />
                        {profileFieldError('birthDate')}
                      </div>
                      <div className="space-y-2 text-right sm:col-span-2">
                        <label htmlFor="profile-occupation" className="text-xs font-black text-slate-700">حرفه (اختیاری)</label>
                        <input id="profile-occupation" name="occupation" {...profileFieldProps('occupation')} value={profileData.occupation} onChange={e => setProfileData(previous => ({ ...previous, occupation: e.target.value }))} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" />
                        {profileFieldError('occupation')}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex justify-end">
                      <button
                        type="submit"
                        disabled={isProfileSaving}
                        className="px-6 py-3.5 bg-[#9c27b0] hover:bg-purple-800 text-white font-black rounded-xl text-xs sm:text-sm transition-all cursor-pointer shadow-md shadow-purple-900/15 flex items-center gap-2"
                      >
                        {isProfileSaving ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>در حال ذخیره...</span>
                          </>
                        ) : (
                          <span>ذخیره و اعتبارسنجی مشخصات</span>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

            </div>
          )}

        </div>

      </div>

      {/* Request Cancellation & Refund Confirmation Modal */}
      {cancelModalReq && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5 text-right rtl-dir">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-base font-black text-slate-900">تایید انصراف از پرونده</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                آیا از انصراف و لغو پرونده <span className="font-bold text-slate-800">{getServiceTitle(cancelModalReq.serviceId)}</span> با کد رهگیری <span className="font-mono text-purple-700 font-bold">{cancelModalReq.trackingCode}</span> اطمینان دارید؟
              </p>
            </div>

            <div className="bg-amber-50/70 border border-amber-200/80 p-4 rounded-2xl space-y-2 text-xs text-amber-900">
              <div className="flex justify-between items-center font-bold">
                <span>مبلغ استرداد به کیف پول شما:</span>
                <span className="font-black text-sm text-emerald-700 font-mono">
                  {formatPrice(cancelModalReq.invoice?.amount || 0)}
                </span>
              </div>
              <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                مبلغ ۱۰۰٪ بدون کسر جریمه به موجودی کیف پول شما واریز خواهد شد و می‌توانید برای خدمات اداری دیگر استفاده فرمایید.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={isCancelling}
                onClick={() => setCancelModalReq(null)}
                className="py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                انصراف و ادامه کار
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancel}
                className="py-3 px-4 bg-rose-600 hover:bg-rose-700 text-white font-black text-xs rounded-xl shadow-md shadow-rose-900/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isCancelling ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>در حال استرداد...</span>
                  </>
                ) : (
                  <span>تایید لغو و استرداد وجه</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ZarinPal Wallet Top-up Modal Gateway */}
      {activeZarinpalTopup && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-4xl">
            <PaymentGateway
              amount={activeZarinpalTopup.amount}
              trackingCode={`WAL-${currentUser.id.slice(-6).toUpperCase()}`}
              serviceTitle="شارژ آنلاین کیف پول - پیشخوان خدمات الکترونیک امیرانت"
              userPhone={currentUser.phoneNumber}
              type="wallet"
              onSuccess={(receipt?: PaymentGatewayReceipt) => {
                const added = activeZarinpalTopup.amount;
                setActiveZarinpalTopup(null);
                if (receipt?.walletBalance !== undefined) {
                  setWalletBalance(receipt.walletBalance);
                  onUserUpdate?.({ ...currentUser, walletBalance: receipt.walletBalance });
                }
                setTopupSuccessMessage(`مبلغ ${new Intl.NumberFormat('fa-IR').format(added)} تومان با موفقیت از طریق درگاه زرین‌پال شارژ شد. (شماره ارجاع: ${receipt?.refId || 'تایید شده'})`);
                setTimeout(() => setTopupSuccessMessage(null), 5000);
                onRefreshRequests();
              }}
              onCancel={() => setActiveZarinpalTopup(null)}
            />
          </div>
        </div>
      )}

      {/* ZarinPal Pending Request Payment Modal Gateway */}
      {payingRequestZarinpal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-4xl">
            <PaymentGateway
              amount={payingRequestZarinpal.invoice?.amount || 0}
              trackingCode={payingRequestZarinpal.trackingCode}
              serviceTitle={services.find(s => s.id === payingRequestZarinpal.serviceId)?.title || 'خدمت اداری'}
              requestId={payingRequestZarinpal.id}
              userPhone={currentUser.phoneNumber}
              type="request"
              onSuccess={(receipt?: PaymentGatewayReceipt) => {
                setPayingRequestZarinpal(null);
                onRefreshRequests();
                if (selectedReq && selectedReq.id === payingRequestZarinpal.id) {
                  setSelectedReq({
                    ...selectedReq,
                    status: 'under_review',
                    paymentTrackingCode: receipt?.refId,
                    invoice: selectedReq.invoice ? { ...selectedReq.invoice, status: 'paid', paid_at: receipt?.timestamp } : undefined,
                  });
                }
              }}
              onCancel={() => setPayingRequestZarinpal(null)}
            />
          </div>
        </div>
      )}

    </div>
  );
}


// Deadline the expert announced for this order (set from the staff panel).
function DueLine({ request, compact = false }: { request: ServiceRequest; compact?: boolean }) {
  const due = getDue(request);
  if (!due || ['completed', 'rejected', 'cancelled'].includes(request.status)) return null;
  const left = dueLeft(due);
  return compact
    ? <span className={`block text-xs mt-1 font-bold ${left.late ? 'text-rose-700' : 'text-emerald-700'}`}>موعد انجام: {formatDue(due)}</span>
    : <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold ${left.late ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
        <span>موعد انجام سفارش: {formatDue(due)}</span><span>{left.text}</span>
      </div>;
}
