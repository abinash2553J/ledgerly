import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import express from "express"
import { createReceiptsRouter } from "./routes/receipts"
import { createWorkspaceRouter } from "./routes/workspace"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientDistDir = path.resolve(__dirname, "../dist/client")

const app = express()
app.disable("x-powered-by")
app.use(express.json({ limit: "2mb" }))

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff")
  res.setHeader("X-Frame-Options", "DENY")
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin")
  next()
})

// Simple per-IP rate limiter for upload and AI endpoints (60 req/min).
const rateHits = new Map<string, { count: number; resetAt: number }>()
function rateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.ip || "local"
  const now = Date.now()
  const entry = rateHits.get(key)
  if (!entry || entry.resetAt <= now) {
    rateHits.set(key, { count: 1, resetAt: now + 60_000 })
    next()
    return
  }
  if (entry.count >= 60) {
    res.status(429).json({
      data: null,
      error: { code: "RATE_LIMITED", message: "Too many requests. Please wait a minute." },
    })
    return
  }
  entry.count += 1
  next()
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "ledgerly" })
})

app.use("/api/receipts", rateLimit, createReceiptsRouter())
app.use("/api/reports", rateLimit)
app.use("/api", createWorkspaceRouter())

if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir))
  app.get("/{*splat}", (_req, res) => {
    res.sendFile(path.join(clientDistDir, "index.html"))
  })
}

const port = Number(process.env.PORT) || 8080
app.listen(port, () => {
  console.log(`Ledgerly server listening on port ${port}`)
})
