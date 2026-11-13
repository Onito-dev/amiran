import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Application from '../../../../components/Application';
import { getPublicService } from '../../../../lib/public-services';
import { getServicePath, getServiceSlug, decodeServiceSlug } from '../../../../utils/serviceRoutes';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const service = await getPublicService((await params).slug);
  return {
    title: service ? `ثبت درخواست ${service.title} | امیرانت` : 'ثبت درخواست | امیرانت',
    alternates: service ? { canonical: `${getServicePath(service)}/request` } : undefined,
    robots: { index: false, follow: false },
  };
}
export default async function RequestPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = await getPublicService(slug);
  if (!service) notFound();
  if (getServiceSlug(service) !== decodeServiceSlug(slug)) permanentRedirect(`${getServicePath(service)}/request`);
  return <Application initialService={service} />;
}
