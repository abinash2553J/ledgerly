import path from "node:path"
import express, { type NextFunction, type Request, type Response } from "express"
import multer from "multer"
import { z } from "zod"
import {
  createReceiptFromUpload,
  getReceipt,
  listReceipts,
  readPrivateReceiptFile,
  updateReceiptFields,
} from "../repositories/receipt-store"
import { recomputeCandidates } from "../repositories/workspace-store"
import { extractReceiptFromBuffer } from "../services/ai/receipt-extractor"
import { isValidIsoDate } from "../services/ai/receipt-schema"

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024 // 10 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
])
const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RECEIPT_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error("Unsupported file type. Allowed: JPG, PNG, WebP, PDF.")
      err.name = "UNSUPPORTED_FILE_TYPE"
      cb(err)
      return
    }
    cb(null, true)
  },
})

const patchReceiptSchema = z.object({
  merchant: z.string().trim().min(1).max(200).nullable().optional(),
  receiptDate: z
    .string()
    .trim()
    .refine((v) => isValidIsoDate(v), "Invalid ISO date YYYY-MM-DD")
    .nullable()
    .optional(),
  receiptNumber: z.string().trim().min(1).max(100).nullable().optional(),
  totalPaise: z.number().int().positive().nullable().optional(),
  taxPaise: z.number().int().nonnegative().nullable().optional(),
})

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) {
  res.status(status).json({ data: null, error: { code, message, details } })
}

export function createReceiptsRouter() {
  const router = express.Router()

  router.get("/", (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined
    const q = typeof req.query.q === "string" ? req.query.q : undefined
    const receipts = listReceipts({ status, q })
    res.json({ data: { receipts }, error: null })
  })

  router.get("/:id", (req, res) => {
    const receipt = getReceipt(req.params.id)
    if (!receipt) {
      sendError(res, 404, "NOT_FOUND", "Receipt not found.")
      return
    }
    res.json({ data: { receipt }, error: null })
  })

  router.get("/:id/file", (req, res) => {
    const file = readPrivateReceiptFile(req.params.id)
    if (!file) {
      sendError(res, 404, "NOT_FOUND", "Receipt file not found.")
      return
    }
    res.setHeader("Content-Type", file.mimeType)
    res.setHeader("Content-Disposition", `inline; filename="${path.basename(file.originalFilename)}"`)
    res.setHeader("Cache-Control", "private, no-store")
    res.send(file.buffer)
  })

  router.post(
    "/",
    (req: Request, res: Response, next: NextFunction) => {
      upload.single("file")(req, res, (err: unknown) => {
        if (!err) {
          next()
          return
        }
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          sendError(res, 413, "FILE_TOO_LARGE", "Receipt file exceeds 10 MB limit.")
          return
        }
        if (err instanceof Error && err.name === "UNSUPPORTED_FILE_TYPE") {
          sendError(res, 415, "UNSUPPORTED_FILE_TYPE", err.message)
          return
        }
        sendError(res, 400, "VALIDATION_ERROR", "Invalid multipart upload.")
      })
    },
    async (req: Request, res: Response) => {
      if (!req.file) {
        sendError(res, 400, "VALIDATION_ERROR", "Missing file field in upload.")
        return
      }

      try {
        const result = await extractReceiptFromBuffer({
          buffer: req.file.buffer,
          mimeType: req.file.mimetype,
          originalFilename: req.file.originalname,
        })

        const receipt = createReceiptFromUpload({
          buffer: req.file.buffer,
          originalFilename: req.file.originalname,
          mimeType: req.file.mimetype,
          provider: result.provider,
          extraction: result.extraction,
        })
        recomputeCandidates()

        res.status(201).json({
          data: {
            receipt,
            aiAvailable: result.aiAvailable,
            provider: result.provider,
          },
          error: null,
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : ""
        if (msg === "MALFORMED_EXTRACTION_JSON" || msg === "INVALID_EXTRACTION_SCHEMA") {
          sendError(
            res,
            502,
            "AI_PROVIDER_ERROR",
            "AI extraction returned an invalid structure. Please try again or enter fields manually.",
          )
          return
        }
        sendError(
          res,
          502,
          "AI_PROVIDER_ERROR",
          "Receipt extraction provider failed. Please try again.",
        )
      }
    },
  )

  router.patch("/:id", (req, res) => {
    const parsed = patchReceiptSchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Invalid receipt update payload.",
        parsed.error.flatten(),
      )
      return
    }

    const updated = updateReceiptFields(req.params.id, parsed.data)
    if (!updated) {
      sendError(res, 404, "NOT_FOUND", "Receipt not found.")
      return
    }
    recomputeCandidates()

    res.json({ data: { receipt: updated }, error: null })
  })

  return router
}
