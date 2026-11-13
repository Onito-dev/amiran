import React, { useState } from 'react';
import { ServiceRequest, UploadedFile } from '../types';
import { apiFetch } from '../utils/api';
import FileUploader from './FileUploader';

type FileInfo = { name: string; url: string; fileType: string; size: string };

export default function RequestDocuments({ request, onSaved, replaceDocument, title }: {
  request: ServiceRequest;
  onSaved: (request: Partial<ServiceRequest>) => void;
  replaceDocument?: UploadedFile;
  title?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [staged, setStaged] = useState<FileInfo | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploadKey, setUploadKey] = useState(0);
  const editable = ['pending', 'waiting_for_documents', 'under_review', 'in_progress'].includes(request.status);

  const save = async (file: FileInfo) => {
    setBusy(true);
    setError('');
    setSuccess('');
    setStaged(file);
    try {
      const res = await apiFetch(`/api/v1/requests/${request.id}/documents`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documents: [{ ...file, docName: replaceDocument?.docName || title, replaceDocumentId: replaceDocument?.id }] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ثبت مدرک انجام نشد. دوباره تلاش کنید.');
      onSaved({ documents: data.request.documents, timeline: data.request.timeline,
        status: data.request.status, currentStep: data.request.currentStep,
        updated_at: data.request.updatedAt });
      setStaged(null);
      setExpanded(false);
      setUploadKey(key => key + 1);
      setSuccess('مدرک با موفقیت ثبت شد و برای بررسی کارشناس در دسترس است.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  };

  if (!editable) return <p className="text-sm text-slate-600">بارگذاری و اصلاح مدارک برای این پرونده بسته شده است.</p>;

  if (replaceDocument && !expanded) return <button type="button" onClick={() => setExpanded(true)} className="min-h-11 rounded-xl border border-purple-300 bg-white px-4 text-sm font-bold text-purple-800">بارگذاری نسخه اصلاح‌شده</button>;

  return <div className="space-y-4 border-t border-slate-200 pt-4" aria-busy={busy}>
    <h4 className="font-bold text-sm text-slate-900">{replaceDocument ? `اصلاح ${title || 'مدرک'}` : 'افزودن مدرک تکمیلی'}</h4>
    {request.status === 'waiting_for_documents' && <p className="text-sm text-amber-800">توضیحات کارشناس را بررسی کنید و مدارک ناقص را جایگزین یا تکمیل کنید.</p>}
    <fieldset disabled={busy || !!staged} className="space-y-3 min-w-0 disabled:opacity-60">
      <FileUploader key={uploadKey} label={replaceDocument ? 'انتخاب نسخه اصلاح‌شده' : 'انتخاب مدرک جدید'} requiredDocName={title || 'مدرک تکمیلی'}
        onUploadStart={() => { setBusy(true); setError(''); setSuccess(''); }}
        onUploadEnd={() => setBusy(false)} onFileUploaded={save} />
    </fieldset>
    {replaceDocument && !busy && !staged && <button type="button" onClick={() => setExpanded(false)} className="min-h-11 px-3 text-sm text-slate-600">انصراف از اصلاح</button>}
    {busy && <p role="status" className="text-sm text-purple-800">در حال بارگذاری و ثبت مدرک…</p>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {staged && !busy && <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => save(staged)} className="min-h-11 rounded-xl bg-purple-700 px-4 text-sm font-bold text-white">تلاش مجدد برای ثبت مدرک</button>
      <button type="button" onClick={() => { setStaged(null); setError(''); setUploadKey(key => key + 1); }} className="min-h-11 px-4 text-sm text-slate-700">انتخاب فایل دیگر</button>
    </div>}
    {success && <p role="status" className="text-sm text-emerald-800">{success}</p>}
  </div>;
}
