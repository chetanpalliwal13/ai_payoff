import { createContext, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Bookmark, History as HistoryIcon, Moon, Plug, Rows3, Rows4, Search, SlidersHorizontal, Sparkles, Sun, type LucideIcon } from "lucide-react";
import type { AdapterStatus, IndexQuote, LegIn } from "./api";
import ErrorBoundary from "./components/ErrorBoundary";
import CommandPalette, { openPalette } from "./components/CommandPalette";
import { Toaster } from "./components/shadcn/sonner";
import { DataBadge, Kbd } from "./components/ui";
import { useMarket } from "./hooks/useMarket";
import { useIndexQuotes } from "./hooks/useIndexQuotes";
import Ticker from "./components/Ticker";
import { ago } from "./lib/format";
import Builder from "./pages/Builder";
import Connect from "./pages/Connect";
import History from "./pages/History";
import Plan from "./pages/Plan";
import Saved from "./pages/Saved";
import StaticBuilder from "./pages/StaticBuilder";

type Page = "plan" | "build" | "static" | "history" | "saved" | "connect";
const PAGES: { id: Page; label: string; short: string; hint: string; icon: LucideIcon }[] = [
  { id: "plan", short: "Plan", label: "Plan", hint: "Tell us your view; get 5 validated strategies", icon: Sparkles },
  { id: "build", short: "Live", label: "Live builder", hint: "Option chain + strategy builder with live prices", icon: Activity },
  { id: "static", short: "Static", label: "Static builder", hint: "Type strikes and premiums yourself; no live data needed", icon: SlidersHorizontal },
  { id: "history", short: "History", label: "History", hint: "How far NIFTY really moves in a week", icon: HistoryIcon },
  { id: "saved", short: "Saved", label: "Saved & compare", hint: "Saved strategies, compare payoffs", icon: Bookmark },
  { id: "connect", short: "Connect", label: "Connect", hint: "IBKR TWS connection, costs, audit", icon: Plug },
];

/** What the builder should record as its Original (before any hedge/suggestion) and how to name the applied step. */
export interface BuilderMeta {
  original: LegIn[]; originalLabel: string; appliedLabel?: string;
  params?: { down: number; up: number; target: number | null; maxLots: number };
}

interface AppState {
  status: AdapterStatus | null;
  /** live quotes for every supported index */
  quotes: IndexQuote[];
  /** index the Plan page is working on */
  planIndex: string;
  setPlanIndex: (code: string) => void;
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

function readDensity(): string {
  return localStorage.getItem("qd_density") === "compact" ? "compact" : "comfortable";
}
// Apply before first render so there is no flash of the wrong density.
document.documentElement.dataset.density = readDensity();

export default function App() {
  const [page, setPage] = useState<Page>(readHash);
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("qd_theme") ?? "dark");
  const [density, setDensity] = useState<string>(readDensity);
  const [planRange, setPlanRange] = useState<{ down: number; up: number } | null>(null);
  const [builderLegs, setBuilderLegs] = useState<LegIn[] | null>(null);
  const [backTo, setBackTo] = useState<Page | null>(null);
  const [capital, setCapitalState] = useState<number | null>(() => { const v = localStorage.getItem("qd_capital"); return v === null ? 500000 : v === "" ? null : Number(v); });
  const setCapital = (c: number | null) => { setCapitalState(c); localStorage.setItem("qd_capital", c === null ? "" : String(c)); };
  const [planIndex, setPlanIndexState] = useState<string>(() => localStorage.getItem("qd_index") ?? "NIFTY");
  const setPlanIndex = (c: string) => { setPlanIndexState(c); localStorage.setItem("qd_index", c); };
  const quotes = useIndexQuotes();
  const scrollAt = useRef(0);
  const { status, socketUp } = useMarket(null);
  const [, tick] = useState(0);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem("qd_theme", theme); }, [theme]);
  useEffect(() => { document.documentElement.dataset.density = density; localStorage.setItem("qd_density", density); }, [density]);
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
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const goBack = () => {
    const to = backTo ?? "plan"; setBackTo(null); go(to);
    const y = scrollAt.current;
    setTimeout(() => window.scrollTo({ top: y }), 30);
  };

  return (
    <Ctx.Provider value={{ status, quotes, planIndex, setPlanIndex, go, planRange, setPlanRange, builderLegs, setBuilderLegs, backTo, mapToBuilder, builderMeta, goBack, capital, setCapital }}>
      <div className="flex min-h-full">
        {/* left rail: icon over label, active item = soft pill (Sahi) */}
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-[var(--line)] bg-[var(--page)] px-1 py-1 md:inset-y-0 md:right-auto md:w-[76px] md:flex-col md:items-center md:justify-start md:gap-2 md:border-r md:border-t-0 md:px-0 md:py-4">
          <a href="#plan" onClick={() => go("plan")} className="hidden md:mb-3 md:block" aria-label="QuantDrift home"><img src="/favicon.svg" alt="" className="size-9 rounded-lg" /></a>
          {PAGES.map((p) => {
            const on = page === p.id;
            return (
              <button key={p.id} title={p.hint} onClick={() => go(p.id)} aria-current={on ? "page" : undefined}
                className={`relative flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-xs leading-none transition-colors ${on ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_28%,transparent)]" : "font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"}`}>
                {on && <span aria-hidden className="absolute -left-[6px] top-2.5 hidden h-[calc(100%-1.25rem)] w-[3px] rounded-full bg-[var(--accent)] md:block" />}
                <p.icon className="size-[18px]" aria-hidden strokeWidth={on ? 2.4 : 2} />
                <span className="max-w-full truncate">{p.short}</span>
              </button>
            );
          })}
          <button aria-label="Toggle dark mode" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="hidden size-10 items-center justify-center rounded-lg text-[var(--ink-2)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)] md:mt-auto md:flex">
            {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </button>
        </nav>
        <div className="flex min-h-full min-w-0 flex-1 flex-col pb-16 md:pb-0 md:pl-[76px]">
        <header ref={headerRef} className="sticky top-0 z-20 bg-[var(--page)]/90 backdrop-blur-xl">
          <div className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-1.5">
            <div className="min-w-0 flex-1"><Ticker quotes={quotes} active={planIndex} onPick={(c) => { setPlanIndex(c); go("plan"); }} /></div>
            <div className="flex shrink-0 items-center gap-3 t-body">
              <button onClick={openPalette} aria-label="Jump to page or action" className="hidden h-10 items-center gap-2 rounded-lg bg-[var(--surface)] pl-3.5 pr-2 text-[var(--ink-2)] transition hover:bg-[var(--surface-2)] lg:flex min-[1800px]:w-56">
                <Search className="size-4" /> <span className="t-small hidden flex-1 text-left min-[1800px]:inline">Search or jump to…</span> <Kbd>⌘K</Kbd>
              </button>
              <button aria-label="Toggle light/dark theme" title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex size-10 items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--ink-2)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)]">
                {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
              </button>
              <button aria-label="Row density" title={density === "compact" ? "Row density: compact (click for comfortable)" : "Row density: comfortable (click for compact)"} onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")}
                className="flex size-10 items-center justify-center rounded-lg bg-[var(--surface)] text-[var(--ink-2)] transition hover:bg-[var(--surface-2)] hover:text-[var(--ink)]">
                {density === "compact" ? <Rows4 className="size-[18px]" /> : <Rows3 className="size-[18px]" />}
              </button>
              <button onClick={() => go("connect")} className="flex h-10 items-center gap-2.5 rounded-lg bg-[var(--surface)] pl-3 pr-3.5 hover:bg-[var(--surface-2)]" title={status?.message}>
                <DataBadge status={socketUp ? status?.status : "UNAVAILABLE"} className="border-0 bg-transparent p-0" />
                <span className="num t-caption hidden min-[1800px]:inline">{ago(status?.spot_updated_at)}</span>
              </button>
            </div>
          </div>
          {status && status.status !== "LIVE" && (
            <div className="bg-[var(--surface)] px-4 py-1.5 text-center t-caption">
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
          ...quotes.map((q) => ({ id: `idx-${q.code}`, group: "Plan for index", label: `Plan ${q.code}`, hint: q.name, run: () => { setPlanIndex(q.code); go("plan"); } })),
          { id: "theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />, run: () => setTheme(theme === "dark" ? "light" : "dark") },
        ]} />
        <Toaster theme={theme === "dark" ? "dark" : "light"} position="bottom-right" />
        <main className="w-full flex-1 px-5 py-5 2xl:px-8">
          {/* kept mounted so results survive a trip to the builder and back */}
          <div hidden={page !== "plan"}><Plan /></div>
          <AnimatePresence mode="wait" initial={false}>
            {page !== "plan" && (
              <motion.div key={page} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18, ease: "easeOut" }}>
                {page === "build" && <ErrorBoundary key="build" onReset={() => go("plan")}><Builder /></ErrorBoundary>}
                {page === "static" && <StaticBuilder />}
                {page === "history" && <History />}
                {page === "saved" && <Saved />}
                {page === "connect" && <Connect />}
              </motion.div>
            )}
          </AnimatePresence>
        </main>
        <footer className="shrink-0 border-t border-[var(--line)] px-4 py-2 text-center t-caption">
          Decision support only. QuantDrift never places orders. Options can lose more than the premium; payoffs, costs and margins are estimates; verify with your broker. Historical coverage is not a probability of profit.
        </footer>
        </div>
      </div>
    </Ctx.Provider>
  );
}
