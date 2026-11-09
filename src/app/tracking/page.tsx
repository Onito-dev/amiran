import type { Metadata } from 'next';
import Application from '../../components/Application';
export const metadata: Metadata = { title: 'پیگیری درخواست | امیرانت', alternates: { canonical: '/tracking' } };
export default function TrackingPage() { return <Application />; }
