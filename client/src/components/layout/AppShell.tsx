import { useState, type ReactNode } from "react"
import { DEMO_BUSINESS_NAME, DEMO_CANDIDATES } from "../../lib/demo-data"

export type AppRoute =
  | "/app"
  | "/app/transactions"
  | "/app/receipts"
  | "/app/reconciliation"
  | "/app/reports"

interface AppShellProps {
  currentPath: AppRoute
  onNavigate: (path: string) => void
  children: ReactNode
}

const NAV_ITEMS: { path: AppRoute; label: string; badge?: number }[] = [
  { path: "/app", label: "Dashboard" },
  { path: "/app/transactions", label: "Transactions" },
  { path: "/app/receipts", label: "Receipts" },
  {
    path: "/app/reconciliation",
    label: "Reconciliation",
    badge: DEMO_CANDIDATES.filter((c) => c.status === "suggested" || c.status === "needs_review").length,
  },
  { path: "/app/reports", label: "Reports" },
]

export default function AppShell({ currentPath, onNavigate, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    e.preventDefault()
    setMenuOpen(false)
    onNavigate(to)
  }

  return (
    <div className="ldg-app">
      <aside className={`ldg-sidebar${menuOpen ? " is-open" : ""}`} aria-label="Workspace navigation">
        <div className="ldg-brand-row">
          <a
            href="/"
            className="ldg-logo"
            onClick={(e) => handleLinkClick(e, "/")}
          >
            <span className="ldg-logo-mark" aria-hidden="true">✻</span>
            <span>
              ledgerly<span className="ldg-dot">.</span>
            </span>
          </a>
          <button
            type="button"
            className="ldg-menu-toggle"
            aria-label="Close navigation"
            onClick={() => setMenuOpen(false)}
          >
            ✕
          </button>
        </div>

        <nav className="ldg-nav">
          {NAV_ITEMS.map((item) => {
            const active = currentPath === item.path
            return (
              <a
                key={item.path}
                href={item.path}
                aria-current={active ? "page" : undefined}
                className={`ldg-nav-link${active ? " is-active" : ""}`}
                onClick={(e) => handleLinkClick(e, item.path)}
              >
                <span>{item.label}</span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="ldg-nav-count">{item.badge}</span>
                )}
              </a>
            )
          })}
        </nav>

        <div className="ldg-sidebar-foot">
          <span>Currency: INR (₹) · Asia/Kolkata</span>
          <a
            href="/"
            className="ldg-nav-link"
            style={{ padding: "6px 8px" }}
            onClick={(e) => handleLinkClick(e, "/")}
          >
            ← Back to landing
          </a>
        </div>
      </aside>

      <div className="ldg-main-wrap">
        <header className="ldg-topbar">
          <div className="ldg-topbar-l">
            <button
              type="button"
              className="ldg-menu-toggle"
              aria-label="Open navigation"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              ☰
            </button>
            <span className="ldg-biz-name">{DEMO_BUSINESS_NAME}</span>
            <span className="ldg-demo-badge" title="Seeded illustrative Indian MSME dataset">
              <span className="ldg-demo-dot" aria-hidden="true" />
              Demo data
            </span>
          </div>
          <div className="ldg-topbar-r">
            {currentPath !== "/app/reconciliation" && (
              <a
                href="/app/reconciliation"
                className="ldg-btn ldg-btn--outline"
                onClick={(e) => handleLinkClick(e, "/app/reconciliation")}
              >
                Review queue
              </a>
            )}
          </div>
        </header>

        <main className="ldg-content">{children}</main>
      </div>
    </div>
  )
}
