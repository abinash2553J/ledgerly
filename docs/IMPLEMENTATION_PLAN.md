# Ledgerly — Implementation Plan for the Coding Agent

## Phase 0 — Repository reconnaissance
- Inspect package.json, Vite, Tailwind, routing, TypeScript settings and current import aliases.
- Locate the uploaded landing component and its styles. Copy it into the current source tree without altering its internals.
- Run existing build before modifications.
- Record existing app conventions. Do not create duplicate `client/client` or `server/server` folders.

## Phase 1 — Product shell
- Keep `/` as the landing page and adapt `demo-custom.tsx` props to Ledgerly.
- CTA “Explore demo” routes to `/app`.
- Add responsive app shell: sidebar/topbar, business label, demo badge, navigation.
- Build overview using seeded demo data; all KPIs must derive from data.
- Add route placeholders only if they have useful empty states; no dead links.

## Phase 2 — Data foundation
- Add Supabase migration/schema and deterministic seed script.
- Add repository layer and demo data adapter with same interface.
- Implement CSV preview/validation/commit.
- Add transactions table with filters, search, pagination and detail drawer.
- Test import duplicate detection and malformed rows.

## Phase 3 — Receipt intelligence
- Implement private receipt upload and file validation.
- Implement Gemini service with structured JSON output and runtime validation.
- Add extraction review/edit UI.
- If Gemini key is missing, show an explicit “AI unavailable — demo extraction fixture” mode. Do not claim Gemini ran.
- Test missing/uncertain fields and malformed model JSON.

## Phase 4 — Reconciliation engine
- Implement deterministic candidate scoring and explainable evidence.
- Add one-to-one matching constraints.
- Build reconciliation queue, side-by-side review, confirm/reject/reopen.
- Confirmation must be atomic and audited.
- Add tests for exact, fuzzy, amount mismatch, date mismatch, duplicates, direction conflict and concurrent confirmation.

## Phase 5 — Month-end report
- Compute report facts in code.
- Send only compact, necessary facts to Gemini for narrative drafting.
- Validate report output and show data source period, generated time and disclaimer.
- Add Markdown copy/download.

## Phase 6 — Hardening and deployment
- Add security middleware, upload limits, error handling and rate limits.
- Add keyboard/accessibility pass.
- Add tests and run lint/typecheck/build.
- Confirm production Express serves Vite assets and binds `PORT`.
- Deploy to Google Cloud Run; test deployed URL and persistence.
- Review repository constraints: public, exactly one branch, under 10 MB.

## Priority rule
If time is short, complete phases 0–4 end-to-end with demo fixtures, then phase 5. Do not sacrifice a working reconciliation flow for decorative analytics.
