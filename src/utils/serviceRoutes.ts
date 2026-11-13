import type { Service } from '../types';

const establishedSlugs: Record<string, string> = {
  srv_company_reg: 'company-registration',
  srv_trade_card: 'trade-card',
  srv_tax_declaration: 'tax-declaration',
  srv_fuel_card: 'fuel-card',
  srv_portal_reg: 'government-portals',
  srv_influencer_reg: 'influencer-registration',
};

export function getServiceSlug(service: Service): string {
  if (establishedSlugs[service.id]) return establishedSlugs[service.id];
  const title = service.title.normalize('NFKC').trim().toLowerCase()
    .replace(/[\s\u200c_]+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return `${title || 'service'}--${service.id}`;
}

export function getServicePath(service: Service): string {
  return `/services/${encodeURIComponent(getServiceSlug(service))}`;
}

export function findServiceBySlug(services: Service[], slug: string): Service | undefined {
  slug = decodeServiceSlug(slug);
  return services.find(service => getServiceSlug(service) === slug || service.id === slug)
    || services.find(service => slug.includes('--') && service.id === slug.slice(slug.lastIndexOf('--') + 2));
}

export function decodeServiceSlug(slug: string): string {
  try { return decodeURIComponent(slug); } catch { return slug; }
}
