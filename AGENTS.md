<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project UI/UX skill

For interface work, read `.agents/skills/ui-ux-pro-max/SKILL.md` and the project design decisions in `design-system/amirant/MASTER.md`. Run its search tool from this project's local skill directory. Preserve Persian RTL layouts and real API-backed catalog, authentication, tracking and request flows.

## Commands and architecture

- `npm run dev`: Next.js development server.
- `npm run lint`: TypeScript check.
- `npm run build`: production build, including type checking.
- `src/app`: App Router pages and metadata.
- `src/pages/api/[...path].ts`: Node API adapter for the Express app exported by `server.ts`; Express must own JSON/multipart parsing.
- Database configuration belongs in environment variables; do not commit credentials.
