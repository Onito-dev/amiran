import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Application from '../../../components/Application';
import { getPublicService } from '../../../lib/public-services';
import { getServicePath, getServiceSlug, decodeServiceSlug } from '../../../utils/serviceRoutes';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = await getPublicService((await params).slug);
  if (!service) return { title: 'خدمت پیدا نشد | امیرانت' };
  return { title: `${service.title} | امیرانت`, description: service.description, alternates: { canonical: getServicePath(service) } };
}
export default async function ServicePage({ params }: Props) {
  const { slug } = await params;
  const service = await getPublicService(slug);
  if (!service) notFound();
  if (getServiceSlug(service) !== decodeServiceSlug(slug)) permanentRedirect(getServicePath(service));
  return <Application initialService={service} />;
}
