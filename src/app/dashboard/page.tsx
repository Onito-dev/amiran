import type { Metadata } from 'next';
import Application from '../../components/Application';
export const metadata: Metadata = { title: 'کارتابل من | امیرانت', alternates: { canonical: '/dashboard' }, robots: { index: false, follow: false } };
export default function DashboardPage() { return <Application />; }
