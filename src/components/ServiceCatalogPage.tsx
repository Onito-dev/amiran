import React, { useMemo, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import PageHeading from './PageHeading';
import ServiceTile from './ServiceTile';
import { Service } from '../types.js';
import { LayoutGrid, List, Search, ChevronLeft, HelpCircle, X } from 'lucide-react';
import { formatNumber } from '../utils/jalali';

interface ServiceCatalogPageProps {
  initialSearch?: string;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  services: Service[];
  categories: string[];
  onSelectService: (service: Service) => void;
  onStartRequest?: (service: Service) => void;
  onBackToHome: () => void;
}

type SortOption = 'default' | 'price-asc' | 'price-desc' | 'days-asc' | 'days-desc' | 'alphabetical';
type ViewMode = 'grid' | 'list';

export default function ServiceCatalogPage({
  initialSearch = '',
  loading = false,
  error = false,
  onRetry,
  services,
  categories,
  onSelectService,
  onStartRequest,
  onBackToHome
}: ServiceCatalogPageProps) {
  const params = useSearchParams();
  const selectedCategory = params?.get('category') || 'همه';
  const queryFromUrl = params ? (params.get('q') || '') : initialSearch;
  const [searchTerm, setSearchInput] = useState(queryFromUrl);
  useEffect(() => setSearchInput(queryFromUrl), [queryFromUrl]);
  const sorts = ['default', 'price-asc', 'price-desc', 'days-asc', 'days-desc', 'alphabetical'];
  const sortBy = (sorts.includes(params?.get('sort') || '') ? params?.get('sort') : 'default') as SortOption;
  const viewMode: ViewMode = params?.get('view') === 'list' ? 'list' : 'grid';
  const rawPage = params?.get('page') || '1';
  const requestedPage = /^[1-9]\d*$/.test(rawPage) ? Math.min(Number(rawPage), Number.MAX_SAFE_INTEGER) : 1;
  function updateFilters(changes: Record<string, string>, replace = false) {
    const next = new URLSearchParams(window.location.search);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    const url = `/services${next.size ? `?${next}` : ''}`;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  }
  const setSelectedCategory = (value: string) => updateFilters({ category: value === 'همه' ? '' : value, page: '' });
  const setSearchTerm = (value: string) => { setSearchInput(value); updateFilters({ q: value, page: '' }, true); };
  const setSortBy = (value: SortOption) => updateFilters({ sort: value === 'default' ? '' : value, page: '' });
  const setViewMode = (value: ViewMode) => updateFilters({ view: value === 'grid' ? '' : value });

  // Filter and sort services
  const filteredAndSortedServices = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    const filtered = (services || []).filter((s) => {
      if (!s || s.isActive === false) return false;
      const matchCategory = selectedCategory === 'همه' || s.category === selectedCategory;
      const title = (s.title || '').toLowerCase();
      const desc = (s.description || '').toLowerCase();
      const docs = (s.requiredDocuments || []).join(' ').toLowerCase();
      const matchSearch = !term || title.includes(term) || desc.includes(term) || docs.includes(term);
      return matchCategory && matchSearch;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'price-asc':
          return a.price - b.price;
        case 'price-desc':
          return b.price - a.price;
        case 'days-asc':
          return a.estCompletionDays - b.estCompletionDays;
        case 'days-desc':
          return b.estCompletionDays - a.estCompletionDays;
        case 'alphabetical':
          return a.title.localeCompare(b.title, 'fa');
        default:
          return 0; // Default order
      }
    });
  }, [services, selectedCategory, searchTerm, sortBy]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedServices.length / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const paginatedServices = filteredAndSortedServices.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    if (!loading && (requestedPage !== currentPage || rawPage !== String(requestedPage))) {
      updateFilters({ page: currentPage === 1 ? '' : String(currentPage) }, true);
    }
  }, [loading, requestedPage, currentPage, rawPage]);
  function pageHref(page: number) {
    const next = new URLSearchParams(params?.toString());
    if (page === 1) next.delete('page'); else next.set('page', String(page));
    return `/services${next.size ? `?${next}` : ''}#catalog-results`;
  }

  const activeCount = services.filter(service => service.isActive !== false).length;
  const categoryList = ['همه', ...Array.from(new Set(categories.filter(category => category !== 'همه')))];
  const clearFilters = () => { setSearchInput(''); updateFilters({ category: '', q: '', page: '' }); };

  return <div className="app-page catalog-page">
    <PageHeading eyebrow="میز خدمات" title="خدمت مورد نیازتان را پیدا کنید" description="هزینه، زمان تقریبی و مدارک را ببینید و درخواست خود را آنلاین ثبت کنید."
      action={<Link href="/tracking" className="secondary-button"><Search size={17} aria-hidden="true" />پیگیری درخواست قبلی</Link>} />
    <section className="catalog-toolbar app-panel" aria-label="جستجو و فیلتر خدمات">
      <div className="catalog-control-row">
        <div className="catalog-search-field"><label htmlFor="catalog-search">جستجوی خدمت</label><div className="search-input"><Search size={19} aria-hidden="true" /><input id="catalog-search" type="search" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="نام خدمت، موضوع یا مدرک…" /></div></div>
        <div className="catalog-sort-field"><label htmlFor="catalog-sort">مرتب‌سازی بر اساس</label><select id="catalog-sort" value={sortBy} onChange={event => setSortBy(event.target.value as SortOption)}>
          <option value="default">پیش‌فرض</option><option value="price-asc">کمترین هزینه</option><option value="price-desc">بیشترین هزینه</option><option value="days-asc">سریع‌ترین زمان انجام</option><option value="days-desc">بیشترین زمان انجام</option><option value="alphabetical">عنوان خدمت</option>
        </select></div>
        <div className="catalog-view-toggle" role="group" aria-label="شیوه نمایش خدمات"><button onClick={() => setViewMode('grid')} aria-label="نمای شبکه‌ای" aria-pressed={viewMode === 'grid'}><LayoutGrid size={19} /></button><button onClick={() => setViewMode('list')} aria-label="نمای فهرستی" aria-pressed={viewMode === 'list'}><List size={19} /></button></div>
      </div>
      <div className="category-tabs" aria-label="دسته‌بندی خدمات">{categoryList.map(category => <button key={category} onClick={() => setSelectedCategory(category)} aria-pressed={selectedCategory === category} className={selectedCategory === category ? 'active' : ''}>{category === 'همه' ? 'همه خدمات' : category}<span className="category-count">{formatNumber(services.filter(service => service.isActive !== false && (category === 'همه' || service.category === category)).length)}</span></button>)}</div>
    </section>
    <div className="catalog-meta" role="status"><span>{loading ? 'در حال دریافت خدمات…' : error ? 'دریافت خدمات ممکن نشد' : formatNumber(filteredAndSortedServices.length) + ' خدمت از ' + formatNumber(activeCount) + ' خدمت فعال'}</span>{(selectedCategory !== 'همه' || searchTerm) && <button className="text-button" onClick={clearFilters}><X size={15} aria-hidden="true" />پاک کردن فیلترها</button>}</div>
    <section id="catalog-results" aria-label="نتایج خدمات" aria-busy={loading}>
      {loading ? <div className="catalog-grid">{[1,2,3,4,5,6].map(i => <div className="service-skeleton" key={i}><span /><span /><span /></div>)}</div>
      : error ? <div className="catalog-feedback app-panel" role="status"><HelpCircle size={30} aria-hidden="true" /><h2>ارتباط با فهرست خدمات برقرار نشد</h2><p>لطفاً دوباره تلاش کنید.</p><button className="primary-button" onClick={onRetry}>تلاش دوباره</button></div>
      : !paginatedServices.length ? <div className="catalog-feedback app-panel"><Search size={30} aria-hidden="true" /><h2>خدمتی پیدا نشد</h2><p>عبارت دیگری را جستجو کنید یا دسته‌بندی را تغییر دهید.</p><button className="secondary-button" onClick={clearFilters}>مشاهده همه خدمات</button></div>
      : <div className={viewMode === 'grid' ? 'catalog-grid' : 'catalog-list'}>{paginatedServices.map(service => <ServiceTile key={service.id} service={service} />)}</div>}
    </section>
    {!loading && !error && filteredAndSortedServices.length > 0 && <nav className="catalog-pagination" aria-label="صفحه‌بندی خدمات">
      <p aria-live="polite">نمایش {formatNumber((currentPage - 1) * pageSize + 1)} تا {formatNumber(Math.min(currentPage * pageSize, filteredAndSortedServices.length))} از {formatNumber(filteredAndSortedServices.length)} خدمت</p>
      <div>{currentPage > 1 ? <Link href={pageHref(currentPage - 1)}>قبلی</Link> : <span aria-disabled="true">قبلی</span>}
      {Array.from({ length: totalPages }, (_, i) => i + 1).filter(page => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1).map((page, index, pages) => <React.Fragment key={page}>{index > 0 && page - pages[index - 1] > 1 && <span>…</span>}<Link href={pageHref(page)} aria-current={page === currentPage ? 'page' : undefined}>{formatNumber(page)}</Link></React.Fragment>)}
      {currentPage < totalPages ? <Link href={pageHref(currentPage + 1)}>بعدی</Link> : <span aria-disabled="true">بعدی</span>}</div>
    </nav>}
    <div className="service-help app-panel"><span><HelpCircle size={20} aria-hidden="true" /><span><b>خدمت مورد نظرتان را پیدا نکردید؟</b><small>پشتیبانی در انتخاب خدمت همراه شماست.</small></span></span><a className="text-button" href="tel:02188990011">تماس با پشتیبانی <ChevronLeft size={17} aria-hidden="true" /></a></div>
  </div>;
}
