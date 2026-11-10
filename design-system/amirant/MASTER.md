# Amirant design system

## Product and direction

Persian RTL administrative and registration services. Help visitors find a service, understand its price and required documents, submit a request and track its progress.

The verified UI/UX Pro Max query `administrative services trustworthy purple` returned **Minimalism & Swiss Style** and **Hero + Features + CTA**. Apply its whitespace, hierarchy, focus and responsive guidance. Retain Amirant's purple identity rather than the generated blue palette, and use Vazirmatn for Persian rather than the suggested Latin font pairing.

## Tokens

Defined in `src/home.css`:

| Role | Value |
| --- | --- |
| Primary | `#9c27b0` |
| Primary hover | `#7b1fa2` |
| Heading | `#0f172a` |
| Body muted | `#475569` |
| Border | `#e2e8f0` |
| Soft surface | `#faf5ff` |
| Success | `#065f46` |
| Font | Vazirmatn, system sans-serif fallback |

Use a 1200px content container, responsive gutters, 10–18px radii and restrained shadows. Lucide outline icons are the common icon family. Service cards use the existing purple palette. Do not introduce a new brand hue or sage/sand service accents. This is an explicit user constraint.

## Homepage hierarchy

1. Compact navigation and a short title with service search and direct service/tracking actions.
2. Live service catalog immediately below the introduction. Cards must start within the first viewport on mobile and desktop.
3. Guest tracking with visible label and loading/result feedback; also available at `/tracking`.
4. Benefits, steps, FAQ and final catalog CTA below the services.
5. No large hero artwork or repeated marketing copy above services on mobile.

## Interaction rules

- RTL at document level; isolate phone numbers and tracking codes in LTR.
- Real services and categories come from `/api/v1/services`; never substitute fake purchasable services on API failure.
- Search terms must reach the catalog. Cards open the actual service detail.
- Main actions and category filters have 44px targets. Provide visible keyboard focus, skip navigation and reduced-motion support.
- Do not animate continuously. Use short hover transitions and subtle card lift only.
- Verify 375, 390, 768, 1024 and 1440px widths, public and staff separation, auth and multipart uploads when changing the framework.

## Framework

Next.js App Router owns `/`, `/services`, `/services/[slug]`, `/services/[slug]/request`, `/tracking`, `/dashboard` and `/admin`. The URL is the source of truth for the visible page. Catalog search/category/sort/view/page state lives in query parameters. Keep the existing Express backend behind the Node API route to preserve authentication, multipart uploads, file authorization and payment behavior.


## Navigation verification

- Service cards and menus expose real links with canonical slugs; old service IDs redirect to the canonical URL.
- Unknown services return HTTP 404. Service metadata uses the service title, description and canonical URL.
- Reload and browser Back must retain the service and catalog page/filter state.
- Pagination shows six results per page after filtering/sorting. Filter changes reset to page one; out-of-range pages clamp after catalog loading.
- Keep input state immediate while syncing query parameters so rapid typing and clearing do not lose characters.

## Homepage refinement — November 2026

Use an editorial service desk: white introduction with a purple rule, a clearly labeled search, and a direct tracking link. Replace floating artwork, gradient banners and repeated marketing blocks with numbered service entries separated by fine rules (two columns on desktop, one on mobile). Preserve purple #9c27b0, Vazirmatn, real service data and service-first hierarchy. Steps use simple numbered columns; tracking uses a quiet purple surface.

## Web application redesign — November 2026

The current direction, following the request for a unified web app, is a service workspace.
This section supersedes the older marketing navigation and homepage presentation rules above.

- Keep the existing purple identity, Vazirmatn, RTL and live API-backed flows.
- Use one right-hand desktop rail, a compact contextual toolbar and four-item bottom navigation below 1024px. Reserve space for mobile safe areas.
- Use a quiet #f7f8fb canvas, white panels, #e5e7ee dividers, 16px panel radii and restrained shadows. The semantic tokens live in src/home.css.
- PageHeading and ServiceTile are shared primitives. Home uses compact two-column service entries; the catalog uses the same component in grid and list views.
- Keep services in the first viewport. Home introduction stays short with a directly labeled search; steps and FAQs stay below the catalog.
- Details use a documents/process column and a request summary; the summary moves above the documents on phones.
- Tracking uses visible loading/error/results and the real tracking timeline. Never manufacture data for API errors.
- Customer dashboard sections are a compact row of buttons, avoiding a second nested desktop rail. Keep real wallet, files, profile and case actions.
- Use native modal dialog behavior for customer sign-in: focus containment, Escape dismissal, accessible labels and focus restoration.
- Staff retain a separate role-gated application and OTP flow, sharing the palette and surface language.
- Verify 375, 390, 768, 1024 and 1440px, keyboard navigation, filter URL persistence, real catalog/detail responses and error recovery. Authenticated UI fixtures are limited to isolated browser QA.

## Homepage reference update — Ghabzino

The user requested ghabzino.com as the homepage reference. Home now uses a centered compact introduction and search, a quick-access icon grid, and service panels grouped by the real catalog categories. This supersedes the compact two-column home entries described above. Preserve the purple identity, workspace navigation, mobile bottom bar, canonical service links, API error/empty/loading states and guest tracking. Category filters apply to grouped services; shortcuts retain the catalog order without claiming usage popularity. At narrow widths use three icon columns; desktop uses four to eight depending on available width. Catalog and detail pages retain ServiceTile.
