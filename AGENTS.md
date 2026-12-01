# Ledgerly — Agent Operating Instructions

You are the senior full-stack engineer implementing the Ledgerly hackathon MVP.

## Mission
Build a working AI-assisted bookkeeping reconciliation product on top of the supplied Ledgerly landing page. The landing page is an existing design asset, not a replacement for the application. Preserve its visual identity and make the product workflow genuinely functional.

## Read first
1. `docs/PRODUCT_SPEC.md`
2. `docs/ARCHITECTURE.md`
3. `docs/DATA_MODEL.md`
4. `docs/API_CONTRACT.md`
5. `docs/IMPLEMENTATION_PLAN.md`
6. `docs/ACCEPTANCE_TESTS.md`
7. `server/prompts/receipt-extraction.md`
8. `server/prompts/report-generation.md`
9. `reference/original/README.md` (if present; otherwise `landing-component-README.md`)
10. `reference/original/maroon-fintech-landing.tsx` and `demo-custom.tsx`

## Non-negotiable engineering rules
- Inspect the existing repository before changing it. Do not replace the project scaffold blindly.
- Reuse the supplied `MaroonFintechLanding` component and its forest palette. Do not rewrite the visual component unless a concrete integration issue requires it.
- Keep the marketing landing page at `/` and add the product application under `/app`.
- Use a single deployable web service: React/Vite production assets served by the Node/Express server. Deploy only to Google Cloud Run.
- Never expose Gemini, Supabase service-role, or other secrets to browser code.
- Never trust AI-generated totals, product IDs, transaction IDs, reconciliation status, or match decisions. AI extracts and explains; deterministic server code validates and calculates.
- No automatic bank access, payments, tax filing, or claims of audited accounts.
- A match must be one-to-one. A receipt and a bank transaction cannot be reconciled twice.
- Do not auto-confirm low-confidence or ambiguous matches. Require user review.
- Database writes that mark a transaction reconciled must be atomic and protected against duplicate submissions.
- Use integer paise for INR monetary values in application/database calculations. Format as INR only at the UI boundary.
- Do not hardcode credentials. Provide `.env.example` with placeholder names only.
- Include loading, empty, error, and success states. No dead buttons or fake success.
- Label seeded/sample data clearly as demo data. Never imply sample metrics are actual customer results.
- Keep dependencies lean. Avoid introducing a heavyweight framework or state library without need.
- Follow accessible semantic HTML, keyboard navigation, visible focus, labels, and sufficient contrast.
- Add tests for critical business logic and API behaviour.

## Execution protocol
1. Inspect current files, package manager, routes, Tailwind version and existing component import path.
2. Write a concise implementation plan and then implement in small, verifiable steps.
3. Run lint/typecheck/tests/build after each major milestone; fix errors before moving on.
4. Do not stop after creating a polished UI. Complete the end-to-end flow: CSV import + receipt upload + extraction + matching + exception review + confirmation + report.
5. If an external credential is unavailable, implement a clearly labelled demo/mock provider behind the same service interface. Never fake a real AI call.
6. Keep Git history/branches out of scope unless explicitly requested. Final hackathon repository must have exactly one branch (`main`) and be under 10 MB; do not commit `node_modules`, build output, uploads or secrets.

## Definition of done
The checklist in `docs/ACCEPTANCE_TESTS.md` passes, the production build runs on Cloud Run's `PORT`, and the README explains setup, demo mode, environment variables, tests, deployment, limitations and sample data.
