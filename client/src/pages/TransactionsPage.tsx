import { useEffect, useState } from "react"
import { formatInr } from "../lib/demo-data"

interface ApiTransaction {
  id: string
  date: string
  description: string
  merchant: string
  direction: "debit" | "credit"
  amountPaise: number
  reference: string | null
  status: "matched" | "suggested" | "needs_review" | "unmatched"
}

interface CsvPreview {
  totalRows: number
  validRows: {
    rowNumber: number
    date: string
    description: string
    direction: "debit" | "credit"
    amountPaise: number
  }[]
  errors: { rowNumber: number; message: string }[]
}

export default function TransactionsPage() {
  const [rows, setRows] = useState<ApiTransaction[]>([])
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [csvText, setCsvText] = useState<string | null>(null)
  const [preview, setPreview] = useState<CsvPreview | null>(null)
  const [committing, setCommitting] = useState(false)

  const loadTransactions = async (q = query, status = statusFilter) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (status !== "all") params.set("status", status)
      if (q.trim()) params.set("q", q.trim())
      const res = await fetch(`/api/transactions?${params.toString()}`)
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error?.message || "Failed to load transactions.")
      setRows(json.data.transactions)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load transactions.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadTransactions("", "all")
  }, [])

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setNotice(null)
    try {
      const text = await file.text()
      setCsvText(text)
      const res = await fetch("/api/imports/bank-statement/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: text }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error?.message || "CSV preview failed.")
      setPreview(json.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse CSV.")
    }
  }

  const handleCommitCsv = async () => {
    if (!csvText) return
    setCommitting(true)
    setError(null)
    try {
      const res = await fetch("/api/imports/bank-statement/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error?.message || "CSV commit failed.")
      setNotice(
        `Imported ${json.data.importedCount} new rows (${json.data.duplicateCount} duplicates skipped, ${json.data.errorCount} invalid rows).`,
      )
      setPreview(null)
      setCsvText(null)
      await loadTransactions()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Commit failed.")
    } finally {
      setCommitting(false)
    }
  }

  return (
    <>
      <div className="ldg-page-head">
        <div>
          <h1>Bank Transactions</h1>
          <p className="ldg-page-sub">
            Import CSV bank statements with row-level validation and duplicate-fingerprint protection.
          </p>
        </div>
        <label className="ldg-btn ldg-btn--brand" style={{ cursor: "pointer" }}>
          Import CSV
          <input
            type="file"
            accept=".csv,text/csv"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              void handleCsvFile(f)
            }}
          />
        </label>
      </div>

      {error && (
        <div className="ldg-banner" role="alert" style={{ borderColor: "#b03a2e", color: "#8f261c" }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="ldg-banner" role="status">
          {notice}
        </div>
      )}

      {preview && (
        <section className="ldg-card" aria-label="CSV import preview">
          <div className="ldg-card-head">
            <h2 className="ldg-card-title">
              CSV Preview ({preview.validRows.length} valid · {preview.errors.length} errors)
            </h2>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="ldg-btn ldg-btn--outline"
                onClick={() => {
                  setPreview(null)
                  setCsvText(null)
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ldg-btn ldg-btn--brand"
                disabled={committing || preview.validRows.length === 0}
                onClick={() => void handleCommitCsv()}
              >
                {committing ? "Importing…" : `Commit ${preview.validRows.length} rows`}
              </button>
            </div>
          </div>
          {preview.errors.length > 0 && (
            <div className="ldg-banner" style={{ marginBottom: 10, borderColor: "#d97706", color: "#8a4b00" }}>
              {preview.errors.map((e) => `Row ${e.rowNumber}: ${e.message}`).join(" | ")}
            </div>
          )}
          <div className="ldg-table-wrap">
            <table className="ldg-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Direction</th>
                  <th className="ldg-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {preview.validRows.slice(0, 10).map((r) => (
                  <tr key={r.rowNumber}>
                    <td>{r.rowNumber}</td>
                    <td>{r.date}</td>
                    <td>{r.description}</td>
                    <td>{r.direction}</td>
                    <td className="ldg-num">{formatInr(r.amountPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="ldg-card">
        <div className="ldg-toolbar">
          <input
            type="search"
            className="ldg-input"
            aria-label="Search merchant or description"
            placeholder="Search merchant, description, or ref…"
            value={query}
            onChange={(e) => {
              const v = e.target.value
              setQuery(v)
              void loadTransactions(v, statusFilter)
            }}
          />
          <select
            className="ldg-select"
            aria-label="Filter by reconciliation status"
            value={statusFilter}
            onChange={(e) => {
              const v = e.target.value
              setStatusFilter(v)
              void loadTransactions(query, v)
            }}
          >
            <option value="all">All statuses</option>
            <option value="matched">Matched</option>
            <option value="suggested">Suggested</option>
            <option value="needs_review">Needs review</option>
            <option value="unmatched">Unmatched</option>
          </select>
        </div>

        {loading ? (
          <div className="ldg-empty">Loading transactions…</div>
        ) : rows.length === 0 ? (
          <div className="ldg-empty">No transactions match the current filter.</div>
        ) : (
          <div className="ldg-table-wrap">
            <table className="ldg-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Direction</th>
                  <th>Status</th>
                  <th>Ref</th>
                  <th className="ldg-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((tx) => (
                  <tr key={tx.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{tx.date}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{tx.merchant}</div>
                      <div style={{ fontSize: 11.5, color: "var(--ldg-muted)" }}>{tx.description}</div>
                    </td>
                    <td>{tx.direction === "credit" ? "Credit (In)" : "Debit (Out)"}</td>
                    <td>
                      <span
                        className={`ldg-pill ldg-pill--${
                          tx.status === "needs_review" ? "review" : tx.status
                        }`}
                      >
                        {tx.status.replace("_", " ")}
                      </span>
                    </td>
                    <td>{tx.reference ?? "—"}</td>
                    <td className="ldg-num">{formatInr(tx.amountPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
