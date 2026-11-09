import type { Metadata } from 'next';
import Application from '../../components/Application';
export const metadata: Metadata = { title: 'خدمات و تعرفه‌ها | امیرانت', alternates: { canonical: '/services' } };
export default function ServicesPage() { return <Application />; }
