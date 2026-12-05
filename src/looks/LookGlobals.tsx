'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLook } from './LookContext';

// Site-wide behaviour:
// - entrance motion: any [data-reveal] element gets .is-in when it scrolls into view;
// - links to a section (#steps, /#faq …) glide there instead of jumping. On the
//   same page it is an eased scroll; from another page the new page fades in
//   (see [data-route-in] in looks.css) and then glides to the section.
const PENDING_KEY = 'amirant_pending_hash';
let cancelGlide: (() => void) | null = null;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function glideTo(el: Element) {
  cancelGlide?.();
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const startY = window.scrollY;
  const endY = Math.max(0, Math.min(el.getBoundingClientRect().top + startY - margin, document.documentElement.scrollHeight - window.innerHeight));
  const dist = endY - startY;
  if (Math.abs(dist) < 2) return;
  const duration = Math.min(1100, Math.max(480, Math.abs(dist) * 0.32));
  let start = 0, frame = 0, stopped = false;
  const stop = () => { stopped = true; cancelAnimationFrame(frame); remove(); };
  const remove = () => { window.removeEventListener('wheel', stop); window.removeEventListener('touchstart', stop); window.removeEventListener('keydown', stop); cancelGlide = null; };
  // The visitor can take over at any moment.
  window.addEventListener('wheel', stop, { passive: true }); window.addEventListener('touchstart', stop, { passive: true }); window.addEventListener('keydown', stop);
  cancelGlide = stop;
  const step = (now: number) => {
    if (stopped) return;
    if (!start) start = now;
    const t = Math.min(1, (now - start) / duration);
    window.scrollTo({ top: startY + dist * ease(t), behavior: 'instant' as ScrollBehavior });
    if (t < 1) frame = requestAnimationFrame(step);
    else { remove(); (el as HTMLElement).focus?.({ preventScroll: true }); }
  };
  frame = requestAnimationFrame(step);
}

function toast(text: string) {
  document.querySelector('.site-toast')?.remove();
  const el = document.createElement('div');
  el.className = 'site-toast'; el.setAttribute('role', 'status'); el.textContent = text;
  document.body.appendChild(el);
  window.setTimeout(() => el.classList.add('is-out'), 2600);
  window.setTimeout(() => el.remove(), 3000);
}

const targetOf = (hash: string) => { try { return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch { return null; } };

export default function LookGlobals() {
  const { look } = useLook();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('js-reveal');
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); io.unobserve(entry.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    const scan = () => document.querySelectorAll('[data-reveal]:not(.is-in)').forEach(el => io.observe(el));
    scan();
    // Re-scan at most once per frame (React commits many small mutations).
    let queued = 0;
    const mo = new MutationObserver(() => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); }); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); cancelAnimationFrame(queued); };
  }, [look]);

  // Section links: capture phase, so Next's <Link> sees defaultPrevented and stays out.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      // Phone links do nothing on most computers: copy the number and say so.
      if (a.protocol === 'tel:') {
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        e.preventDefault();
        const number = decodeURIComponent(a.href.slice(4));
        navigator.clipboard?.writeText(number).catch(() => {});
        toast(`شمارهٔ پشتیبانی کپی شد: ${number.replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])}`);
        return;
      }
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !url.hash || url.hash === '#') return;
      if (url.pathname === window.location.pathname) {
        const el = targetOf(url.hash);
        if (!el) return;
        e.preventDefault();
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
        glideTo(el);
      } else {
        e.preventDefault();
        try { sessionStorage.setItem(PENDING_KEY, url.hash); } catch { /* storage off */ }
        router.push(url.pathname + url.search);
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [router]);

  // After a page change, glide to a section that was asked for from the previous page.
  useEffect(() => {
    let hash: string | null = null;
    try { hash = sessionStorage.getItem(PENDING_KEY); sessionStorage.removeItem(PENDING_KEY); } catch { /* storage off */ }
    if (!hash) return;
    let tries = 0, timer = 0;
    const attempt = () => {
      const el = targetOf(hash!);
      if (el) { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + hash); timer = window.setTimeout(() => glideTo(el), 160); return; }
      if (++tries < 40) timer = window.setTimeout(attempt, 50); // the page may still be loading its content
    };
    attempt();
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
