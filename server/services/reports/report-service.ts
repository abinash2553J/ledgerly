import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { z } from "zod"
import {
  DEMO_BUSINESS_NAME,
  getWorkspaceOverview,
  listTransactions,
  saveReport,
  type StoredReport,
} from "../../repositories/workspace-store"
import { stripMarkdownFences } from "../ai/receipt-schema"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPORT_PROMPT_PATH = path.resolve(__dirname, "../../prompts/report-generation.md")

const reportNarrativeSchema = z.object({
  title: z.string().min(1),
  executive_summary: z.string().min(1),
  highlights: z.array(z.string()).default([]),
  items_to_review: z
    .array(
      z.object({
        type: z.string(),
        description: z.string(),
        suggested_action: z.string(),
      }),
    )
    .default([]),
  closing_note: z.string().min(1),
})

function formatInrServer(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100)
}

function buildDeterministicNarrative(
  month: string,
  facts: StoredReport["facts"],
): StoredReport["narrative"] {
  return {
    title: `Month-end summary — ${month}`,
    executive_summary: `${DEMO_BUSINESS_NAME} recorded ${formatInrServer(facts.inflowsPaise)} in inflows and ${formatInrServer(facts.outflowsPaise)} in outflows (net movement ${formatInrServer(facts.netMovementPaise)}). ${facts.matchedCount} of ${facts.totalCount} transactions (${facts.progressPct}%) are confirmed 1:1.`,
    highlights: [
      `Confirmed 1:1 matches: ${facts.matchedCount} / ${facts.totalCount}`,
      `Pending review or unmatched items: ${facts.needsReviewCount + facts.unmatchedCount}`,
      `Unresolved debit exception value: ${formatInrServer(facts.unresolvedExceptionPaise)}`,
    ],
    items_to_review: facts.exceptions.slice(0, 5).map((ex) => ({
      type: "needs_review",
      description: `${ex.date} · ${ex.merchant} (${formatInrServer(ex.amountPaise)}) — ${ex.reason}`,
      suggested_action: "Inspect candidate or upload missing receipt in Reconciliation.",
    })),
    closing_note:
      "Operational bookkeeping summary — not an audited financial statement or tax filing.",
  }
}

export async function generateMonthEndReport(month: string): Promise<StoredReport> {
  const overview = getWorkspaceOverview(month)
  const monthTx = listTransactions().filter((t) => t.date.startsWith(month))
  const exceptions = monthTx
    .filter((t) => t.status !== "matched")
    .map((t) => ({
      id: t.id,
      date: t.date,
      merchant: t.merchant,
      amountPaise: t.amountPaise,
      reason: t.status === "unmatched" ? "No matched receipt" : "Pending review",
    }))

  const facts: StoredReport["facts"] = {
    inflowsPaise: overview.inflowsPaise,
    outflowsPaise: overview.outflowsPaise,
    netMovementPaise: overview.netMovementPaise,
    totalCount: overview.totalCount,
    matchedCount: overview.matchedCount,
    needsReviewCount: overview.needsReviewCount,
    unmatchedCount: overview.unmatchedCount,
    unresolvedExceptionPaise: overview.unresolvedExceptionPaise,
    progressPct: overview.progressPct,
    exceptions,
  }

  let provider: StoredReport["provider"] = "deterministic_demo"
  let narrative = buildDeterministicNarrative(month, facts)

  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (apiKey) {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash"
    const prompt = fs.readFileSync(REPORT_PROMPT_PATH, "utf8")
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20_000)

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: JSON.stringify({
                    business: DEMO_BUSINESS_NAME,
                    month,
                    currency: "INR",
                    inflows: formatInrServer(facts.inflowsPaise),
                    outflows: formatInrServer(facts.outflowsPaise),
                    net_movement: formatInrServer(facts.netMovementPaise),
                    total_transactions: facts.totalCount,
                    confirmed_matches: facts.matchedCount,
                    needs_review: facts.needsReviewCount,
                    unmatched: facts.unmatchedCount,
                    unresolved_exception_value: formatInrServer(facts.unresolvedExceptionPaise),
                    exceptions: facts.exceptions.map((e) => ({
                      date: e.date,
                      merchant: e.merchant,
                      amount: formatInrServer(e.amountPaise),
                      reason: e.reason,
                    })),
                  }),
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      })

      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
        }
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text
        if (text) {
          const parsed = reportNarrativeSchema.safeParse(JSON.parse(stripMarkdownFences(text)))
          if (parsed.success) {
            narrative = parsed.data
            provider = "gemini"
          }
        }
      }
    } catch {
      // Fall back to deterministic summary if Gemini times out or errors.
    } finally {
      clearTimeout(timeout)
    }
  }

  const report: StoredReport = {
    id: `rep-${crypto.randomUUID().slice(0, 8)}`,
    month,
    generatedAt: new Date().toISOString(),
    provider,
    facts,
    narrative,
  }
  saveReport(report)
  return report
}

export function renderReportMarkdown(report: StoredReport): string {
  const { facts, narrative } = report
  return [
    `# ${narrative.title}`,
    "",
    `Generated: ${report.generatedAt} · Provider: ${report.provider}`,
    "",
    `> Bookkeeping summary — not an audited financial statement or tax filing.`,
    "",
    narrative.executive_summary,
    "",
    "## Computed Totals (Server-Verified)",
    `- **Total Inflows:** ${formatInrServer(facts.inflowsPaise)}`,
    `- **Total Outflows:** ${formatInrServer(facts.outflowsPaise)}`,
    `- **Net Movement:** ${formatInrServer(facts.netMovementPaise)}`,
    `- **Reconciled:** ${facts.matchedCount} / ${facts.totalCount} (${facts.progressPct}%)`,
    `- **Unresolved Exception Value:** ${formatInrServer(facts.unresolvedExceptionPaise)}`,
    "",
    "## Items to Review",
    ...(narrative.items_to_review.length > 0
      ? narrative.items_to_review.map((i) => `- **${i.type}**: ${i.description} — *${i.suggested_action}*`)
      : ["- None"]),
    "",
    narrative.closing_note,
  ].join("\n")
}
