import type { Metadata } from 'next';
import Application from '../../components/Application';
export const metadata: Metadata = { title: 'ورود کارکنان | امیرانت', robots: { index: false, follow: false }, alternates: { canonical: '/admin' } };
export default function AdminPage() { return <Application staffPortal />; }
