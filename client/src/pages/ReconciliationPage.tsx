import { useEffect, useState } from "react"
import { formatInr } from "../lib/demo-data"

interface ApiCandidate {
  id: string
  transactionId: string
  receiptId: string
  score: number
  status: "suggested" | "needs_review" | "confirmed" | "rejected" | "reopened"
  evidence: {
    amountDeltaPaise: number
    dateDeltaDays: number | null
    merchantSimilarity: number
    duplicateReceiptWarning: boolean
    summary: string
  }
}

interface ApiTx {
  id: string
  date: string
  merchant: string
  description: string
  amountPaise: number
  direction: "debit" | "credit"
}

interface ApiReceipt {
  id: string
  originalFilename: string
  merchant: string | null
  receiptDate: string | null
  receiptNumber: string | null
  totalPaise: number | null
}

export default function ReconciliationPage() {
  const [candidates, setCandidates] = useState<ApiCandidate[]>([])
  const [transactions, setTransactions] = useState<ApiTx[]>([])
  const [receipts, setReceipts] = useState<ApiReceipt[]>([])
  const [queueFilter, setQueueFilter] = useState<"pending" | "confirmed" | "all">("pending")
  const [selectedId, setSelectedId] = useState<string>("")
  const [confirmReadyId, setConfirmReadyId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const loadAll = async () => {
    setLoading(true)
    setError(null)
    try {
      const [cRes, tRes, rRes] = await Promise.all([
        fetch("/api/reconciliation/candidates"),
        fetch("/api/transactions"),
        fetch("/api/receipts"),
      ])
      const [cJson, tJson, rJson] = await Promise.all([cRes.json(), tRes.json(), rRes.json()])
      const list = cJson.data.candidates as ApiCandidate[]
      setCandidates(list)
      setTransactions(tJson.data.transactions)
      setReceipts(rJson.data.receipts)
      if (!selectedId && list.length > 0) setSelectedId(list[0].id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reconciliation queue.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const visibleCandidates = candidates.filter((c) => {
    if (queueFilter === "pending") return c.status === "suggested" || c.status === "needs_review" || c.status === "reopened"
    if (queueFilter === "confirmed") return c.status === "confirmed"
    return true
  })

  const selected = visibleCandidates.find((c) => c.id === selectedId) ?? visibleCandidates[0] ?? null
  const tx = selected ? transactions.find((t) => t.id === selected.transactionId) : undefined
  const rcpt = selected ? receipts.find((r) => r.id === selected.receiptId) : undefined
  const pendingCount = candidates.filter(
    (c) => c.status === "suggested" || c.status === "needs_review" || c.status === "reopened",
  ).length

  const handleAction = async (matchId: string, action: "confirm" | "reject" | "reopen") => {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const headers: Record<string, string> = {}
      if (action === "confirm") {
        headers["Idempotency-Key"] = `confirm-${matchId}`
      }
      const res = await fetch(`/api/reconciliation/${encodeURIComponent(matchId)}/${action}`, {
        method: "POST",
        headers,
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error?.message || `Action ${action} failed.`)
      setConfirmReadyId(null)
      setNotice(`Match ${action}ed.`)
      await loadAll()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="ldg-page-head">
        <div>
          <h1>Reconciliation</h1>
          <p className="ldg-page-sub">
            One-to-one candidate matches ranked by deterministic rules. Human confirmation required.
          </p>
        </div>
        <button
          type="button"
          className="ldg-btn ldg-btn--outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await fetch("/api/reconciliation/run", { method: "POST" })
            await loadAll()
            setBusy(false)
          }}
        >
          Recompute candidates
        </button>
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
        <section className="ldg-card" aria-label="Candidate match queue">
          <div className="ldg-card-head">
            <h2 className="ldg-card-title">
              {queueFilter === "pending"
                ? `Pending review (${pendingCount})`
                : `Candidates (${visibleCandidates.length})`}
            </h2>
            <select
              className="ldg-select"
              aria-label="Filter candidate queue"
              value={queueFilter}
              onChange={(e) => setQueueFilter(e.target.value as "pending" | "confirmed" | "all")}
            >
              <option value="pending">Pending ({pendingCount})</option>
              <option value="confirmed">Confirmed</option>
              <option value="all">All ({candidates.length})</option>
            </select>
          </div>
          {loading ? (
            <div className="ldg-empty">Loading candidates…</div>
          ) : visibleCandidates.length === 0 ? (
            <div className="ldg-empty">
              {queueFilter === "pending"
                ? "All suggested matches reviewed. Generate your month-end summary in Reports."
                : "No candidates in this view."}
            </div>
          ) : (
            <div className="ldg-table-wrap">
              <table className="ldg-table">
                <thead>
                  <tr>
                    <th>Transaction</th>
                    <th>Score</th>
                    <th>Status</th>
                    <th className="ldg-num">Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCandidates.map((cand) => {
                    const rowTx = transactions.find((t) => t.id === cand.transactionId)
                    const isSel = cand.id === selected?.id
                    const pill =
                      cand.status === "confirmed"
                        ? "ldg-pill--matched"
                        : cand.status === "suggested"
                          ? "ldg-pill--suggested"
                          : cand.status === "rejected"
                            ? "ldg-pill--unmatched"
                            : "ldg-pill--review"
                    return (
                      <tr
                        key={cand.id}
                        style={isSel ? { background: "var(--ldg-surface-alt)" } : undefined}
                      >
                        <td>
                          <div style={{ fontWeight: 500 }}>{rowTx?.merchant ?? cand.transactionId}</div>
                          <div style={{ fontSize: 11.5, color: "var(--ldg-muted)" }}>
                            {rowTx ? formatInr(rowTx.amountPaise) : "—"} · {rowTx?.date}
                          </div>
                        </td>
                        <td style={{ fontVariantNumeric: "tabular-nums" }}>{cand.score}/100</td>
                        <td>
                          <span className={`ldg-pill ${pill}`}>{cand.status.replace("_", " ")}</span>
                        </td>
                        <td className="ldg-num">
                          <button
                            type="button"
                            className="ldg-btn ldg-btn--outline"
                            onClick={() => {
                              setSelectedId(cand.id)
                              setConfirmReadyId(null)
                            }}
                          >
                            {isSel ? "Inspecting" : "Inspect"}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ldg-card" aria-label="Side-by-side match evidence">
          <div className="ldg-card-head">
            <h2 className="ldg-card-title">Side-by-side evidence</h2>
          </div>

          {selected && tx && rcpt ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="ldg-banner">{selected.evidence.summary}</div>
              <div className="ldg-kpi">
                <div className="ldg-kpi-label">Bank transaction ({tx.date})</div>
                <div style={{ fontWeight: 600, marginTop: 4 }}>{tx.merchant}</div>
                <div style={{ fontSize: 12, color: "var(--ldg-muted)" }}>{tx.description}</div>
                <div style={{ marginTop: 6, fontWeight: 600 }}>{formatInr(tx.amountPaise)}</div>
              </div>
              <div className="ldg-kpi">
                <div className="ldg-kpi-label">Candidate receipt ({rcpt.receiptDate ?? "—"})</div>
                <div style={{ fontWeight: 600, marginTop: 4 }}>{rcpt.merchant ?? "Unverified"}</div>
                <div style={{ fontSize: 12, color: "var(--ldg-muted)" }}>
                  {rcpt.originalFilename} · Invoice {rcpt.receiptNumber ?? "—"}
                </div>
                <div style={{ marginTop: 6, fontWeight: 600 }}>
                  {rcpt.totalPaise !== null ? formatInr(rcpt.totalPaise) : "—"}
                </div>
              </div>
              <p className="ldg-page-sub" style={{ margin: 0 }}>
                Heuristic score: {selected.score}/100 · Amount delta:{" "}
                {formatInr(selected.evidence.amountDeltaPaise)} · Date delta:{" "}
                {selected.evidence.dateDeltaDays ?? "—"}d
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                {selected.status === "confirmed" ? (
                  <button
                    type="button"
                    className="ldg-btn ldg-btn--outline"
                    disabled={busy}
                    onClick={() => void handleAction(selected.id, "reopen")}
                  >
                    Reopen match
                  </button>
                ) : (
                  <>
                    {confirmReadyId === selected.id ? (
                      <>
                        <button
                          type="button"
                          className="ldg-btn ldg-btn--brand"
                          disabled={busy}
                          onClick={() => void handleAction(selected.id, "confirm")}
                        >
                          {busy ? "Confirming…" : "Confirm 1:1 match now"}
                        </button>
                        <button
                          type="button"
                          className="ldg-btn ldg-btn--outline"
                          disabled={busy}
                          onClick={() => setConfirmReadyId(null)}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="ldg-btn ldg-btn--brand"
                        disabled={busy || selected.status === "rejected"}
                        onClick={() => setConfirmReadyId(selected.id)}
                      >
                        Review & confirm
                      </button>
                    )}
                    {selected.status !== "rejected" && (
                      <button
                        type="button"
                        className="ldg-btn ldg-btn--outline"
                        disabled={busy}
                        onClick={() => void handleAction(selected.id, "reject")}
                      >
                        Reject
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="ldg-empty">Select a candidate to inspect evidence.</div>
          )}
        </section>
      </div>
    </>
  )
}
