import React, { useState, useRef, useEffect, useId } from 'react';
import { Upload, FileText, CheckCircle, AlertCircle, X, Image as ImageIcon, Archive } from 'lucide-react';
import { getToken } from '../utils/api.js';

interface UploadedFileInfo {
  name: string;
  url: string;
  fileType: string;
  size: string;
}

interface FileUploaderProps {
  label: string;
  requiredDocName: string;
  onFileUploaded: (file: UploadedFileInfo) => void;
  onUploadStart?: () => void;
  onUploadEnd?: (success: boolean) => void;
  onFileRemoved?: () => void;
  initialFile?: UploadedFileInfo;
  validationError?: string;
  allowedTypes?: string[]; // e.g. ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'zip']
  key?: React.Key;
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export default function FileUploader({
  label,
  requiredDocName,
  onFileUploaded,
  onUploadStart,
  onUploadEnd,
  onFileRemoved,
  initialFile,
  validationError,
  allowedTypes = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'zip']
}: FileUploaderProps) {
  const [dragActive, setDragActive] = useState(false);
  const inputId = useId();
  const [uploadProgress, setUploadProgress] = useState<number | null>(initialFile ? 100 : null);
  const [fileDetails, setFileDetails] = useState<{ name: string; size: string; type: string } | null>(initialFile ? { name: initialFile.name, size: initialFile.size, type: initialFile.fileType } : null);
  const [error, setError] = useState<string | null>(null);
  const pendingFileRef = useRef<File | null>(null);
  const activeRequestRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => () => {
    const request = activeRequestRef.current;
    activeRequestRef.current = null;
    request?.abort();
    if (request) onUploadEnd?.(false);
  }, []);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const uploadFile = (file: File) => {
    if (activeRequestRef.current) return;
    setError(null);
    const extension = file.name.split('.').pop()?.toLowerCase() || '';

    if (!allowedTypes.includes(extension)) {
      setError(`فرمت فایل نامعتبر است. فرمت‌های مجاز: ${allowedTypes.join(', ')}`);
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setError("حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.");
      return;
    }

    if (file.size === 0) {
      setError('عکس دریافت‌شده خالی است. لطفاً عکس را دوباره انتخاب کنید.');
      return;
    }

    pendingFileRef.current = file;
    const sizeInMB = (file.size / (1024 * 1024)).toFixed(1) + ' MB';
    setFileDetails({ name: file.name, size: sizeInMB, type: file.type });
    setUploadProgress(0);
    onUploadStart?.();

    // Real upload via XHR so we get native progress events
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentName', requiredDocName);

    const xhr = new XMLHttpRequest();
    activeRequestRef.current = xhr;
    xhr.open('POST', '/api/v1/uploads');
    xhr.timeout = 120000;
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
      }
    };

    const fail = (message: string) => {
      if (activeRequestRef.current !== xhr) return;
      activeRequestRef.current = null;
      setUploadProgress(null);
      onUploadEnd?.(false);
      setError(message);
    };

    xhr.onload = () => {
      if (activeRequestRef.current !== xhr) return;
      let data;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        fail('پاسخ نامعتبر از سرور هنگام بارگذاری فایل. دوباره تلاش کنید.');
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.success && data.url) {
        activeRequestRef.current = null;
        pendingFileRef.current = null;
        setUploadProgress(100);
        onUploadEnd?.(true);
        onFileUploaded({
          name: data.fileName || file.name,
          url: data.url,
          fileType: data.mimeType || file.type,
          size: data.size || sizeInMB,
        });
      } else {
        fail(data?.error || 'خطا در بارگذاری فایل. لطفاً مجدداً تلاش کنید.');
      }
    };

    xhr.onerror = () => fail('ارتباط با سرور هنگام بارگذاری فایل برقرار نشد. دوباره تلاش کنید.');
    xhr.ontimeout = () => fail('زمان بارگذاری فایل تمام شد. دوباره تلاش کنید.');
    xhr.onabort = () => fail('بارگذاری فایل متوقف شد. دوباره تلاش کنید.');

    try {
      xhr.send(formData);
    } catch {
      fail('ارسال فایل انجام نشد. دوباره تلاش کنید.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) uploadFile(file);
  };

  const removeFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    const request = activeRequestRef.current;
    activeRequestRef.current = null;
    request?.abort();
    pendingFileRef.current = null;
    setFileDetails(null);
    setUploadProgress(null);
    setError(null);
    onFileRemoved?.();
    if (request) onUploadEnd?.(false);
  };


  const getFileIcon = (type: string) => {
    if (type.includes('image')) return <ImageIcon className="w-8 h-8 text-[#9c27b0]" />;
    if (type.includes('zip') || type.includes('x-zip')) return <Archive className="w-8 h-8 text-amber-500" />;
    return <FileText className="w-8 h-8 text-rose-500" />;
  };

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <label className="min-w-0 text-sm font-medium text-gray-700 flex flex-wrap items-center gap-1.5">
          <span>{label}</span>
          <span className="text-xs text-gray-400">({requiredDocName})</span>
        </label>
        {fileDetails && uploadProgress === 100 && (
          <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5" />
            بارگذاری موفق
          </span>
        )}
      </div>

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`relative min-w-0 border-2 border-dashed rounded-xl p-3 sm:p-6 transition-all duration-200 text-center cursor-pointer flex flex-col items-center justify-center min-h-[140px] focus-within:ring-2 focus-within:ring-purple-700
          ${dragActive ? 'border-[#9c27b0] bg-purple-50/50' : 'border-gray-200 bg-white hover:border-purple-300 hover:bg-gray-50/50'}
          ${fileDetails ? 'cursor-default border-solid border-gray-100 bg-gray-50/40' : ''}
        `}
      >
        <input
          id={inputId}
          type="file"
          aria-label={`انتخاب فایل برای ${requiredDocName}`}
          aria-invalid={!!validationError || !!error}
          aria-describedby={validationError || error ? `${inputId}-error` : undefined}
          disabled={!!fileDetails}
          className={fileDetails ? 'hidden' : 'absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0'}
          onChange={handleChange}
          onClick={(e) => e.stopPropagation()}
          accept={allowedTypes.map(t => `.${t}`).join(',')}
        />

        {!fileDetails ? (
          <>
            <div className="w-10 h-10 rounded-full bg-purple-50 flex items-center justify-center mb-3">
              <Upload className="w-5 h-5 text-[#9c27b0]" />
            </div>
            <p className="text-sm font-medium text-gray-700">
              فایل خود را رها کنید یا <span className="text-[#9c27b0] font-bold">انتخاب کنید</span>
            </p>
            <p className="text-xs text-gray-400 mt-1">
              فرمت‌های مجاز: {allowedTypes.join(', ')} (حداکثر حجم ۱۵ مگابایت)
            </p>
          </>
        ) : (
          <div className="w-full min-w-0 flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
            <div className="min-w-0 flex flex-1 items-center gap-3">
              <span className="shrink-0">{getFileIcon(fileDetails.type)}</span>
              <div className="min-w-0 flex-1 text-right">
                <p className="text-sm font-medium text-gray-800 truncate" dir="auto" title={fileDetails.name}>
                  {fileDetails.name}
                </p>
                <p className="text-xs text-gray-400">
                  {fileDetails.size}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {uploadProgress !== null && uploadProgress < 100 && (
                <div className="w-16 bg-gray-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-[#9c27b0] h-full transition-all duration-100" style={{ width: `${uploadProgress}%` }}></div>
                </div>
              )}
              <button
                type="button"
                aria-label="حذف فایل"
                onClick={removeFile}
                className="min-h-11 min-w-11 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {(error || validationError) && (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-red-500 flex items-center gap-1.5 mt-1">
          <AlertCircle className="w-3.5 h-3.5" />
          {error || validationError}
        </p>
      )}
      {error && pendingFileRef.current && (
        <button type="button" className="min-h-11 px-3 text-sm font-medium text-[#9c27b0]" onClick={() => {
          if (pendingFileRef.current) uploadFile(pendingFileRef.current);
        }}>
          تلاش مجدد با همین عکس یا فایل
        </button>
      )}
    </div>
  );
}
