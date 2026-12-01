import { useEffect, useState } from "react"
import { formatInr } from "../lib/demo-data"

interface OverviewData {
  businessName: string
  isDemo: boolean
  totalCount: number
  matchedCount: number
  needsReviewCount: number
  unmatchedCount: number
  inflowsPaise: number
  outflowsPaise: number
  netMovementPaise: number
  unresolvedExceptionPaise: number
  progressPct: number
  receiptCount: number
}

interface ApiTx {
  id: string
  date: string
  merchant: string
  status: string
  amountPaise: number
}

export default function DashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [overview, setOverview] = useState<OverviewData | null>(null)
  const [exceptions, setExceptions] = useState<ApiTx[]>([])
  const [loading, setLoading] = useState(true)
  const [resetting, setResetting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [ovRes, txRes] = await Promise.all([
        fetch("/api/reconciliation/overview"),
        fetch("/api/transactions"),
      ])
      const ovJson = await ovRes.json()
      const txJson = await txRes.json()
      if (!ovRes.ok || ovJson.error) throw new Error(ovJson.error?.message || "Failed to load overview.")
      if (!txRes.ok || txJson.error) throw new Error(txJson.error?.message || "Failed to load transactions.")
      setOverview(ovJson.data)
      setExceptions((txJson.data.transactions as ApiTx[]).filter((t) => t.status !== "matched"))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const handleResetDemo = async () => {
    setResetting(true)
    setError(null)
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" })
      if (!res.ok) throw new Error("Failed to reset demo data.")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.")
    } finally {
      setResetting(false)
    }
  }

  return (
    <>
      <div className="ldg-page-head">
        <div>
          <h1>Overview</h1>
          <p className="ldg-page-sub">
            {overview
              ? `Derived from ${overview.totalCount} persisted transactions and ${overview.receiptCount} receipts.`
              : "Loading workspace summary…"}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="ldg-btn ldg-btn--outline"
            disabled={resetting}
            onClick={() => void handleResetDemo()}
          >
            {resetting ? "Resetting…" : "Reset demo"}
          </button>
          <button
            type="button"
            className="ldg-btn ldg-btn--brand"
            onClick={() => onNavigate("/app/reconciliation")}
          >
            Open reconciliation ({overview?.needsReviewCount ?? 0})
          </button>
        </div>
      </div>

      {error && (
        <div className="ldg-banner" role="alert" style={{ borderColor: "#b03a2e", color: "#8f261c" }}>
          {error}
        </div>
      )}

      {loading || !overview ? (
        <div className="ldg-card">
          <div className="ldg-empty">Loading overview metrics…</div>
        </div>
      ) : (
        <>
          <section className="ldg-kpi-grid" aria-label="Workspace key metrics">
            <div className="ldg-kpi ldg-kpi--dark">
              <div className="ldg-kpi-label">Reconciled</div>
              <div className="ldg-kpi-value">
                {overview.matchedCount} / {overview.totalCount}
              </div>
              <div className="ldg-kpi-meta">{overview.progressPct}% matched 1:1</div>
            </div>
            <div className="ldg-kpi">
              <div className="ldg-kpi-label">Needs review</div>
              <div className="ldg-kpi-value">{overview.needsReviewCount}</div>
              <div className="ldg-kpi-meta">Suggested or flagged matches</div>
            </div>
            <div className="ldg-kpi">
              <div className="ldg-kpi-label">Total inflows</div>
              <div className="ldg-kpi-value">{formatInr(overview.inflowsPaise)}</div>
              <div className="ldg-kpi-meta">Bank credits</div>
            </div>
            <div className="ldg-kpi">
              <div className="ldg-kpi-label">Unresolved outflows</div>
              <div className="ldg-kpi-value">{formatInr(overview.unresolvedExceptionPaise)}</div>
              <div className="ldg-kpi-meta">{overview.unmatchedCount} unmatched transactions</div>
            </div>
          </section>

          <section className="ldg-steps" aria-label="Close workflow milestones">
            <button type="button" className="ldg-step" onClick={() => onNavigate("/app/transactions")}>
              <span className="ldg-kpi-label">1. Bank CSV</span>
              <strong style={{ fontSize: 14 }}>{overview.totalCount} rows loaded</strong>
            </button>
            <button type="button" className="ldg-step" onClick={() => onNavigate("/app/receipts")}>
              <span className="ldg-kpi-label">2. Receipts</span>
              <strong style={{ fontSize: 14 }}>{overview.receiptCount} receipts</strong>
            </button>
            <button type="button" className="ldg-step" onClick={() => onNavigate("/app/reconciliation")}>
              <span className="ldg-kpi-label">3. Reconcile 1:1</span>
              <strong style={{ fontSize: 14 }}>
                {overview.needsReviewCount > 0 ? `${overview.needsReviewCount} to review` : "All reviewed ✓"}
              </strong>
            </button>
            <button type="button" className="ldg-step" onClick={() => onNavigate("/app/reports")}>
              <span className="ldg-kpi-label">4. Month-end report</span>
              <strong style={{ fontSize: 14 }}>Draft summary →</strong>
            </button>
          </section>

          <section className="ldg-card">
            <div className="ldg-card-head">
              <h2 className="ldg-card-title">Reconciliation progress</h2>
              <span className="ldg-page-sub" style={{ margin: 0 }}>
                {overview.matchedCount} confirmed · {overview.needsReviewCount} pending review ·{" "}
                {overview.unmatchedCount} unmatched
              </span>
            </div>
            <div
              className="ldg-progress-track"
              role="progressbar"
              aria-valuenow={overview.progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="ldg-progress-fill" style={{ width: `${overview.progressPct}%` }} />
            </div>
          </section>

          <section className="ldg-card">
            <div className="ldg-card-head">
              <h2 className="ldg-card-title">Items requiring attention</h2>
              <button
                type="button"
                className="ldg-btn ldg-btn--outline"
                onClick={() => onNavigate("/app/transactions")}
              >
                View all transactions
              </button>
            </div>
            {exceptions.length === 0 ? (
              <div className="ldg-empty">All transactions are reconciled.</div>
            ) : (
              <div className="ldg-table-wrap">
                <table className="ldg-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Merchant</th>
                      <th>Status</th>
                      <th className="ldg-num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exceptions.map((tx) => (
                      <tr key={tx.id}>
                        <td>{tx.date}</td>
                        <td>{tx.merchant}</td>
                        <td>
                          <span
                            className={`ldg-pill ldg-pill--${
                              tx.status === "needs_review" ? "review" : tx.status
                            }`}
                          >
                            {tx.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="ldg-num">{formatInr(tx.amountPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  )
}
