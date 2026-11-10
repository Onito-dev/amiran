import Link from 'next/link';
import { ArrowLeft, Clock3, FileText } from 'lucide-react';
import type { Service } from '../types';
import { getServicePath } from '../utils/serviceRoutes';
import { getServiceIcon } from '../utils/serviceIcons';
import { formatNumber, formatPrice } from '../utils/jalali';

export default function ServiceTile({ service, compact = false }: { service: Service; compact?: boolean }) {
  const Icon = getServiceIcon(service.icon);
  const href = getServicePath(service);
  const documents = Array.isArray(service.requiredDocuments) ? service.requiredDocuments : [];
  return <article className={'service-tile' + (compact ? ' service-tile-compact' : '')}>
    <div className="tile-heading"><span className="service-icon"><Icon size={23} aria-hidden="true" /></span><span className="service-category">{service.category}</span></div>
    <div className="tile-copy"><h3><Link href={href}>{service.title}</Link></h3><p>{service.description}</p></div>
    {!compact && <div className="tile-documents"><FileText size={15} aria-hidden="true" /><span>{documents.length ? formatNumber(documents.length) + ' مدرک مورد نیاز' : 'جزئیات مدارک در صفحه خدمت'}</span></div>}
    <div className="tile-meta"><div><small>هزینه خدمت</small><b>{formatPrice(service.price)}</b></div><span><Clock3 size={14} aria-hidden="true" />{formatNumber(service.estCompletionDays)} روز کاری</span></div>
    <div className="tile-actions"><Link href={href} className="tile-detail">جزئیات و مدارک <ArrowLeft size={16} aria-hidden="true" /></Link>{!compact && <Link href={href + '/request'} className="primary-button">ثبت درخواست</Link>}</div>
  </article>;
}
