export type UserRole = 'customer' | 'operator' | 'admin';

export interface User {
  id: string;
  phoneNumber: string;
  email?: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  dateJoined: string;
  walletBalance?: number;
  nationalId?: string;
  address?: string;
  postalCode?: string;
  gender?: string;
  birthDate?: string;
  occupation?: string;
}

export interface DynamicFormField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'textarea' | 'select' | 'iran-plate';
  required: boolean;
  options?: string[];
  minLength?: number;
  maxLength?: number;
  digitsOnly?: boolean;
}

export interface Service {
  id: string;
  title: string;
  description: string;
  price: number;
  estCompletionDays: number;
  category: string;
  requiredDocuments: string[];
  formSchema: DynamicFormField[];
  isActive: boolean;
  icon: string;
}

export interface UploadedFile {
  id: string;
  name: string;
  docName?: string;
  url: string;
  fileType: string;
  size: string;
  status: 'approved' | 'rejected' | 'pending';
  feedback?: string;
  uploadedBy: string;
}

export interface TimelineEvent {
  id: string;
  status: string;
  title: string;
  description: string;
  timestamp: string;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  content: string;
  attachmentName?: string;
  attachmentUrl?: string;
  created_at: string;
}

export interface Invoice {
  originalAmount?: number;
  discountAmount?: number;
  discountCode?: string;
  id: string;
  invoiceNumber: string;
  amount: number;
  status: 'paid' | 'unpaid';
  created_at: string;
  paid_at?: string;
  refunded?: boolean;
  refunded_at?: string;
  paymentMethod?: 'gateway' | 'wallet';
}

export interface Review {
  rating: number; // 1 to 5
  reviewText: string;
  speedRating?: number; // 1 to 5
  accuracyRating?: number; // 1 to 5
  created_at: string;
}

export interface ServiceRequest {
  id: string;
  trackingCode: string;
  serviceId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  operatorId?: string;
  status: 'pending' | 'waiting_for_documents' | 'under_review' | 'in_progress' | 'completed' | 'rejected' | 'cancelled';
  currentStep: number;
  formData: Record<string, string>;
  documents: UploadedFile[];
  timeline: TimelineEvent[];
  messages: Message[];
  invoice?: Invoice;
  paymentTrackingCode?: string;
  finalDocument?: {
    name: string;
    url: string;
    fileType: string;
    size: string;
    issuedAt: string;
    documentType?: string;
    certNumber?: string;
  };
  review?: Review;
  created_at: string;
  updated_at: string;
}

/** Guest-facing case status returned by GET /api/v1/track/:code.
 *  Deliberately minimal: the applicant name is masked server-side and no
 *  documents, form data or chat messages are included. */
export interface PublicTracking {
  trackingCode: string;
  serviceTitle: string;
  customerName: string;
  status: ServiceRequest['status'];
  submittedAt: string;
  updatedAt: string;
  timeline: { phase: string; done: boolean; timestamp: string }[];
  notes: string;
}

export interface Notification {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
}
