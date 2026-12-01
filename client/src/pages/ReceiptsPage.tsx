import { useEffect, useState, type FormEvent } from "react"
import { formatInr } from "../lib/demo-data"

interface ApiReceipt {
  id: string
  originalFilename: string
  mimeType: string
  merchant: string | null
  receiptDate: string | null
  receiptNumber: string | null
  totalPaise: number | null
  taxPaise: number | null
  warnings: string[]
  extractionStatus: "needs_review" | "complete"
  extractionConfidence: number | null
  provider: "gemini" | "demo_fixture" | "seeded_demo"
  userCorrected: boolean
  hasFile: boolean
}

function rupeesInputToPaise(input: string): number | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null
  const [whole, frac = ""] = trimmed.split(".")
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"))
}

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<ApiReceipt[]>([])
  const [statusFilter, setStatusFilter] = useState<"all" | "complete" | "needs_review">("all")
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [editMerchant, setEditMerchant] = useState("")
  const [editDate, setEditDate] = useState("")
  const [editNumber, setEditNumber] = useState("")
  const [editTotal, setEditTotal] = useState("")

  const loadReceipts = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/receipts")
      const json = await res.json()
      if (!res.ok || json.error) {
        throw new Error(json.error?.message || "Failed to load receipts.")
      }
      setReceipts(json.data.receipts)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load receipts.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadReceipts()
  }, [])

  const selected = receipts.find((r) => r.id === selectedId) ?? null

  const selectReceipt = (r: ApiReceipt) => {
    setSelectedId(r.id)
    setEditMerchant(r.merchant ?? "")
    setEditDate(r.receiptDate ?? "")
    setEditNumber(r.receiptNumber ?? "")
    setEditTotal(r.totalPaise !== null ? (r.totalPaise / 100).toFixed(2) : "")
    setError(null)
    setNotice(null)
  }

  const handleUpload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setError(null)
    setNotice(null)
    try {
      const form = new FormData()
      form.append("file", file)
      const res = await fetch("/api/receipts", { method: "POST", body: form })
      const json = await res.json()
      if (!res.ok || json.error) {
        throw new Error(json.error?.message || "Receipt upload failed.")
      }
      const created: ApiReceipt = json.data.receipt
      setReceipts((prev) => [created, ...prev])
      selectReceipt(created)
      setNotice(
        json.data.aiAvailable
          ? `Extracted "${created.originalFilename}" with Gemini.`
          : `Uploaded "${created.originalFilename}" in AI-unavailable demo fixture mode. Review and enter missing fields.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.")
    } finally {
      setUploading(false)
    }
  }

  const handleSaveCorrection = async (e: FormEvent) => {
    e.preventDefault()
    if (!selected) return

    const totalPaise = editTotal.trim() ? rupeesInputToPaise(editTotal) : null
    if (editTotal.trim() && (totalPaise === null || totalPaise <= 0)) {
      setError("Total must be a positive INR amount (up to 2 decimals).")
      return
    }

    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`/api/receipts/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant: editMerchant.trim() || null,
          receiptDate: editDate.trim() || null,
          receiptNumber: editNumber.trim() || null,
          totalPaise,
        }),
      })
      const json = await res.json()
      if (!res.ok || json.error) {
        throw new Error(json.error?.message || "Failed to update receipt.")
      }
      const updated: ApiReceipt = json.data.receipt
      setReceipts((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      selectReceipt(updated)
      setNotice("Receipt fields saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.")
    } finally {
      setSaving(false)
    }
  }

  const visible = receipts.filter((r) =>
    statusFilter === "all" ? true : r.extractionStatus === statusFilter,
  )

  return (
    <>
      <div className="ldg-page-head">
        <div>
          <h1>Receipts</h1>
          <p className="ldg-page-sub">
            Upload JPG, PNG, WebP, or PDF receipts (max 10 MB). Uncertain fields stay null for review.
          </p>
        </div>
        <label className="ldg-btn ldg-btn--brand" style={{ cursor: uploading ? "wait" : "pointer" }}>
          {uploading ? "Extracting…" : "Upload receipt"}
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf"
            disabled={uploading}
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              void handleUpload(file)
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

      <div className="ldg-split">
        <section className="ldg-card">
          <div className="ldg-toolbar">
            <select
              className="ldg-select"
              aria-label="Filter receipts by extraction status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | "complete" | "needs_review")}
            >
              <option value="all">All receipts ({receipts.length})</option>
              <option value="complete">Complete</option>
              <option value="needs_review">Needs review</option>
            </select>
          </div>

          {loading ? (
            <div className="ldg-empty">Loading receipts…</div>
          ) : visible.length === 0 ? (
            <div className="ldg-empty">No receipts match this filter.</div>
          ) : (
            <div className="ldg-table-wrap">
              <table className="ldg-table">
                <thead>
                  <tr>
                    <th>File / Merchant</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="ldg-num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((rcpt) => {
                    const isSel = rcpt.id === selected?.id
                    return (
                      <tr
                        key={rcpt.id}
                        style={{
                          cursor: "pointer",
                          background: isSel ? "var(--ldg-surface-alt)" : undefined,
                        }}
                        onClick={() => selectReceipt(rcpt)}
                      >
                        <td>
                          <div style={{ fontWeight: 500 }}>{rcpt.merchant ?? "Unverified"}</div>
                          <div style={{ fontSize: 11.5, color: "var(--ldg-muted)" }}>
                            {rcpt.originalFilename}
                          </div>
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{rcpt.receiptDate ?? "—"}</td>
                        <td>
                          <span
                            className={`ldg-pill ${
                              rcpt.extractionStatus === "complete"
                                ? "ldg-pill--matched"
                                : "ldg-pill--review"
                            }`}
                          >
                            {rcpt.extractionStatus.replace("_", " ")}
                          </span>
                        </td>
                        <td className="ldg-num">
                          {rcpt.totalPaise !== null ? formatInr(rcpt.totalPaise) : "—"}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ldg-card" aria-label="Receipt extraction review">
          <div className="ldg-card-head">
            <h2 className="ldg-card-title">Extraction review</h2>
            {selected?.hasFile && (
              <a
                href={`/api/receipts/${encodeURIComponent(selected.id)}/file`}
                target="_blank"
                rel="noreferrer"
                className="ldg-btn ldg-btn--outline"
              >
                Open file
              </a>
            )}
          </div>

          {!selected ? (
            <div className="ldg-empty">Select a receipt to inspect or correct extracted fields.</div>
          ) : (
            <form onSubmit={handleSaveCorrection} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ldg-banner">
                Source: <strong>{selected.provider.replace("_", " ")}</strong>
                {selected.extractionConfidence !== null &&
                  ` · Confidence ${(selected.extractionConfidence * 100).toFixed(0)}%`}
                {selected.userCorrected && " · User corrected"}
              </div>

              {selected.warnings.length > 0 && (
                <div className="ldg-banner" style={{ borderColor: "#d97706", color: "#8a4b00" }}>
                  {selected.warnings.join(" ")}
                </div>
              )}

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                <span>Merchant</span>
                <input
                  className="ldg-input"
                  style={{ maxWidth: "none" }}
                  value={editMerchant}
                  onChange={(e) => setEditMerchant(e.target.value)}
                  placeholder="Merchant name"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                <span>Receipt date (YYYY-MM-DD)</span>
                <input
                  className="ldg-input"
                  style={{ maxWidth: "none" }}
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  placeholder="2026-09-28"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                <span>Invoice / receipt number</span>
                <input
                  className="ldg-input"
                  style={{ maxWidth: "none" }}
                  value={editNumber}
                  onChange={(e) => setEditNumber(e.target.value)}
                  placeholder="INV-4421"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
                <span>Total (INR)</span>
                <input
                  className="ldg-input"
                  style={{ maxWidth: "none" }}
                  value={editTotal}
                  onChange={(e) => setEditTotal(e.target.value)}
                  placeholder="4850.00"
                />
              </label>

              <button type="submit" className="ldg-btn ldg-btn--brand" disabled={saving}>
                {saving ? "Saving…" : "Save corrections"}
              </button>
            </form>
          )}
        </section>
      </div>
    </>
  )
}
