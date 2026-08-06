import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from 'drizzle-orm/pg-core';

// 1. Users Table
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  phoneNumber: text('phone_number').notNull(),
  email: text('email'),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  role: text('role').notNull(), // 'customer' | 'operator' | 'admin'
  dateJoined: text('date_joined').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. Services Table
export const services = pgTable('services', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  price: integer('price').notNull(),
  estCompletionDays: integer('est_completion_days').notNull(),
  category: text('category').notNull(),
  requiredDocuments: jsonb('required_documents').notNull(), // string[]
  formSchema: jsonb('form_schema').notNull(), // DynamicFormField[]
  isActive: boolean('is_active').default(true).notNull(),
  icon: text('icon').notNull(),
});

// 3. Service Requests Table
export const serviceRequests = pgTable('service_requests', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  serviceId: text('service_id').notNull(),
  customerId: text('customer_id').notNull(), // references users.uid
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  operatorId: text('operator_id'), // references users.uid
  status: text('status').notNull(), // 'pending' | 'waiting_for_documents' | 'under_review' | 'in_progress' | 'completed' | 'rejected' | 'cancelled'
  currentStep: integer('current_step').notNull(),
  formData: jsonb('form_data').notNull(), // Record<string, string>
  documents: jsonb('documents').notNull(), // UploadedFile[]
  timeline: jsonb('timeline').notNull(), // TimelineEvent[]
  messages: jsonb('messages').notNull(), // Message[]
  invoice: jsonb('invoice'), // Invoice
  paymentTrackingCode: text('payment_tracking_code'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 4. Notifications Table
export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(), // references users.uid
  title: text('title').notNull(),
  description: text('description').notNull(),
  timestamp: text('timestamp').notNull(),
  read: boolean('read').default(false).notNull(),
});
