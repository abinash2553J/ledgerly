import { useEffect, useState } from "react"
import AppShell, { type AppRoute } from "./components/layout/AppShell"
import DashboardPage from "./pages/DashboardPage"
import LandingPage from "./pages/LandingPage"
import ReceiptsPage from "./pages/ReceiptsPage"
import ReconciliationPage from "./pages/ReconciliationPage"
import ReportsPage from "./pages/ReportsPage"
import TransactionsPage from "./pages/TransactionsPage"
import "./styles/app.css"

function resolveAppRoute(pathname: string): AppRoute {
  if (pathname.startsWith("/app/transactions")) return "/app/transactions"
  if (pathname.startsWith("/app/receipts")) return "/app/receipts"
  if (pathname.startsWith("/app/reconciliation")) return "/app/reconciliation"
  if (pathname.startsWith("/app/reports")) return "/app/reports"
  return "/app"
}

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname)

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname)
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  const navigate = (to: string) => {
    if (to === path) return
    window.history.pushState({}, "", to)
    setPath(to)
    window.scrollTo(0, 0)
  }

  if (path.startsWith("/app")) {
    const route = resolveAppRoute(path)
    return (
      <AppShell currentPath={route} onNavigate={navigate}>
        {route === "/app" && <DashboardPage onNavigate={navigate} />}
        {route === "/app/transactions" && <TransactionsPage />}
        {route === "/app/receipts" && <ReceiptsPage />}
        {route === "/app/reconciliation" && <ReconciliationPage />}
        {route === "/app/reports" && <ReportsPage />}
      </AppShell>
    )
  }

  return <LandingPage />
}
