import PageHeading from './PageHeading';
import React, { useState, useRef, useEffect } from 'react';
import IranPlateInput from './IranPlateInput';
import { profileFormDefaults } from '../lib/profile-form.js';
import { fieldRules, normalizeDigits, validateFormData } from '../lib/form-validation.js';
import { Service, User } from '../types.js';
import FileUploader from './FileUploader.js';
import PaymentGateway from './PaymentGateway.js';
import { Check, ArrowLeft, ArrowRight, ShieldCheck, ClipboardList, CreditCard, CheckCircle2, RefreshCw, Wallet } from 'lucide-react';
import { formatNumber, formatPrice, formatPhoneNumber } from '../utils/jalali.js';
import { apiFetch } from '../utils/api.js';

interface RequestWizardProps {
  service: Service;
  currentUser: User;
  onBack: () => void;
  onFinish: () => void;
}

export default function RequestWizard({ service, currentUser, onBack, onFinish }: RequestWizardProps) {
  const [step, setStep] = useState(1);
  const [requestData, setRequestData] = useState<Record<string, string>>({});
  const [useSavedProfile, setUseSavedProfile] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [documentErrors, setDocumentErrors] = useState<Record<string, string>>({});
  const [stepError, setStepError] = useState('');
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (stepError) errorRef.current?.focus(); }, [stepError, step]);
  const [uploadedFiles, setUploadedFiles] = useState<{ docName: string; name: string; url: string; fileType: string; size: string }[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdRequest, setCreatedRequest] = useState<any>(null);
  const [showPaymentGateway, setShowPaymentGateway] = useState(false);
  const [discountCode, setDiscountCode] = useState('');
  const [discountQuote, setDiscountQuote] = useState<{ amount: number; discountAmount: number; discountCode: string } | null>(null);
  const [discountMessage, setDiscountMessage] = useState('');
  const [checkingDiscount, setCheckingDiscount] = useState(false);
  const payableAmount = createdRequest?.invoice?.amount ?? discountQuote?.amount ?? service.price;
  const applyDiscount = async () => {
    setCheckingDiscount(true); setDiscountMessage(''); setDiscountQuote(null);
    try {
      const res = await apiFetch('/api/v1/discounts/quote', { method: 'POST', body: JSON.stringify({ code: discountCode, serviceId: service.id }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error);
      setDiscountQuote(data); setDiscountMessage(`تخفیف ${formatPrice(data.discountAmount)} اعمال شد.`);
    } catch (e) { setDiscountMessage(e instanceof Error ? e.message : 'بررسی کد ناموفق بود.'); }
    finally { setCheckingDiscount(false); }
  };


  const hasSufficientWallet = (currentUser.walletBalance || 0) >= service.price;
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'wallet' | 'gateway'>(
    hasSufficientWallet ? 'wallet' : 'gateway'
  );

  const safeFormSchema = Array.isArray(service.formSchema) ? service.formSchema.map(fieldRules) : [];
  const profileDefaults = profileFormDefaults(safeFormSchema, currentUser);
  const hasProfileFields = safeFormSchema.some(field => Object.hasOwn(profileDefaults, field.name));
  const formData = useSavedProfile ? { ...requestData, ...profileDefaults } : requestData;
  const safeRequiredDocs = Array.isArray(service.requiredDocuments) ? service.requiredDocuments : [];

  const handleInputChange = (fieldName: string, value: string) => {
    const field = safeFormSchema.find(f => f.name === fieldName);
    const next = { ...formData, [fieldName]: field?.digitsOnly || field?.type === 'number' ? normalizeDigits(value) : value };
    setRequestData(previous => ({ ...previous, [fieldName]: next[fieldName] }));
    if (fieldErrors[fieldName]) {
      const error = validateFormData(safeFormSchema, next).errors[fieldName];
      setFieldErrors(previous => {
        const updated = { ...previous };
        if (error) updated[fieldName] = error;
        else delete updated[fieldName];
        return updated;
      });
    }
  };

  const validateField = (name: string) => {
    const error = validateFormData(safeFormSchema, formData).errors[name];
    setFieldErrors(previous => {
      const next = { ...previous };
      if (error) next[name] = error;
      else delete next[name];
      return next;
    });
  };

  const handleFileUpload = (docName: string, fileInfo: { name: string; url: string; fileType: string; size: string; fileId?: string }) => {
    // Add file or replace if exists (real server-side file id lives in the URL)
    setUploadedFiles((prev) => {
      const filtered = prev.filter((f) => f.docName !== docName);
      return [...filtered, { docName, ...fileInfo }];
    });
    setDocumentErrors(previous => { const next = { ...previous }; delete next[docName]; return next; });
  };

  const validateStep1 = () => {
    const { errors } = validateFormData(safeFormSchema, formData);
    setFieldErrors(errors);
    const first = safeFormSchema.find(field => errors[field.name]);
    if (first) {
      setStepError('لطفاً فیلدهای مشخص‌شده را اصلاح یا تکمیل کنید.');
      requestAnimationFrame(() => errorRef.current?.focus());
    }
    return !first;
  };

  const validateStep2 = () => {
    if (uploadingCount > 0) {
      setStepError('بارگذاری مدارک هنوز تمام نشده است. لطفاً چند لحظه صبر کنید.');
      return false;
    }
    const missing = safeRequiredDocs.filter(doc => !uploadedFiles.some(file => file.docName === doc));
    setDocumentErrors(Object.fromEntries(missing.map(doc => [doc, `«${doc}» را بارگذاری کنید.`])));
    if (missing.length) {
      setStepError('مدارک مشخص‌شده هنوز بارگذاری نشده‌اند.');
      requestAnimationFrame(() => errorRef.current?.focus());
      return false;
    }
    return true;
  };

  const handleNext = () => {
    setStepError('');
    if (step === 1) {
      if (validateStep1()) setStep(2);
    } else if (step === 2) {
      if (validateStep2()) setStep(3);
    }
  };

  const handlePrev = () => {
    setStepError('');
    if (step > 1) setStep(step - 1);
  };

  const handleCreateRequest = async () => {
    if (!validateStep1()) { setStep(1); return; }
    if (!validateStep2()) { setStep(2); return; }
    if (discountCode.trim() && !discountQuote && !createdRequest) { setDiscountMessage('ابتدا کد تخفیف را بررسی کنید یا آن را پاک کنید.'); return; }
    if (uploadingCount > 0) {
      alert("مدارک در حال ارسال هستند، لطفاً چند لحظه صبر کنید.");
      return;
    }

    setIsSubmitting(true);
    try {
      let targetReq = createdRequest;

      // Step 1: Create request as pending/unpaid if not already created
      if (!targetReq) {
        const response = await apiFetch('/api/v1/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceId: service.id,
            customerId: currentUser.id || (currentUser as any).uid,
            formData: {
              ...formData,
              // Real server-side file ids; the server attaches these rows to the case
              __pendingFileIds: uploadedFiles
                .map((f) => (f.url.match(/\/api\/v1\/files\/([a-f0-9]+)/) || [])[1])
                .filter(Boolean),
            },
            discountCode: discountQuote?.discountCode
          })
        });
        const data = await response.json();
        if (!response.ok && data.fieldErrors) { setFieldErrors(data.fieldErrors); setStepError(data.error || 'فیلدهای مشخص‌شده را اصلاح کنید.'); setStep(1); return; }
        if (!response.ok) throw new Error(data.error || 'خطا در ثبت اولیه پرونده');
        targetReq = data.request;
        setCreatedRequest(targetReq);
      }

      // Step 2: Attach uploaded document rows if present
      let finalReq = targetReq;
      if (uploadedFiles.length > 0 && (!targetReq.documents || targetReq.documents.length === 0)) {
        const uploadResponse = await apiFetch(`/api/v1/requests/${targetReq.id}/documents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documents: uploadedFiles.map(f => ({
              name: f.name,
              docName: f.docName,
              url: f.url,
              fileType: f.fileType,
              size: f.size
            }))
          })
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok) throw new Error(uploadData.error || 'خطا در ثبت مدارک آپلود شده');
        finalReq = uploadData.request;
        setCreatedRequest(finalReq);
      }

      // Step 3: Handle Payment Method
      if (selectedPaymentMethod === 'wallet' || finalReq.invoice.amount === 0) {
        const payResponse = await apiFetch(`/api/v1/requests/${finalReq.id}/pay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentMethod: 'wallet' })
        });
        const payData = await payResponse.json();
        if (!payResponse.ok) throw new Error(payData.error || 'خطا در پرداخت از کیف پول');

        setCreatedRequest(payData.request);
        setStep(5); // Proceed immediately to success!
      } else {
        setCreatedRequest(finalReq);
        setShowPaymentGateway(true);
      }
    } catch (err: any) {
      alert(err.message || "خطایی رخ داد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentSuccess = async (receipt?: { authority: string; refId: string }) => {
    if (!createdRequest) return;
    try {
      const response = await apiFetch(`/api/v1/requests/${createdRequest.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: 'gateway',
          gatewayAuthority: receipt?.authority
        })
      });
      const data = await response.json();
      if (response.ok) {
        setCreatedRequest(data.request);
        setShowPaymentGateway(false);
        setStep(5); // Proceed to success step!
      } else {
        alert(data.error || "تایید تراکنش با خطا مواجه شد");
      }
    } catch (err) {
      alert("تایید تراکنش با خطا مواجه شد");
    }
  };

  if (showPaymentGateway && createdRequest) {
    return (
      <PaymentGateway
        amount={createdRequest.invoice.amount}
        trackingCode={createdRequest.trackingCode}
        serviceTitle={service.title}
        requestId={createdRequest.id}
        userPhone={currentUser.phoneNumber}
        type="request"
        onSuccess={handlePaymentSuccess}
        onCancel={() => setShowPaymentGateway(false)}
      />
    );
  }

  return (
    <div className="app-page request-page rtl-dir text-right animate-fade-in">
      
      {/* Back to details */}
      {step < 5 && (
        <button
          onClick={onBack}
          className="back-link"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به جزئیات خدمت</span>
        </button>
      )}

      <PageHeading eyebrow="ثبت درخواست آنلاین" title={service.title} description="اطلاعات و مدارک را تکمیل کنید؛ پیش از پرداخت، جزئیات درخواست را مرور می‌کنید." />
      {step < 5 && <ol className="request-stepper app-panel" aria-label="مراحل ثبت درخواست">
        {[{ s: 1, label: 'اطلاعات درخواست' }, { s: 2, label: 'بارگذاری مدارک' }, { s: 3, label: 'بازبینی و تأیید' }, { s: 4, label: 'پرداخت' }].map(item => <li key={item.s} className={'request-step' + (step > item.s ? ' request-step-complete' : '')} aria-current={step === item.s ? 'step' : undefined}><span>{step > item.s ? <Check size={16} aria-label="انجام‌شده" /> : formatNumber(item.s)}</span><b>{item.label}</b></li>)}
      </ol>}

      {/* Wizard Step Content panels */}
      <div className="request-content app-panel">
        {stepError && <div ref={errorRef} tabIndex={-1} role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p>{stepError}</p>
          <ul>{step === 1 && safeFormSchema.filter(field => fieldErrors[field.name]).map(field => <li key={field.name}><a className="underline" href={`#request-field-${field.name}`} onClick={event => { event.preventDefault(); document.getElementById(`request-field-${field.name}`)?.focus(); }}>{fieldErrors[field.name]}</a></li>)}
          {step === 2 && safeRequiredDocs.filter(doc => documentErrors[doc]).map((doc) => <li key={doc}>{documentErrors[doc]}</li>)}</ul>
        </div>}
        
        {/* Step 1: Form Inputs */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">مرحله ۱: تکمیل اطلاعات اولیه خدمت</h2>
              <p className="text-xs text-gray-400 mt-1">لطفاً مقادیر و اطلاعات مربوط به خدمت «{service.title}» را با دقت وارد فرمایید.</p>
            </div>

            {hasProfileFields && (
              <fieldset className="rounded-2xl border border-purple-100 bg-purple-50/50 p-4 space-y-3">
                <legend className="px-1 text-sm font-bold text-slate-900">اطلاعات شخصی متقاضی</legend>
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
                  {[
                    { saved: true, label: 'اطلاعات هویتی ذخیره‌شده در پنل کاربری' },
                    { saved: false, label: 'اطلاعات جدید برای این درخواست' },
                  ].map(option => (
                    <label key={String(option.saved)} className="flex min-h-11 items-center gap-2 cursor-pointer text-sm text-slate-800">
                      <input type="radio" name="request-profile-source" checked={useSavedProfile === option.saved}
                        onChange={() => { setUseSavedProfile(option.saved); setFieldErrors({}); }}
                        className="h-4 w-4 accent-[#9c27b0] focus-visible:outline-2 focus-visible:outline-purple-700" />
                      {option.label}
                    </label>
                  ))}
                </div>
                <p role="status" className="text-xs leading-6 text-slate-600">
                  {useSavedProfile
                    ? 'اطلاعات موجود در پروفایل خودکار وارد شده‌اند. برای تغییر آن‌ها در این پرونده، گزینهٔ اطلاعات جدید را انتخاب کنید. فیلدهای خالی را تکمیل کنید.'
                    : 'اطلاعات جدید فقط برای همین درخواست استفاده می‌شوند و پروفایل شما را تغییر نمی‌دهند.'}
                </p>
              </fieldset>
            )}

            <div className="space-y-4 pt-4 border-t border-gray-50">
              {safeFormSchema.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-xl text-xs text-slate-500 text-center">
                  برای این خدمت فیلد تکمیلی خاصی تعریف نشده است. می‌توانید به مرحله بعد بروید.
                </div>
              ) : (
                safeFormSchema.map((field) => (
                  <div key={field.name} className="space-y-1.5">
                    <label htmlFor={`request-field-${field.name}`} className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                      <span>{field.label}</span>
                      {field.required && <span className="text-rose-500 font-bold">*</span>}
                    </label>

                    {field.type === 'iran-plate' ? <IranPlateInput id={`request-field-${field.name}`} value={formData[field.name] || ''} onChange={value => handleInputChange(field.name, value)} invalid={!!fieldErrors[field.name]} describedBy={`request-help-${field.name}`} onBlur={() => validateField(field.name)} /> : field.type === 'textarea' ? (
                      <textarea
                        id={`request-field-${field.name}`}
                        aria-invalid={!!fieldErrors[field.name]}
                        aria-describedby={`request-help-${field.name}`}
                        onBlur={() => validateField(field.name)}
                        disabled={useSavedProfile && Object.hasOwn(profileDefaults, field.name)}
                        value={formData[field.name] || ''}
                        onChange={(e) => handleInputChange(field.name, e.target.value)}
                        placeholder={`محل درج ${field.label}...`}
                        rows={4}
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none p-3.5 rounded-xl text-sm transition-all"
                        required={field.required}
                      />
                    ) : field.type === 'select' ? (
                      <select
                        id={`request-field-${field.name}`}
                        aria-invalid={!!fieldErrors[field.name]}
                        aria-describedby={`request-help-${field.name}`}
                        disabled={useSavedProfile && Object.hasOwn(profileDefaults, field.name)}
                        onBlur={() => validateField(field.name)}
                        value={formData[field.name] || ''}
                        onChange={(e) => handleInputChange(field.name, e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none p-3.5 rounded-xl text-sm transition-all"
                        required={field.required}
                      >
                        <option value="">انتخاب کنید...</option>
                        {field.options?.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={`request-field-${field.name}`}
                        type="text"
                        inputMode={field.digitsOnly ? 'numeric' : field.type === 'number' ? 'decimal' : 'text'}
                        dir={field.digitsOnly || field.type === 'number' ? 'ltr' : undefined}
                        aria-invalid={!!fieldErrors[field.name]}
                        aria-describedby={`request-help-${field.name}`}
                        onBlur={() => validateField(field.name)}
                        disabled={useSavedProfile && Object.hasOwn(profileDefaults, field.name)}
                        value={formData[field.name] || ''}
                        onChange={(e) => handleInputChange(field.name, e.target.value)}
                        placeholder={`مثال: وارد کردن ${field.label}`}
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none p-3.5 rounded-xl text-sm transition-all"
                        required={field.required}
                      />
                    )}
                    <p id={`request-help-${field.name}`} aria-live="polite" className={`min-h-5 text-xs ${fieldErrors[field.name] ? 'text-rose-700' : 'text-slate-600'}`}>
                      {fieldErrors[field.name] || (field.minLength && field.minLength === field.maxLength
                        ? `دقیقاً ${field.minLength} ${field.digitsOnly ? 'رقم' : 'کاراکتر'}`
                        : [field.minLength && `حداقل ${field.minLength} کاراکتر`, field.maxLength && `حداکثر ${field.maxLength} کاراکتر`, field.digitsOnly && 'فقط رقم'].filter(Boolean).join('، '))}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Step 2: Documents upload list */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">مرحله ۲: بارگذاری اسناد و مدارک هویتی</h2>
              <p className="text-xs text-gray-400 mt-1">مدارک زیر جهت انطباق قانونی پرونده با سازمان‌های صادر کننده الزامی است.</p>
            </div>

            <div className="space-y-5 pt-4 border-t border-gray-50">
              {safeRequiredDocs.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-xl text-xs text-slate-500 text-center">
                  این خدمت نیازی به بارگذاری مدارک اولیه ندارد. لطفاً دکمه بعدی را بزنید.
                </div>
              ) : (
                safeRequiredDocs.map((doc, idx) => (
                  <FileUploader
                    key={idx}
                    label={`سند شماره ${idx + 1}`}
                    requiredDocName={doc}
                    initialFile={uploadedFiles.find(file => file.docName === doc)}
                    validationError={documentErrors[doc]}
                    onFileRemoved={() => setUploadedFiles(previous => previous.filter(file => file.docName !== doc))}
                    onFileUploaded={(fileInfo) => handleFileUpload(doc, fileInfo)}
                    onUploadStart={() => setUploadingCount((prev) => prev + 1)}
                    onUploadEnd={() => setUploadingCount((prev) => Math.max(0, prev - 1))}
                  />
                ))
              )}
            </div>
          </div>
        )}

        {/* Step 3: Review Preview */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">مرحله ۳: بازبینی نهایی پیش‌نویس درخواست</h2>
              <p className="text-xs text-gray-400 mt-1">تطابق کامل مدارک و اطلاعات وارده را پیش از پرداخت نهایی و صدور تراکنش بررسی کنید.</p>
            </div>

            <div className="pt-4 border-t border-gray-50 space-y-6">
              {/* Form Info list */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 space-y-3">
                <h3 className="text-xs font-bold text-[#9c27b0] flex items-center gap-1.5 border-b border-purple-100/60 pb-2">
                  <ClipboardList className="w-4 h-4" />
                  <span>اطلاعات وارده فرم</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {safeFormSchema.length === 0 ? (
                    <span className="text-gray-400">اطلاعات فرم اولیه ثبت نشده است.</span>
                  ) : (
                    safeFormSchema.map((field) => (
                      <div key={field.name} className="flex justify-between p-1">
                        <span className="text-gray-400">{field.label}:</span>
                        <span className="font-semibold text-gray-800">{formData[field.name] || 'خالی'}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Uploaded Documents List */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 space-y-3">
                <h3 className="text-xs font-bold text-[#9c27b0] flex items-center gap-1.5 border-b border-purple-100/60 pb-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span>مدارک اسکن شده آپلود شده</span>
                </h3>
                <div className="space-y-2">
                  {uploadedFiles.map((file, idx) => (
                    <div key={idx} className="min-w-0 flex justify-between items-center gap-2 text-xs bg-white p-2.5 rounded-lg border border-gray-100">
                      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                        <span className="max-w-full [overflow-wrap:anywhere] text-[10px] bg-purple-50 text-[#9c27b0] px-2 py-0.5 rounded font-bold border border-purple-100">{file.docName}</span>
                        <span className="min-w-0 flex-1 text-gray-600 truncate" dir="auto" title={file.name}>{file.name}</span>
                      </div>
                      <span className="shrink-0 text-gray-400 font-mono text-[10px]">{file.size}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Details */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
                <label htmlFor="discount-code" className="block text-sm font-bold">کد تخفیف</label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input id="discount-code" dir="ltr" maxLength={40} value={discountCode} disabled={checkingDiscount || isSubmitting || !!createdRequest} onChange={e => { setDiscountCode(e.target.value.toUpperCase()); setDiscountQuote(null); setDiscountMessage(''); }} className="min-w-0 w-full min-h-11 border border-slate-300 rounded-xl px-3" />
                  <button type="button" disabled={checkingDiscount || isSubmitting || !!createdRequest || !discountCode.trim()} onClick={applyDiscount} className="btn-primary min-h-11 px-5 shrink-0">{checkingDiscount ? 'در حال بررسی…' : 'بررسی و اعمال'}</button>
                </div>
                <p role="status" className="min-h-6 text-sm text-slate-600">{discountMessage}</p>
                <p className="text-xs text-slate-500">با صدور فاکتور، یک نوبت استفاده از کد ثبت می‌شود. کد پس از صدور فاکتور قابل تغییر نیست.</p>
                {(discountQuote || createdRequest?.invoice?.discountCode) && <p className="text-sm">مبلغ اولیه: {formatPrice(createdRequest?.invoice?.originalAmount ?? service.price)} · تخفیف: {formatPrice(createdRequest?.invoice?.discountAmount ?? discountQuote?.discountAmount ?? 0)}</p>}
              </div>
              <div className="bg-purple-50/50 p-5 rounded-2xl border border-purple-100/60 flex justify-between items-center text-sm">
                <span className="font-bold text-gray-700">مجموع هزینه پرداخت خدمت:</span>
                <span className="font-black text-[#9c27b0] text-lg">{formatPrice(payableAmount)}</span>
              </div>

              {/* Payment Method Selection */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 space-y-4">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#9c27b0]" />
                  <span>انتخاب شیوه پرداخت</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Option 1: Wallet */}
                  <div
                    onClick={() => setSelectedPaymentMethod('wallet')}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                      selectedPaymentMethod === 'wallet'
                        ? 'border-[#9c27b0] bg-purple-50/40 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                          <Wallet className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-slate-900">کیف پول الکترونیکی</h4>
                          <span className="text-[11px] text-slate-500 font-medium">موجودی: {formatPrice(currentUser.walletBalance || 0)}</span>
                        </div>
                      </div>
                      <input
                        type="radio"
                        name="payMethod"
                        checked={selectedPaymentMethod === 'wallet'}
                        onChange={() => setSelectedPaymentMethod('wallet')}
                        className="accent-[#9c27b0] w-4 h-4 cursor-pointer"
                      />
                    </div>

                    {(currentUser.walletBalance || 0) >= payableAmount ? (
                      <span className="text-[11px] bg-emerald-50 text-emerald-700 font-bold px-2 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>موجودی کافی (پرداخت آنی بدون معطلی)</span>
                      </span>
                    ) : (
                      <span className="text-[11px] bg-amber-50 text-amber-800 font-bold px-2 py-1 rounded-md border border-amber-200">
                        کسری موجودی: {formatPrice(payableAmount - (currentUser.walletBalance || 0))}
                      </span>
                    )}
                  </div>

                  {/* Option 2: Gateway */}
                  <div
                    onClick={() => setSelectedPaymentMethod('gateway')}
                    className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-3 ${
                      selectedPaymentMethod === 'gateway'
                        ? 'border-[#9c27b0] bg-purple-50/40 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-slate-900">درگاه امن زرین‌پال و شاپرک</h4>
                          <span className="text-[11px] text-slate-500 font-medium">کلیه کارت‌های بانکی عضو شتاب</span>
                        </div>
                      </div>
                      <input
                        type="radio"
                        name="payMethod"
                        checked={selectedPaymentMethod === 'gateway'}
                        onChange={() => setSelectedPaymentMethod('gateway')}
                        className="accent-[#9c27b0] w-4 h-4 cursor-pointer"
                      />
                    </div>

                    <span className="text-[11px] bg-amber-50 text-amber-900 font-bold px-2 py-1 rounded-md border border-amber-200 flex items-center justify-between">
                      <span>اتصال مستقیم شاپرک و رمز پویا</span>
                      <span className="text-[10px] text-amber-700 font-mono">ZarinPal v4</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Successful Submission */}
        {step === 5 && createdRequest && (
          <div className="text-center p-4 space-y-6">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center mx-auto border border-emerald-100 animate-bounce">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-black text-gray-900">پرونده با موفقیت ثبت و پرداخت گردید!</h2>
              <p className="text-xs text-gray-400 max-w-sm mx-auto leading-relaxed">
                درخواست شما به کارتابل اپراتور ارجاع گردید و فرآیند قانونی آن شروع شد. فاکتور پرداخت نهایی صادر و وضعیت فعال است.
              </p>
            </div>

            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 max-w-sm mx-auto text-right text-xs space-y-3">
              <div className="flex justify-between">
                <span className="text-gray-400">کد رهگیری امیرانت:</span>
                <span className="font-mono font-bold text-[#9c27b0] text-sm">{createdRequest.trackingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">تلفن پیگیری متقاضی:</span>
                <span dir="ltr" className="font-mono font-semibold text-gray-700 inline-block" style={{ unicodeBidi: 'isolate' }}>
                  {formatPhoneNumber(currentUser.phoneNumber)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">نوع خدمت:</span>
                <span className="font-semibold text-gray-700">{service.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">وضعیت در کارتابل:</span>
                <span className="text-yellow-600 font-bold bg-yellow-50 px-2 py-0.5 rounded border border-yellow-100">در حال بررسی اولیه مدارک</span>
              </div>
            </div>

            <button
              onClick={onFinish}
              className="px-8 py-3 bg-[#9c27b0] hover:bg-purple-800 text-white text-xs font-bold rounded-xl shadow-lg shadow-purple-900/15 transition-colors"
            >
              مشاهده وضعیت در کارتابل من
            </button>
          </div>
        )}

        {/* Action Button Navigation Footer */}
        {step < 5 && (
          <div className="request-actions flex justify-between items-center mt-8 pt-6 border-t border-gray-100">
            {step > 1 ? (
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800 font-bold transition-all"
              >
                <ArrowRight className="w-4 h-4" />
                <span>مرحله قبل</span>
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={step === 2 && uploadingCount > 0}
                className={`inline-flex items-center gap-1.5 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md transition-all ${
                  step === 2 && uploadingCount > 0
                    ? 'bg-purple-300 cursor-wait'
                    : 'bg-[#9c27b0] hover:bg-purple-800 shadow-purple-900/10 cursor-pointer'
                }`}
              >
                {step === 2 && uploadingCount > 0 ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>در حال بارگذاری مدارک...</span>
                  </>
                ) : (
                  <>
                    <span>مرحله بعد</span>
                    <ArrowLeft className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : step === 3 ? (
              <button
                type="button"
                onClick={handleCreateRequest}
                disabled={isSubmitting || (selectedPaymentMethod === 'wallet' && !hasSufficientWallet)}
                className={`inline-flex items-center gap-2 text-white px-6 py-3 rounded-xl text-xs font-bold shadow-lg transition-all ${
                  selectedPaymentMethod === 'wallet' && !hasSufficientWallet
                    ? 'bg-slate-400 cursor-not-allowed'
                    : 'bg-[#9c27b0] hover:bg-purple-800 shadow-purple-900/15 cursor-pointer'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>در حال پردازش درخواست...</span>
                  </>
                ) : selectedPaymentMethod === 'wallet' ? (
                  <>
                    <Wallet className="w-4.5 h-4.5" />
                    <span>
                      {hasSufficientWallet
                        ? `پرداخت آنی از موجودی کیف پول (${formatPrice(payableAmount)})`
                        : 'موجودی کیف پول ناکافی است (درگاه بانکی را انتخاب کنید)'}
                    </span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4.5 h-4.5" />
                    <span>تایید فاکتور و اتصال به درگاه پرداخت</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        )}

      </div>
    </div>
  );
}
