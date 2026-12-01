export interface MatchEvidence {
  amountScore: number
  merchantScore: number
  dateScore: number
  directionScore: number
  amountDeltaPaise: number
  dateDeltaDays: number | null
  merchantSimilarity: number
  duplicateReceiptWarning: boolean
  summary: string
}

export interface MatchCandidateInput {
  transaction: {
    id: string
    date: string
    description: string
    merchant: string
    direction: "debit" | "credit"
    amountPaise: number
  }
  receipt: {
    id: string
    merchant: string | null
    receiptDate: string | null
    totalPaise: number | null
  }
  duplicateReceiptIds: Set<string>
}

const TOKEN_ALIASES: Record<string, string> = {
  stationers: "stationery",
  stationery: "stationery",
  corporation: "corp",
  corp: "corp",
  limited: "ltd",
  ltd: "ltd",
  private: "pvt",
  pvt: "pvt",
  express: "express",
  courier: "courier",
}

const STOP_WORDS = new Set(["upi", "dr", "cr", "pos", "neft", "imps", "inv", "india", "bengaluru", "pvt", "ltd"])

export function normalizeMerchantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
    .map((t) => TOKEN_ALIASES[t] ?? t)
}

export function computeMerchantSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeMerchantTokens(a))
  const tokensB = new Set(normalizeMerchantTokens(b))
  if (tokensA.size === 0 || tokensB.size === 0) return 0

  let overlap = 0
  for (const t of tokensA) {
    if (tokensB.has(t)) {
      overlap += 1
      continue
    }
    for (const u of tokensB) {
      if (t.length >= 4 && u.length >= 4 && (t.startsWith(u.slice(0, 4)) || u.startsWith(t.slice(0, 4)))) {
        overlap += 0.8
        break
      }
    }
  }
  const denom = Math.max(tokensA.size, tokensB.size)
  return Math.min(1, overlap / denom)
}

function diffDays(isoA: string, isoB: string): number {
  const a = Date.parse(`${isoA}T00:00:00Z`)
  const b = Date.parse(`${isoB}T00:00:00Z`)
  return Math.round(Math.abs(a - b) / 86_400_000)
}

export function scoreMatchCandidate(input: MatchCandidateInput): {
  eligible: boolean
  score: number
  status: "suggested" | "needs_review" | null
  evidence: MatchEvidence
} {
  const { transaction: tx, receipt: rcpt, duplicateReceiptIds } = input

  // Direction conflict: a purchase receipt does not normally match a credit/inflow row.
  if (tx.direction === "credit") {
    return {
      eligible: false,
      score: 0,
      status: null,
      evidence: {
        amountScore: 0,
        merchantScore: 0,
        dateScore: 0,
        directionScore: 0,
        amountDeltaPaise: 0,
        dateDeltaDays: null,
        merchantSimilarity: 0,
        duplicateReceiptWarning: false,
        summary: "Direction conflict: bank credit cannot auto-match a purchase receipt.",
      },
    }
  }

  if (rcpt.totalPaise === null) {
    return {
      eligible: false,
      score: 0,
      status: null,
      evidence: {
        amountScore: 0,
        merchantScore: 0,
        dateScore: 0,
        directionScore: 5,
        amountDeltaPaise: tx.amountPaise,
        dateDeltaDays: null,
        merchantSimilarity: 0,
        duplicateReceiptWarning: false,
        summary: "Receipt total is missing; review receipt before matching.",
      },
    }
  }

  const amountDeltaPaise = Math.abs(tx.amountPaise - rcpt.totalPaise)
  const relDelta = tx.amountPaise > 0 ? amountDeltaPaise / tx.amountPaise : 1
  let amountScore = 0
  if (amountDeltaPaise === 0) {
    amountScore = 55
  } else if (relDelta <= 0.2 || amountDeltaPaise <= 60_000) {
    amountScore = 25
  }

  const merchantSimilarity = rcpt.merchant
    ? computeMerchantSimilarity(`${tx.merchant} ${tx.description}`, rcpt.merchant)
    : 0
  const merchantScore = Math.round(merchantSimilarity * 25)

  // Guard against matching completely unrelated merchants even on same amount/day.
  if (rcpt.merchant && merchantSimilarity < 0.25 && amountDeltaPaise > 0) {
    return {
      eligible: false,
      score: 0,
      status: null,
      evidence: {
        amountScore,
        merchantScore,
        dateScore: 0,
        directionScore: 5,
        amountDeltaPaise,
        dateDeltaDays: rcpt.receiptDate ? diffDays(tx.date, rcpt.receiptDate) : null,
        merchantSimilarity,
        duplicateReceiptWarning: false,
        summary: "Merchant mismatch.",
      },
    }
  }

  let dateDeltaDays: number | null = null
  let dateScore = 0
  if (rcpt.receiptDate) {
    dateDeltaDays = diffDays(tx.date, rcpt.receiptDate)
    if (dateDeltaDays === 0) dateScore = 15
    else if (dateDeltaDays <= 2) dateScore = 12
    else if (dateDeltaDays <= 5) dateScore = 7
    else if (dateDeltaDays <= 10) dateScore = 2
  }

  const directionScore = 5
  const rawScore = amountScore + merchantScore + dateScore + directionScore
  const duplicateReceiptWarning = duplicateReceiptIds.has(rcpt.id)

  // If merchant doesn't match at all (e.g. Grocery Mart vs Pharmacy), cap below high-confidence.
  const score =
    rcpt.merchant && merchantSimilarity === 0 ? Math.min(rawScore, 60) : rawScore

  if (score < 55) {
    return {
      eligible: false,
      score,
      status: null,
      evidence: {
        amountScore,
        merchantScore,
        dateScore,
        directionScore,
        amountDeltaPaise,
        dateDeltaDays,
        merchantSimilarity,
        duplicateReceiptWarning,
        summary: "Score below threshold.",
      },
    }
  }

  const status: "suggested" | "needs_review" =
    score >= 80 && amountDeltaPaise === 0 && !duplicateReceiptWarning && merchantSimilarity >= 0.5
      ? "suggested"
      : "needs_review"

  const reasons: string[] = []
  reasons.push(
    amountDeltaPaise === 0
      ? "Exact amount match"
      : `Amount differs by ₹${(amountDeltaPaise / 100).toFixed(2)}`,
  )
  if (dateDeltaDays !== null) {
    reasons.push(dateDeltaDays === 0 ? "same date" : `${dateDeltaDays}-day date delta`)
  }
  if (merchantSimilarity >= 0.5) reasons.push("strong merchant match")
  else if (merchantSimilarity > 0) reasons.push("partial merchant match")
  else reasons.push("merchant mismatch")
  if (duplicateReceiptWarning) reasons.push("possible duplicate receipt")

  return {
    eligible: true,
    score,
    status,
    evidence: {
      amountScore,
      merchantScore,
      dateScore,
      directionScore,
      amountDeltaPaise,
      dateDeltaDays,
      merchantSimilarity: Number(merchantSimilarity.toFixed(2)),
      duplicateReceiptWarning,
      summary: `${reasons.join(", ")}.`,
    },
  }
}

export function findDuplicateReceiptIds(
  receipts: { id: string; merchant: string | null; receiptDate: string | null; totalPaise: number | null }[],
): Set<string> {
  const groups = new Map<string, string[]>()
  for (const r of receipts) {
    if (!r.merchant || !r.receiptDate || r.totalPaise === null) continue
    const key = `${normalizeMerchantTokens(r.merchant).join(" ")}|${r.receiptDate}|${r.totalPaise}`
    const list = groups.get(key) ?? []
    list.push(r.id)
    groups.set(key, list)
  }
  const dupes = new Set<string>()
  for (const ids of groups.values()) {
    if (ids.length > 1) {
      for (const id of ids) dupes.add(id)
    }
  }
  return dupes
}
