import { useEffect, useState } from "react"
import { formatInr } from "../lib/demo-data"

interface ApiReport {
  id: string
  month: string
  generatedAt: string
  provider: "gemini" | "deterministic_demo"
  facts: {
    inflowsPaise: number
    outflowsPaise: number
    netMovementPaise: number
    totalCount: number
    matchedCount: number
    needsReviewCount: number
    unmatchedCount: number
    unresolvedExceptionPaise: number
    progressPct: number
  }
  narrative: {
    title: string
    executive_summary: string
    highlights: string[]
    items_to_review: { type: string; description: string; suggested_action: string }[]
    closing_note: string
  }
}

export default function ReportsPage() {
  const [month, setMonth] = useState("2026-09")
  const [report, setReport] = useState<ApiReport | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generate = async (targetMonth = month) => {
    setGenerating(true)
    setError(null)
    try {
      const res = await fetch("/api/reports/month-end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month: targetMonth }),
      })
      const json = await res.json()
      if (!res.ok || json.error) throw new Error(json.error?.message || "Report generation failed.")
      setReport(json.data.report)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate report.")
    } finally {
      setGenerating(false)
    }
  }

  useEffect(() => {
    void generate("2026-09")
  }, [])

  const handleCopyMarkdown = async () => {
    if (!report) return
    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(report.id)}/markdown`)
      const md = await res.text()
      await navigator.clipboard.writeText(md)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <div className="ldg-page-head">
        <div>
          <h1>Month-End Reports</h1>
          <p className="ldg-page-sub">
            Server-computed totals paired with a concise narrative summary.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="month"
            className="ldg-select"
            aria-label="Select report month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          <button
            type="button"
            className="ldg-btn ldg-btn--outline"
            disabled={generating}
            onClick={() => void generate(month)}
          >
            {generating ? "Generating…" : "Regenerate"}
          </button>
          {report && (
            <>
              <a
                href={`/api/reports/${encodeURIComponent(report.id)}/markdown`}
                download={`ledgerly-${report.month}.md`}
                className="ldg-btn ldg-btn--outline"
              >
                Download .md
              </a>
              <button type="button" className="ldg-btn ldg-btn--brand" onClick={handleCopyMarkdown}>
                {copied ? "Copied!" : "Copy Markdown"}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="ldg-banner" role="note">
        <strong>Disclaimer:</strong> Bookkeeping summary — not an audited financial statement or tax filing.
      </div>

      {error && (
        <div className="ldg-banner" role="alert" style={{ borderColor: "#b03a2e", color: "#8f261c" }}>
          {error}
        </div>
      )}

      {!report ? (
        <div className="ldg-card">
          <div className="ldg-empty">{generating ? "Computing report…" : "No report generated yet."}</div>
        </div>
      ) : (
        <>
          <section className="ldg-kpi-grid">
            <div className="ldg-kpi">
              <div className="ldg-kpi-label">Inflows</div>
              <div className="ldg-kpi-value">{formatInr(report.facts.inflowsPaise)}</div>
            </div>
            <div className="ldg-kpi">
              <div className="ldg-kpi-label">Outflows</div>
              <div className="ldg-kpi-value">{formatInr(report.facts.outflowsPaise)}</div>
            </div>
            <div className="ldg-kpi ldg-kpi--dark">
              <div className="ldg-kpi-label">Net movement</div>
              <div className="ldg-kpi-value">{formatInr(report.facts.netMovementPaise)}</div>
            </div>
            <div className="ldg-kpi">
              <div className="ldg-kpi-label">Reconciled rate</div>
              <div className="ldg-kpi-value">{report.facts.progressPct}%</div>
            </div>
          </section>

          <section className="ldg-card">
            <div className="ldg-card-head">
              <h2 className="ldg-card-title">{report.narrative.title}</h2>
              <span className="ldg-page-sub" style={{ margin: 0 }}>
                Provider: {report.provider} · Generated {new Date(report.generatedAt).toLocaleString("en-IN")}
              </span>
            </div>
            <p style={{ marginTop: 0, lineHeight: 1.55 }}>{report.narrative.executive_summary}</p>
            <ul style={{ paddingLeft: 18, margin: "12px 0" }}>
              {report.narrative.highlights.map((h, i) => (
                <li key={i} style={{ marginBottom: 4 }}>
                  {h}
                </li>
              ))}
            </ul>
            {report.narrative.items_to_review.length > 0 && (
              <>
                <h3 style={{ fontSize: 13.5, margin: "14px 0 8px" }}>Items to review</h3>
                <ul style={{ paddingLeft: 18, margin: 0 }}>
                  {report.narrative.items_to_review.map((item, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>
                      <strong>{item.type.replace("_", " ")}:</strong> {item.description} —{" "}
                      <em>{item.suggested_action}</em>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </>
      )}
    </>
  )
}
