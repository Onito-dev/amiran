import React, { useState } from 'react';
import { Service, ServiceRequest, DynamicFormField } from '../types.js';
import { Plus, Trash, Edit2, TrendingUp, DollarSign, FileText, Settings, Users, ClipboardList, CheckSquare, Layers, HelpCircle, Save } from 'lucide-react';
import { formatPrice, formatNumber } from '../utils/jalali.js';

interface DashboardAdminProps {
  services: Service[];
  requests: ServiceRequest[];
  categories: string[];
  onAddService: (service: any) => void;
  onEditService: (id: string, service: any) => void;
  onDeleteService: (id: string) => void;
}

export default function DashboardAdmin({ services, requests, categories, onAddService, onEditService, onDeleteService }: DashboardAdminProps) {
  const [activeMenu, setActiveMenu] = useState<'stats' | 'services' | 'categories'>('stats');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Service Creator state
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState(categories[0] || 'خدمات عمومی');
  const [estCompletionDays, setEstCompletionDays] = useState('3');
  const [requiredDocsText, setRequiredDocsText] = useState(''); // comma separated
  const [formSchema, setFormSchema] = useState<DynamicFormField[]>([
    { name: 'nationalCode', label: 'کد ملی ۱۰ رقمی', type: 'text', required: true }
  ]);

  // Statistics summaries
  const totalRevenue = requests
    .filter(r => r.invoice?.status === 'paid')
    .reduce((sum, r) => sum + (r.invoice?.amount || 0), 0);
  
  const totalRequestsCount = requests.length;
  const completedRequestsCount = requests.filter(r => r.status === 'completed').length;
  const pendingRequestsCount = requests.filter(r => r.status === 'under_review' || r.status === 'in_progress').length;
  const unpaidRevenue = requests
    .filter(r => r.invoice?.status === 'unpaid')
    .reduce((sum, r) => sum + (r.invoice?.amount || 0), 0);

  // Live status distribution — computed from the real cases, never hardcoded.
  const STATUS_ROWS: { key: ServiceRequest['status']; label: string; bar: string }[] = [
    { key: 'pending', label: 'در انتظار بررسی', bar: 'bg-slate-400' },
    { key: 'waiting_for_documents', label: 'نیازمند اصلاح مدارک', bar: 'bg-amber-500' },
    { key: 'under_review', label: 'در حال بررسی کارشناسی', bar: 'bg-blue-500' },
    { key: 'in_progress', label: 'در حال انجام', bar: 'bg-purple-600' },
    { key: 'completed', label: 'تکمیل‌شده', bar: 'bg-emerald-500' },
    { key: 'rejected', label: 'رد‌شده', bar: 'bg-rose-500' },
    { key: 'cancelled', label: 'لغو‌شده', bar: 'bg-slate-300' },
  ];
  const statusBreakdown = STATUS_ROWS.map((row) => ({
    ...row,
    count: requests.filter((r) => r.status === row.key).length,
  }));
  const maxStatusCount = Math.max(1, ...statusBreakdown.map((s) => s.count));

  const handleAddField = () => {
    setFormSchema((prev) => [
      ...prev,
      { name: `custom_${Math.random().toString(36).substr(2, 5)}`, label: 'فیلد جدید سفارشی', type: 'text', required: true }
    ]);
  };

  const handleRemoveField = (idx: number) => {
    setFormSchema((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFieldChange = (idx: number, key: keyof DynamicFormField, value: any) => {
    setFormSchema((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [key]: value };
      return updated;
    });
  };

  const handleOpenEdit = (service: Service) => {
    setEditingServiceId(service.id);
    setTitle(service.title);
    setDescription(service.description);
    setPrice(service.price.toString());
    setCategory(service.category);
    setEstCompletionDays(service.estCompletionDays.toString());
    setRequiredDocsText(service.requiredDocuments.join(', '));
    setFormSchema(service.formSchema);
    setShowServiceForm(true);
  };

  const handleOpenAdd = () => {
    setEditingServiceId(null);
    setTitle('');
    setDescription('');
    setPrice('');
    setCategory(categories[0] || 'خدمات عمومی');
    setEstCompletionDays('3');
    setRequiredDocsText('');
    setFormSchema([{ name: 'nationalCode', label: 'کد ملی ۱۰ رقمی', type: 'text', required: true }]);
    setShowServiceForm(true);
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !price || !description) {
      setFeedback({ type: 'error', text: 'لطفاً عنوان، توضیحات و تعرفه خدمت را کامل کنید.' });
      return;
    }

    const docsList = requiredDocsText
      .split(',')
      .map((d) => d.trim())
      .filter((d) => d.length > 0);

    const payload = {
      title,
      description,
      price: Number(price),
      category,
      estCompletionDays: Number(estCompletionDays),
      requiredDocuments: docsList.length > 0 ? docsList : ["کارت ملی هوشمند"],
      formSchema,
      icon: "Briefcase"
    };

    if (editingServiceId) {
      onEditService(editingServiceId, payload);
      setFeedback({ type: 'success', text: 'تغییرات خدمت ذخیره و کاتالوگ بروزرسانی شد.' });
    } else {
      onAddService(payload);
      setFeedback({ type: 'success', text: 'خدمت جدید با موفقیت به کاتالوگ اضافه شد.' });
    }

    setShowServiceForm(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 rtl-dir text-right animate-fade-in">
      
      {/* Upper Navigation Sidebar tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Navigation Sidebar */}
        <div className="lg:col-span-3 space-y-4">
          <div className="sleek-card p-5 space-y-2">
            <h3 className="text-[10px] font-black text-slate-400 px-3 pb-2 border-b border-slate-100 uppercase">کنترل پنل مدیریت</h3>
            
            {[
              { id: 'stats', label: "آمارهای کلیدی مال و فنی", icon: <TrendingUp className="w-4 h-4" /> },
              { id: 'services', label: "مدیریت خدمات و فرم‌ها", icon: <Settings className="w-4 h-4" /> }
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => { setActiveMenu(item.id as any); setShowServiceForm(false); }}
                className={`w-full px-4 py-3 text-xs font-bold rounded-xl flex items-center gap-2.5 transition-all cursor-pointer
                  ${activeMenu === item.id && !showServiceForm
                    ? 'bg-[#9c27b0] text-white shadow-sm' 
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }
                `}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="bg-slate-950 text-white p-5 rounded-xl border border-slate-900 space-y-2 text-center shadow-md">
            <p className="text-[10px] text-slate-400">سامانه متصل به بانک مرکزی و ثبت احوال</p>
            <p className="text-xs font-black text-emerald-400">● وضعیت شبکه: متصل و پایدار</p>
          </div>
        </div>

        {/* Content Panel */}
        <div className="lg:col-span-9 space-y-6">

          {/* Action feedback (replaces blocking browser alerts) */}
          {feedback && (
            <div
              className={`rounded-2xl border p-3.5 text-xs font-bold flex items-center justify-between gap-3 animate-fade-in ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-[11px] underline shrink-0 cursor-pointer"
              >
                بستن
              </button>
            </div>
          )}

          {/* Service Editor Form Modal-like inline layout */}
          {showServiceForm ? (
            <div className="sleek-card p-6 sm:p-8 space-y-6">
              <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  {editingServiceId ? 'ویرایش اطلاعات خدمت اداری' : 'افزودن خدمت جدید به امیرانت'}
                </h2>
                <button
                  onClick={() => setShowServiceForm(false)}
                  className="text-xs text-rose-500 hover:underline font-bold"
                >
                  انصراف
                </button>
              </div>

              <form onSubmit={handleSaveService} className="space-y-6">
                
                {/* Basic Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600">عنوان خدمت:</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="مثال: ثبت نام جواز تأسیس صنایع"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600">دسته بندی خدمت:</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">توضیحات معرفی خدمت:</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="توضیحاتی جامع در مورد مراحل قانونی خدمت بنویسید..."
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600">تعرفه خدمات به تومان:</label>
                    <input
                      type="number"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="مثال: ۵۰۰۰۰۰"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-gray-600">مدت زمان تخمینی انجام (روز کاری):</label>
                    <input
                      type="number"
                      value={estCompletionDays}
                      onChange={(e) => setEstCompletionDays(e.target.value)}
                      placeholder="مثال: ۵"
                      className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                      required
                    />
                  </div>
                </div>

                {/* Required Documents Comma-separated list */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">مدارک الزامی کاربر (جداکننده با کاما انگلیسی):</label>
                  <input
                    type="text"
                    value={requiredDocsText}
                    onChange={(e) => setRequiredDocsText(e.target.value)}
                    placeholder="کارت ملی متقاضی, شناسنامه مالک, تصویر فیش پرداخت..."
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                  />
                </div>

                {/* Dynamic Form Creator Fields Builder */}
                <div className="space-y-4 border-t border-gray-50 pt-6">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                      <ClipboardList className="w-4 h-4 text-[#9c27b0]" />
                      <span>فیلدهای داینامیک فرم سفارش اولیه</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleAddField}
                      className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-[#9c27b0] text-[10px] font-bold rounded-lg border border-purple-100"
                    >
                      + افزودن فیلد جدید به فرم
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formSchema.map((field, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-slate-50 p-3 rounded-xl border border-slate-100/80 text-xs">
                        {/* Name key */}
                        <div className="col-span-3">
                          <input
                            type="text"
                            placeholder="شناسه انگلیسی فیلد"
                            value={field.name}
                            onChange={(e) => handleFieldChange(idx, 'name', e.target.value)}
                            className="w-full bg-white border border-gray-200 outline-none px-2.5 py-1.5 rounded-lg font-mono text-[10px]"
                          />
                        </div>

                        {/* Label */}
                        <div className="col-span-3">
                          <input
                            type="text"
                            placeholder="برچسب فارسی فیلد"
                            value={field.label}
                            onChange={(e) => handleFieldChange(idx, 'label', e.target.value)}
                            className="w-full bg-white border border-gray-200 outline-none px-2.5 py-1.5 rounded-lg"
                          />
                        </div>

                        {/* Type */}
                        <div className="col-span-3">
                          <select
                            value={field.type}
                            onChange={(e) => handleFieldChange(idx, 'type', e.target.value)}
                            className="w-full bg-white border border-gray-200 outline-none px-2.5 py-1.5 rounded-lg text-[10px]"
                          >
                            <option value="text">ورودی متن کوتاه</option>
                            <option value="number">ورودی عدد</option>
                            <option value="textarea">ورودی متن بزرگ</option>
                            <option value="select">لیست بازشو (Select)</option>
                          </select>
                        </div>

                        {/* Required toggle */}
                        <div className="col-span-2 flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) => handleFieldChange(idx, 'required', e.target.checked)}
                            id={`req-${idx}`}
                          />
                          <label htmlFor={`req-${idx}`} className="text-[10px] font-semibold text-gray-500">اجباری</label>
                        </div>

                        {/* Remove button */}
                        <div className="col-span-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveField(idx)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                          >
                            <Trash className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Save button */}
                <button
                  type="submit"
                  className="w-full bg-[#9c27b0] hover:bg-purple-800 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-purple-900/15 text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>ذخیره نهایی تغییرات و بروزرسانی کاتالوگ خدمات</span>
                </button>

              </form>
            </div>
          ) : activeMenu === 'stats' ? (
            /* Stats Analytics Panel */
            <div className="space-y-6 animate-fade-in">
              {/* Cards Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="sleek-card p-5 text-right space-y-1">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center border border-emerald-100">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <p className="text-[10px] text-gray-400 pt-1.5">درآمد ناخالص وصولی:</p>
                  <p className="text-base font-bold text-gray-900">{formatPrice(totalRevenue)}</p>
                </div>

                <div className="sleek-card p-5 text-right space-y-1">
                  <div className="w-8 h-8 rounded-lg bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100">
                    <FileText className="w-4 h-4" />
                  </div>
                  <p className="text-[10px] text-gray-400 pt-1.5">کل درخواست‌های دریافتی:</p>
                  <p className="text-base font-bold text-gray-900">{formatNumber(totalRequestsCount)} پرونده</p>
                </div>

                <div className="sleek-card p-5 text-right space-y-1">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center border border-emerald-100">
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <p className="text-[10px] text-gray-400 pt-1.5">خدمات انجام شده موفق:</p>
                  <p className="text-base font-bold text-gray-900">{formatNumber(completedRequestsCount)} مورد</p>
                </div>

                <div className="sleek-card p-5 text-right space-y-1">
                  <div className="w-8 h-8 rounded-lg bg-yellow-50 text-yellow-500 flex items-center justify-center border border-yellow-100">
                    <Users className="w-4 h-4" />
                  </div>
                  <p className="text-[10px] text-gray-400 pt-1.5">در دست اقدام فعال:</p>
                  <p className="text-base font-bold text-gray-900">{formatNumber(pendingRequestsCount)} پرونده</p>
                </div>
              </div>

              {/* Real status distribution of every case in the system (no demo data) */}
              <div className="sleek-card p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800">وضعیت لحظه‌ای پرونده‌های سامانه</h3>
                    <p className="text-xs text-gray-400 mt-1">
                      توزیع {formatNumber(totalRequestsCount)} پرونده ثبت‌شده بر اساس وضعیت جاری کارتابل.
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="text-[10px] text-gray-400 block">مطالبات وصول‌نشده:</span>
                    <span className="text-xs font-black text-amber-700 font-mono">{formatPrice(unpaidRevenue)}</span>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  {statusBreakdown.map((row) => (
                    <div key={row.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className={row.count > 0 ? 'text-slate-800' : 'text-slate-400'}>{row.label}</span>
                        <span className="font-mono text-slate-500">{formatNumber(row.count)} پرونده</span>
                      </div>
                      <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${row.bar}`}
                          style={{ width: `${(row.count / maxStatusCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {totalRequestsCount === 0 && (
                  <div className="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
                    <p className="text-xs font-black text-slate-700">هنوز پرونده‌ای ثبت نشده است</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      به‌محض ثبت اولین درخواست توسط متقاضیان، آمار و نمودارهای این بخش به‌صورت زنده به‌روزرسانی می‌شود.
                    </p>
                  </div>
                )}
              </div>

            </div>
          ) : (
            /* Services management catalog */
            <div className="sleek-card p-6 space-y-6">
              <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-xs font-bold text-slate-800">مدیریت مستقیم خدمات و الگوهای فرم</h3>
                  <p className="text-[11px] text-slate-400 mt-1">تغییر تعرفه قیمتی، افزودن مدارک اجباری و ویرایش فیلدهای فرم الکترونیکی کاتالوگ امیرانت.</p>
                </div>
                <button
                  onClick={handleOpenAdd}
                  className="px-4 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl text-xs font-bold shadow-md shadow-purple-900/10 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>افزودن خدمت جدید</span>
                </button>
              </div>

              {/* List table */}
              <div className="space-y-3">
                {services.map((service) => (
                  <div key={service.id} className="p-4 border border-slate-100 rounded-xl flex justify-between items-center bg-slate-50/50 hover:bg-white hover:shadow-sm transition-all text-xs">
                    <div>
                      <h4 className="font-bold text-slate-900">{service.title}</h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">{service.category} • {service.estCompletionDays} روز کاری</p>
                    </div>

                    <div className="flex items-center gap-6">
                      <span className="font-bold text-[#9c27b0]">{formatPrice(service.price)}</span>
                      
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(service)}
                          className="p-2 bg-white hover:bg-purple-50 border border-slate-200 text-slate-500 hover:text-[#9c27b0] rounded-xl transition-all cursor-pointer"
                          title="ویرایش خدمت"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm("آیا مایل به حذف این خدمت هستید؟")) {
                              onDeleteService(service.id);
                            }
                          }}
                          className="p-2 bg-white hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 rounded-xl transition-all cursor-pointer"
                          title="حذف خدمت"
                        >
                          <Trash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

            </div>
          )}

        </div>

      </div>

    </div>
  );
}
