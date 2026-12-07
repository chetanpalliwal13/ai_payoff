import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Bookmark, History as HistoryIcon, Moon, Plug, Search, SlidersHorizontal, Sparkles, Sun, type LucideIcon } from "lucide-react";
import type { AdapterStatus, LegIn } from "./api";
import ErrorBoundary from "./components/ErrorBoundary";
import CommandPalette, { openPalette } from "./components/CommandPalette";
import { Toaster } from "./components/shadcn/sonner";
import { DataBadge, Kbd, PageHeader } from "./components/ui";
import { useMarket } from "./hooks/useMarket";
import { ago, lvl } from "./lib/format";
import Builder from "./pages/Builder";
import Connect from "./pages/Connect";
import History from "./pages/History";
import Plan from "./pages/Plan";
import Saved from "./pages/Saved";
import StaticBuilder from "./pages/StaticBuilder";

type Page = "plan" | "build" | "static" | "history" | "saved" | "connect";
const PAGES: { id: Page; label: string; hint: string; icon: LucideIcon }[] = [
  { id: "plan", label: "Plan", hint: "Tell us your view; get 5 validated strategies", icon: Sparkles },
  { id: "build", label: "Live builder", hint: "Option chain + strategy builder with live prices", icon: Activity },
  { id: "static", label: "Static builder", hint: "Type strikes and premiums yourself; no live data needed", icon: SlidersHorizontal },
  { id: "history", label: "History", hint: "How far NIFTY really moves in a week", icon: HistoryIcon },
  { id: "saved", label: "Saved & compare", hint: "Saved strategies, compare payoffs", icon: Bookmark },
  { id: "connect", label: "Connect", hint: "IBKR TWS connection, costs, audit", icon: Plug },
];

/** What the builder should record as its Original (before any hedge/suggestion) and how to name the applied step. */
export interface BuilderMeta {
  original: LegIn[]; originalLabel: string; appliedLabel?: string;
  params?: { down: number; up: number; target: number | null; maxLots: number };
}

interface AppState {
  status: AdapterStatus | null;
  go: (p: Page) => void;
  planRange: { down: number; up: number } | null;
  setPlanRange: (r: { down: number; up: number } | null) => void;
  builderLegs: LegIn[] | null;
  setBuilderLegs: (l: LegIn[] | null) => void;
  /** page to return to from the builder (e.g. the results the legs were mapped from) */
  backTo: Page | null;
  mapToBuilder: (legs: LegIn[], from: Page, meta?: BuilderMeta) => void;
  builderMeta: BuilderMeta | null;
  /** trading capital the user plans to use; stress tests and reports show P&L as a % of it */
  capital: number | null;
  setCapital: (c: number | null) => void;
  goBack: () => void;
}
const Ctx = createContext<AppState>(null as unknown as AppState);
export const useApp = () => useContext(Ctx);

function readHash(): Page {
  const h = location.hash.replace("#", "") as Page;
  return PAGES.some((p) => p.id === h) ? h : "plan";
}

export default function App() {
  const [page, setPage] = useState<Page>(readHash);
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("qd_theme") ?? "dark");
  const [planRange, setPlanRange] = useState<{ down: number; up: number } | null>(null);
  const [builderLegs, setBuilderLegs] = useState<LegIn[] | null>(null);
  const [backTo, setBackTo] = useState<Page | null>(null);
  const [capital, setCapitalState] = useState<number | null>(() => { const v = localStorage.getItem("qd_capital"); return v === null ? 500000 : v === "" ? null : Number(v); });
  const setCapital = (c: number | null) => { setCapitalState(c); localStorage.setItem("qd_capital", c === null ? "" : String(c)); };
  const scrollAt = useRef(0);
  const { status, socketUp } = useMarket(null);
  const [, tick] = useState(0);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("qd_theme", theme); }, [theme]);
  useEffect(() => { const f = () => setPage(readHash()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  const go = (p: Page) => { location.hash = p; setPage(p); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input,textarea,select,[contenteditable],[role=dialog]")) return;
      const p = PAGES[Number(e.key) - 1];
      if (p) { location.hash = p.id; setPage(p.id); }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const [builderMeta, setBuilderMeta] = useState<BuilderMeta | null>(null);
  const mapToBuilder = (legs: LegIn[], from: Page, meta?: BuilderMeta) => {
    scrollAt.current = window.scrollY; setBackTo(from); setBuilderMeta(meta ?? null); setBuilderLegs(legs); go("build"); window.scrollTo(0, 0);
  };
  const goBack = () => {
    const to = backTo ?? "plan"; setBackTo(null); go(to);
    const y = scrollAt.current;
    setTimeout(() => window.scrollTo({ top: y }), 30);
  };

  return (
    <Ctx.Provider value={{ status, go, planRange, setPlanRange, builderLegs, setBuilderLegs, backTo, mapToBuilder, builderMeta, goBack, capital, setCapital }}>
      <div className={`flex flex-col ${page === "plan" ? "h-dvh overflow-hidden" : "min-h-full"}`}>
        <header className="sticky top-0 z-20 border-b border-[var(--line)] bg-[color-mix(in_srgb,var(--page)_72%,transparent)] backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2">
            <a href="#plan" className="flex items-center gap-2 font-semibold tracking-tight" onClick={() => go("plan")}>
              <img src="/favicon.svg" alt="" className="h-7 w-7 rounded-lg shadow-sm" /> <span className="text-lg"><span className="text-gradient">Quant</span>Drift</span>
            </a>
            <nav className="no-scrollbar order-last -mx-4 flex w-[calc(100%+2rem)] flex-nowrap gap-1 overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:px-0" aria-label="Main">
              {PAGES.map((p) => (
                <button key={p.id} title={p.hint} onClick={() => go(p.id)} aria-current={page === p.id ? "page" : undefined}
                  className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${page === p.id ? "text-[var(--accent)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}>
                  {page === p.id && <motion.span layoutId="nav-pill" transition={{ type: "spring", stiffness: 480, damping: 36 }} className="absolute inset-0 rounded-full bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]/25" />}
                  <span className="relative flex items-center gap-1.5"><p.icon className="size-4" aria-hidden />{p.label}</span>
                </button>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-3 text-sm">
              <button onClick={openPalette} aria-label="Jump to page or action" className="hidden items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/50 py-1 pl-2.5 pr-1.5 text-[var(--ink-2)] transition hover:border-[var(--axis)] hover:text-[var(--ink)] lg:flex">
                <Search className="size-4" /> <span className="text-xs">Jump to…</span> <Kbd>⌘K</Kbd>
              </button>
              <button onClick={() => go("connect")} className="flex items-center gap-2 rounded-lg border border-[var(--line)] px-2.5 py-1 hover:bg-[var(--surface-2)]" title={status?.message}>
                {status && status.adapter.toUpperCase() !== status.status && <span className="text-xs text-[var(--ink-2)]">{status.adapter === "ibkr" ? "IBKR" : status.adapter.toUpperCase()}</span>}
                <DataBadge status={socketUp ? status?.status : "UNAVAILABLE"} />
                <span className="num font-semibold">NIFTY {lvl(status?.spot)}</span>
                <span className="num text-xs text-[var(--ink-2)]">{ago(status?.spot_updated_at)}</span>
              </button>
              <button aria-label="Toggle dark mode" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="rounded-lg px-2 py-1.5 transition hover:bg-[var(--surface-2)]">
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </button>
            </div>
          </div>
          {status && status.status !== "LIVE" && (
            <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-4 py-1 text-center text-xs">
              {status.status === "MOCK" && "MOCK mode: synthetic prices for testing. Connect IBKR TWS for real data."}
              {status.status === "DELAYED" && "Delayed market data: results are indicative, not executable. Check your IBKR NSE market-data subscription."}
              {status.status === "FROZEN" && "Market closed or frozen data: last available prices shown. Results are indicative."}
              {status.status === "STALE" && "Prices have not updated recently. Results are indicative until the feed recovers."}
              {status.status === "REPLAY" && `Replaying recorded data: ${status.message}`}
              {status.status === "UNAVAILABLE" && (status.message || "No market data.")}{" "}
              {status.status !== "MOCK" && status.status !== "REPLAY" && <button className="underline" onClick={() => go("connect")}>Open connection settings</button>}
            </div>
          )}
        </header>
        <CommandPalette items={[
          ...PAGES.map((p, i) => ({ id: p.id, group: "Go to", label: p.label, hint: p.hint, shortcut: String(i + 1), icon: <p.icon className="size-4" />, run: () => go(p.id) })),
          { id: "theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />, run: () => setTheme(theme === "dark" ? "light" : "dark") },
        ]} />
        <Toaster theme={theme === "dark" ? "dark" : "light"} position="bottom-right" />
        <main className={page === "plan" ? "min-h-0 w-full flex-1 px-2 py-2" : "mx-auto w-full max-w-[1400px] flex-1 px-4 py-5"}>
          {/* kept mounted so results survive a trip to the builder and back */}
          <div hidden={page !== "plan"} className="h-full"><Plan /></div>
          <AnimatePresence mode="wait" initial={false}>
            {page !== "plan" && (
              <motion.div key={page} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2, ease: "easeOut" }}>
                {(() => { const m = PAGES.find((x) => x.id === page)!; return <PageHeader title={m.label} hint={m.hint} icon={<m.icon />} />; })()}
                {page === "build" && <ErrorBoundary key="build" onReset={() => go("plan")}><Builder /></ErrorBoundary>}
                {page === "static" && <StaticBuilder />}
                {page === "history" && <History />}
                {page === "saved" && <Saved />}
                {page === "connect" && <Connect />}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
        <footer className="shrink-0 border-t border-[var(--line)] px-4 py-1.5 text-center text-[11px] leading-tight text-[var(--ink-2)]">
          Decision support only. QuantDrift never places orders. Options can lose more than the premium; payoffs, costs and margins are estimates; verify with your broker. Historical coverage is not a probability of profit.
        </footer>
      </div>
    </Ctx.Provider>
  );
}
