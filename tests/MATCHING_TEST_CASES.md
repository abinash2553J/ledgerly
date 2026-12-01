# Reconciliation engine test fixtures

Implement these as automated unit tests. Expected scores are bands, not exact constants; tune score weights consistently with `docs/ARCHITECTURE.md`.

| Case | Bank row | Receipt | Expected |
|---|---|---|---|
| Exact | ABC Stationery, 12 Nov, debit ₹1,200 | ABC Stationers, 12 Nov, ₹1,200 | High-ranked suggestion |
| Amount mismatch | ABC Stationery, 12 Nov, ₹1,200 | ABC Stationery, 12 Nov, ₹1,180 | Needs review; delta ₹20 |
| Missing receipt | Fuel Station, 14 Nov, debit ₹2,000 | No candidate | Unmatched exception |
| Date difference | Metro Supplies, 10 Nov, debit ₹750 | Metro Supplies, 12 Nov, ₹750 | Candidate with date delta 2 |
| Merchant mismatch | Grocery Mart, debit ₹980 | Pharmacy, ₹980 same day | Must not be high-confidence |
| Direction conflict | Credit ₹1,200 from ABC | Purchase receipt ₹1,200 | Do not propose as normal purchase match |
| Duplicate receipt | Same receipt uploaded twice | Same bank transaction | Flag duplicate; one active match maximum |
| Double confirmation | Same transaction/receipt confirmed twice | Same IDs | Idempotent success or conflict; never duplicate rows |
| Competing receipts | One bank row and two same-value receipts | Two candidates | Show alternatives; only one may be confirmed |
| Competing transactions | Two same-value bank rows and one receipt | One candidate receipt | Only one may be confirmed |
