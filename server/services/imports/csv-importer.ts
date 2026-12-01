import { isValidIsoDate, rupeesStringToPaise } from "../ai/receipt-schema"

export interface ParsedCsvRow {
  rowNumber: number
  date: string
  description: string
  merchant: string
  direction: "debit" | "credit"
  amountPaise: number
  reference: string | null
  sourceRow: Record<string, string>
}

export interface CsvRowError {
  rowNumber: number
  message: string
}

export interface CsvPreviewResult {
  totalRows: number
  validRows: ParsedCsvRow[]
  errors: CsvRowError[]
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim())
      current = ""
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidIsoDate(trimmed) ? trimmed : null
  }
  const dmy = trimmed.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/)
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2]}-${dmy[1]}`
    return isValidIsoDate(iso) ? iso : null
  }
  return null
}

function parseMoneyField(raw: string): { signedPaise: number | null; isNegative: boolean } {
  const cleaned = raw.replace(/[₹,\s]/g, "")
  if (!cleaned) return { signedPaise: null, isNegative: false }
  const isNegative = cleaned.startsWith("-")
  const unsigned = cleaned.replace(/^[+-]/, "")
  const paise = rupeesStringToPaise(unsigned)
  if (paise === null || paise <= 0) return { signedPaise: null, isNegative }
  return { signedPaise: isNegative ? -paise : paise, isNegative }
}

function deriveMerchant(description: string): string {
  const parts = description
    .split(/[/|]/)
    .map((p) => p.trim())
    .filter((p) => p && !/^(upi|neft|imps|pos|dr|cr)$/i.test(p))
  return (parts[0] ?? description).slice(0, 80)
}

export function parseBankStatementCsv(csvText: string): CsvPreviewResult {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0)

  if (lines.length < 2) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [{ rowNumber: 1, message: "CSV must include a header row and at least one data row." }],
    }
  }

  const rawHeaders = splitCsvLine(lines[0])
  const headers = rawHeaders.map((h) => h.toLowerCase().replace(/\s+/g, "_"))

  const findIdx = (names: string[]) => headers.findIndex((h) => names.includes(h))
  const dateIdx = findIdx(["date", "transaction_date", "txn_date"])
  const descIdx = findIdx(["description", "narration", "details", "merchant"])
  const amountIdx = findIdx(["amount", "signed_amount"])
  const debitIdx = findIdx(["debit", "withdrawal", "dr"])
  const creditIdx = findIdx(["credit", "deposit", "cr"])
  const dirIdx = findIdx(["direction", "type", "dr_cr"])
  const refIdx = findIdx(["reference", "ref", "utr"])

  if (dateIdx === -1 || descIdx === -1 || (amountIdx === -1 && debitIdx === -1 && creditIdx === -1)) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          rowNumber: 1,
          message:
            "Missing required columns. Expected date, description, and amount (or debit/credit).",
        },
      ],
    }
  }

  const validRows: ParsedCsvRow[] = []
  const errors: CsvRowError[] = []

  for (let i = 1; i < lines.length; i += 1) {
    const rowNumber = i + 1
    const cells = splitCsvLine(lines[i])
    if (cells.length !== rawHeaders.length) {
      errors.push({ rowNumber, message: `Malformed row: expected ${rawHeaders.length} columns, got ${cells.length}.` })
      continue
    }

    const sourceRow: Record<string, string> = {}
    rawHeaders.forEach((h, idx) => {
      sourceRow[h] = cells[idx]
    })

    const isoDate = normalizeDate(cells[dateIdx])
    if (!isoDate) {
      errors.push({ rowNumber, message: `Invalid date "${cells[dateIdx]}".` })
      continue
    }

    const description = cells[descIdx].trim()
    if (!description) {
      errors.push({ rowNumber, message: "Description cannot be empty." })
      continue
    }

    let amountPaise: number | null = null
    let direction: "debit" | "credit" | null = null

    if (amountIdx !== -1) {
      const parsed = parseMoneyField(cells[amountIdx])
      if (parsed.signedPaise === null) {
        errors.push({ rowNumber, message: `Invalid amount "${cells[amountIdx]}".` })
        continue
      }
      amountPaise = Math.abs(parsed.signedPaise)
      const explicitDir = dirIdx !== -1 ? cells[dirIdx].toLowerCase() : ""
      if (explicitDir === "credit" || explicitDir === "cr") direction = "credit"
      else if (explicitDir === "debit" || explicitDir === "dr") direction = "debit"
      else direction = parsed.isNegative ? "debit" : "credit"
    } else {
      const debit = debitIdx !== -1 ? parseMoneyField(cells[debitIdx]) : { signedPaise: null, isNegative: false }
      const credit = creditIdx !== -1 ? parseMoneyField(cells[creditIdx]) : { signedPaise: null, isNegative: false }
      if (debit.signedPaise && credit.signedPaise) {
        errors.push({ rowNumber, message: "Row has both debit and credit values." })
        continue
      }
      if (debit.signedPaise) {
        amountPaise = Math.abs(debit.signedPaise)
        direction = "debit"
      } else if (credit.signedPaise) {
        amountPaise = Math.abs(credit.signedPaise)
        direction = "credit"
      } else {
        errors.push({ rowNumber, message: "Missing valid debit or credit amount." })
        continue
      }
    }

    const reference = refIdx !== -1 && cells[refIdx].trim() ? cells[refIdx].trim() : null

    validRows.push({
      rowNumber,
      date: isoDate,
      description,
      merchant: deriveMerchant(description),
      direction,
      amountPaise,
      reference,
      sourceRow,
    })
  }

  return {
    totalRows: lines.length - 1,
    validRows,
    errors,
  }
}
