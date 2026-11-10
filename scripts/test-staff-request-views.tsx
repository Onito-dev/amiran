import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import DashboardOperator from '../src/components/DashboardOperator';
import AdminRequests from '../src/components/AdminRequests';
import type { ServiceRequest, User } from '../src/types';

const currentUser: User = { id: 'operator-1', phoneNumber: '09120000000', firstName: 'کارشناس', lastName: 'آزمایش', role: 'operator', dateJoined: '' };
const makeRequest = (id: string, status: ServiceRequest['status'], operatorId?: string): ServiceRequest => ({
  id, trackingCode: id, serviceId: 'service', customerId: 'customer', customerName: id,
  customerPhone: '09121111111', operatorId, status, currentStep: 1, formData: {},
  documents: [], timeline: [], messages: [], created_at: '', updated_at: '',
});
const requests = [
  makeRequest('OWN-ACTIVE-CASE', 'in_progress', currentUser.id),
  makeRequest('OWN-COMPLETED-CASE', 'completed', currentUser.id),
  makeRequest('UNASSIGNED-CASE', 'pending'),
  makeRequest('OTHER-OPERATOR-CASE', 'pending', 'operator-2'),
];
const callbacks = { onUpdateStatus: () => {}, onSendMessage: () => {} };
const operator = renderToStaticMarkup(<DashboardOperator requests={requests} services={[]} currentUser={currentUser} {...callbacks} />);
assert.ok(operator.includes('OWN-ACTIVE-CASE'), 'initial responsibility view includes active work');
assert.ok(operator.includes('OWN-COMPLETED-CASE'), 'initial responsibility view does not silently hide completed work');
assert.ok(!operator.includes('UNASSIGNED-CASE'), 'unassigned work must not appear as assigned to me');
assert.ok(!operator.includes('OTHER-OPERATOR-CASE'), 'another operator’s work must not appear as assigned to me');
const empty = renderToStaticMarkup(<DashboardOperator requests={requests.slice(2)} services={[]} currentUser={currentUser} {...callbacks} />);
assert.ok(empty.includes('نمایش پرونده‌های در انتظار مسئول'), 'empty personal queue offers a path to unassigned work');
const admin = renderToStaticMarkup(<AdminRequests requests={requests} services={[]} currentUser={{ ...currentUser, role: 'admin' }} loading={false} error={null} onRefresh={async () => {}} {...callbacks} />);
for (const request of requests) assert.ok(admin.includes(request.trackingCode), 'admin starts with all requests visible');
assert.ok(admin.includes('مسئول رسیدگی: شما'));
assert.ok(admin.includes('کارشناس دیگر'));
assert.ok(admin.includes('هنوز مشخص نشده'));
console.log('PASS: personal queue separates ownership, shows all statuses, offers unassigned work when empty; admin lists every case with responsibility labels.');
