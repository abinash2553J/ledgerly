import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  validateAndNormalizeExtraction,
  type NormalizedReceiptExtraction,
} from "./receipt-schema"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PROMPT_PATH = path.resolve(__dirname, "../../prompts/receipt-extraction.md")

export interface ExtractionResult {
  provider: "gemini" | "demo_fixture"
  aiAvailable: boolean
  model: string
  extraction: NormalizedReceiptExtraction
}

function loadExtractionPrompt(): string {
  return fs.readFileSync(PROMPT_PATH, "utf8")
}

// shortcut: demo fixture returns deterministic null/review fields when GEMINI_API_KEY is absent; upgrade when key is configured
function buildDemoFixtureExtraction(originalFilename: string): ExtractionResult {
  const baseName = path.parse(originalFilename).name.replace(/[-_]+/g, " ").trim()
  const raw = JSON.stringify({
    document_type: "receipt",
    merchant: baseName ? `${baseName} (Demo Fixture)` : null,
    receipt_date: null,
    receipt_number: null,
    currency: "INR",
    subtotal: null,
    tax: null,
    discount: null,
    total: null,
    amount_paid: null,
    line_items: [],
    warnings: [
      "AI unavailable — demo extraction fixture used (GEMINI_API_KEY is not configured). Enter receipt date and total manually.",
    ],
    field_confidence: {
      merchant: 0.4,
      receipt_date: 0.0,
      total: 0.0,
      currency: 0.9,
    },
  })

  return {
    provider: "demo_fixture",
    aiAvailable: false,
    model: "demo-fixture",
    extraction: validateAndNormalizeExtraction(raw),
  }
}

export async function extractReceiptFromBuffer(params: {
  buffer: Buffer
  mimeType: string
  originalFilename: string
}): Promise<ExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return buildDemoFixtureExtraction(params.originalFilename)
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash"
  const systemPrompt = loadExtractionPrompt()
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 25_000)

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Extract structured bookkeeping fields from this receipt/invoice as JSON only.",
              },
              {
                inlineData: {
                  mimeType: params.mimeType,
                  data: params.buffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    })

    if (!response.ok) {
      throw new Error(`AI_PROVIDER_HTTP_${response.status}`)
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text
    if (!rawText) {
      throw new Error("AI_PROVIDER_EMPTY_RESPONSE")
    }

    return {
      provider: "gemini",
      aiAvailable: true,
      model,
      extraction: validateAndNormalizeExtraction(rawText),
    }
  } finally {
    clearTimeout(timeout)
  }
}
