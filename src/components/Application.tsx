import { Suspense } from 'react';
import App from '../App';
import type { Service } from '../types';

export default function Application({ staffPortal = false, initialService }: { staffPortal?: boolean; initialService?: Service }) {
  return <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center" role="status">در حال بارگذاری…</div>}>
    <App staffPortal={staffPortal} initialService={initialService} />
  </Suspense>;
}
