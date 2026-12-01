# Ledgerly — Acceptance and Test Checklist

## Landing and navigation
- [ ] `/` renders the supplied forest/cream Ledgerly landing page.
- [ ] Existing hero interactions still work; reduced-motion preference is respected.
- [ ] Main CTA opens `/app`.
- [ ] `/app` and all app navigation links work on desktop and mobile.
- [ ] Demo data is clearly labelled.

## CSV import
- [ ] Valid CSV previews rows before commit.
- [ ] Date, description, amount and direction are parsed correctly.
- [ ] Debit/credit columns and signed amount formats are supported as documented.
- [ ] Invalid date, invalid amount, empty description and malformed rows produce row-level errors.
- [ ] Re-importing same file does not duplicate transactions.
- [ ] Imported transactions are persisted and visible after refresh.

## Receipt extraction
- [ ] Supported image/PDF types upload; unsupported type is rejected.
- [ ] Oversized file is rejected.
- [ ] Gemini response is parsed against a strict schema.
- [ ] Missing/uncertain values remain null and are shown for review.
- [ ] User can correct merchant, date and total.
- [ ] Original receipt remains private; UI uses short-lived access only.
- [ ] No API secret appears in browser bundle/network response.

## Matching
- [ ] Exact amount + close date + merchant yields a high-ranked suggestion.
- [ ] Merchant variation such as “ABC Stationery” vs “ABC Stationers” can be surfaced with evidence.
- [ ] Amount mismatch is flagged and amount delta shown.
- [ ] Missing receipt remains unmatched.
- [ ] Duplicate receipt is flagged.
- [ ] Incompatible debit/credit direction is not suggested as a valid match.
- [ ] One transaction cannot be confirmed to two receipts.
- [ ] One receipt cannot be confirmed to two transactions.
- [ ] Confirmation is idempotent and safe against double-click/concurrent request.
- [ ] Rejected suggestions remain visible in history.
- [ ] Confirm/reject actions write audit events.

## Reports
- [ ] Month selection changes report period.
- [ ] Inflow, outflow and net movement are computed from stored transactions.
- [ ] Reconciliation counts agree with workspace records.
- [ ] Outstanding exceptions are listed accurately.
- [ ] Gemini narrative cannot alter numeric totals.
- [ ] Report includes “not audited / not tax filing” disclaimer.
- [ ] Markdown export contains the same computed facts.

## Quality
- [ ] Loading, empty, error and success states exist.
- [ ] Table search, filters and pagination work.
- [ ] Keyboard navigation and focus indicators work.
- [ ] Mobile layout has no horizontal overflow.
- [ ] `npm run lint` (if configured), tests, typecheck and production build pass.
- [ ] Cloud Run deployment serves frontend and API on `PORT`.
- [ ] No secrets, `node_modules`, build output or receipt uploads are committed.
