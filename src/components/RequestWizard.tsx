import React, { useState } from 'react';
import { Service, User } from '../types.js';
import FileUploader from './FileUploader.js';
import PaymentGateway from './PaymentGateway.js';
import { Check, ArrowLeft, ArrowRight, ShieldCheck, ClipboardList, CreditCard, CheckCircle2, RefreshCw, Wallet } from 'lucide-react';
import { formatPrice, formatPhoneNumber } from '../utils/jalali.js';
import { apiFetch } from '../utils/api.js';

interface RequestWizardProps {
  service: Service;
  currentUser: User;
  onBack: () => void;
  onFinish: () => void;
}

export default function RequestWizard({ service, currentUser, onBack, onFinish }: RequestWizardProps) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [uploadedFiles, setUploadedFiles] = useState<{ docName: string; name: string; url: string; fileType: string; size: string }[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdRequest, setCreatedRequest] = useState<any>(null);
  const [showPaymentGateway, setShowPaymentGateway] = useState(false);


  const hasSufficientWallet = (currentUser.walletBalance || 0) >= service.price;
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'wallet' | 'gateway'>(
    hasSufficientWallet ? 'wallet' : 'gateway'
  );

  const safeFormSchema = Array.isArray(service.formSchema) ? service.formSchema : [];
  const safeRequiredDocs = Array.isArray(service.requiredDocuments) ? service.requiredDocuments : [];

  const handleInputChange = (fieldName: string, value: string) => {
    setFormData({ ...formData, [fieldName]: value });
  };

  const handleFileUpload = (docName: string, fileInfo: { name: string; url: string; fileType: string; size: string; fileId?: string }) => {
    // Add file or replace if exists (real server-side file id lives in the URL)
    setUploadedFiles((prev) => {
      const filtered = prev.filter((f) => f.docName !== docName);
      return [...filtered, { docName, ...fileInfo }];
    });
  };

  const validateStep1 = () => {
    for (const field of safeFormSchema) {
      if (field.required && !formData[field.name]) {
        alert(`لطفاً فیلد «${field.label}» را پر کنید.`);
        return false;
      }
    }
    return true;
  };

  const validateStep2 = () => {
    if (uploadingCount > 0) {
      alert("مدارک در حال بارگذاری هستند، لطفاً تا اتمام آپلود فایل‌ها چند لحظه صبر نمایید.");
      return false;
    }
    if (safeRequiredDocs.length > 0 && uploadedFiles.length < safeRequiredDocs.length) {
      alert("لطفاً تمامی مدارک الزامی ذکر شده را بارگذاری نمایید.");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (step === 1) {
      if (validateStep1()) setStep(2);
    } else if (step === 2) {
      if (validateStep2()) setStep(3);
    }
  };

  const handlePrev = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleCreateRequest = async () => {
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
            invoiceAmount: service.price
          })
        });
        const data = await response.json();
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
      if (selectedPaymentMethod === 'wallet') {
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
        amount={service.price}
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
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 rtl-dir text-right space-y-8 animate-fade-in">
      
      {/* Back to details */}
      {step < 5 && (
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600 font-bold transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          <span>انصراف و لغو پرونده</span>
        </button>
      )}

      {/* Progress Stepper Header */}
      {step < 5 && (
        <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between">
          {[
            { s: 1, label: "اطلاعات فرم" },
            { s: 2, label: "بارگذاری اسناد" },
            { s: 3, label: "بازبینی نهایی" },
            { s: 4, label: "پرداخت آنلاین" }
          ].map((item) => (
            <div key={item.s} className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center border transition-all
                ${step === item.s 
                  ? 'bg-[#9c27b0] text-white border-[#9c27b0] ring-4 ring-purple-50' 
                  : step > item.s 
                    ? 'bg-purple-50 text-[#9c27b0] border-purple-200' 
                    : 'bg-white text-gray-400 border-gray-200'
                }
              `}>
                {step > item.s ? <Check className="w-4 h-4" /> : item.s}
              </div>
              <span className={`text-xs font-bold ${step === item.s ? 'text-gray-900' : 'text-gray-400'}`}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Wizard Step Content panels */}
      <div className="bg-white rounded-3xl border border-gray-100 shadow-md p-6 sm:p-8">
        
        {/* Step 1: Form Inputs */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-900">مرحله ۱: تکمیل اطلاعات اولیه خدمت</h2>
              <p className="text-xs text-gray-400 mt-1">لطفاً مقادیر و اطلاعات مربوط به خدمت «{service.title}» را با دقت وارد فرمایید.</p>
            </div>

            <div className="space-y-4 pt-4 border-t border-gray-50">
              {safeFormSchema.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-xl text-xs text-slate-500 text-center">
                  برای این خدمت فیلد تکمیلی خاصی تعریف نشده است. می‌توانید به مرحله بعد بروید.
                </div>
              ) : (
                safeFormSchema.map((field) => (
                  <div key={field.name} className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-700 flex items-center gap-1">
                      <span>{field.label}</span>
                      {field.required && <span className="text-rose-500 font-bold">*</span>}
                    </label>

                    {field.type === 'textarea' ? (
                      <textarea
                        value={formData[field.name] || ''}
                        onChange={(e) => handleInputChange(field.name, e.target.value)}
                        placeholder={`محل درج ${field.label}...`}
                        rows={4}
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none p-3.5 rounded-xl text-sm transition-all"
                        required={field.required}
                      />
                    ) : field.type === 'select' ? (
                      <select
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
                        type={field.type === 'number' ? 'number' : 'text'}
                        value={formData[field.name] || ''}
                        onChange={(e) => handleInputChange(field.name, e.target.value)}
                        placeholder={`مثال: وارد کردن ${field.label}`}
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white outline-none p-3.5 rounded-xl text-sm transition-all"
                        required={field.required}
                      />
                    )}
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
                    <div key={idx} className="flex justify-between items-center text-xs bg-white p-2.5 rounded-lg border border-gray-100">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] bg-purple-50 text-[#9c27b0] px-2 py-0.5 rounded font-bold border border-purple-100">{file.docName}</span>
                        <span className="text-gray-600 max-w-[200px] truncate" dir="ltr">{file.name}</span>
                      </div>
                      <span className="text-gray-400 font-mono text-[10px]">{file.size}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Details */}
              <div className="bg-purple-50/50 p-5 rounded-2xl border border-purple-100/60 flex justify-between items-center text-sm">
                <span className="font-bold text-gray-700">مجموع هزینه پرداخت خدمت:</span>
                <span className="font-black text-[#9c27b0] text-lg">{formatPrice(service.price)}</span>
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

                    {(currentUser.walletBalance || 0) >= service.price ? (
                      <span className="text-[11px] bg-emerald-50 text-emerald-700 font-bold px-2 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>موجودی کافی (پرداخت آنی بدون معطلی)</span>
                      </span>
                    ) : (
                      <span className="text-[11px] bg-amber-50 text-amber-800 font-bold px-2 py-1 rounded-md border border-amber-200">
                        کسری موجودی: {formatPrice(service.price - (currentUser.walletBalance || 0))}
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
          <div className="flex justify-between items-center mt-8 pt-6 border-t border-gray-100">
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
                        ? `پرداخت آنی از موجودی کیف پول (${formatPrice(service.price)})`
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
