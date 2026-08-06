import React, { useState } from 'react';
import { Service, User } from '../types.js';
import FileUploader from './FileUploader.js';
import PaymentGateway from './PaymentGateway.js';
import { Check, ArrowLeft, ArrowRight, ShieldCheck, ClipboardList, CreditCard, CheckCircle2, RefreshCw } from 'lucide-react';
import { formatPrice } from '../utils/jalali.js';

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdRequest, setCreatedRequest] = useState<any>(null);
  const [showPaymentGateway, setShowPaymentGateway] = useState(false);

  const handleInputChange = (fieldName: string, value: string) => {
    setFormData({ ...formData, [fieldName]: value });
  };

  const handleFileUpload = (docName: string, fileInfo: { name: string; url: string; fileType: string; size: string }) => {
    // Add file or replace if exists
    setUploadedFiles((prev) => {
      const filtered = prev.filter((f) => f.docName !== docName);
      return [...filtered, { docName, ...fileInfo }];
    });
  };

  const validateStep1 = () => {
    for (const field of service.formSchema) {
      if (field.required && !formData[field.name]) {
        alert(`لطفاً فیلد «${field.label}» را پر کنید.`);
        return false;
      }
    }
    return true;
  };

  const validateStep2 = () => {
    if (uploadedFiles.length < service.requiredDocuments.length) {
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
    setIsSubmitting(true);
    try {
      // Step 1: Create request as pending/unpaid
      const response = await fetch('/api/v1/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: service.id,
          customerId: currentUser.id,
          formData,
          invoiceAmount: service.price
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);

      // Step 2: Upload files
      const uploadResponse = await fetch(`/api/v1/requests/${data.request.id}/documents`, {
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
      if (!uploadResponse.ok) throw new Error(uploadData.error);

      setCreatedRequest(uploadData.request);
      setShowPaymentGateway(true);
    } catch (err: any) {
      alert(err.message || "خطایی رخ داد");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentSuccess = async () => {
    if (!createdRequest) return;
    try {
      const response = await fetch(`/api/v1/requests/${createdRequest.id}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      if (response.ok) {
        setCreatedRequest(data.request);
        setShowPaymentGateway(false);
        setStep(5); // Proceed to success step!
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
              {service.formSchema.map((field) => (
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
              ))}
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
              {service.requiredDocuments.map((doc, idx) => (
                <FileUploader
                  key={idx}
                  label={`سند شماره ${idx + 1}`}
                  requiredDocName={doc}
                  onFileUploaded={(fileInfo) => handleFileUpload(doc, fileInfo)}
                />
              ))}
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
                  {service.formSchema.map((field) => (
                    <div key={field.name} className="flex justify-between p-1">
                      <span className="text-gray-400">{field.label}:</span>
                      <span className="font-semibold text-gray-800">{formData[field.name] || 'خالی'}</span>
                    </div>
                  ))}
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
                <span className="text-gray-400">کد رهگیری امیران:</span>
                <span className="font-mono font-bold text-[#9c27b0] text-sm">{createdRequest.trackingCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">تلفن پیگیری متقاضی:</span>
                <span className="font-mono font-semibold text-gray-700">{currentUser.phoneNumber}</span>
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
                className="inline-flex items-center gap-1 bg-[#9c27b0] hover:bg-purple-800 text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-purple-900/10 transition-all"
              >
                <span>مرحله بعد</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : step === 3 ? (
              <button
                type="button"
                onClick={handleCreateRequest}
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 bg-[#9c27b0] hover:bg-purple-800 text-white px-6 py-3 rounded-xl text-xs font-bold shadow-lg shadow-purple-900/15 transition-all"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>در حال ایجاد فاکتور...</span>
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
