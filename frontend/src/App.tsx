import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { Activity, Bookmark, History as HistoryIcon, Moon, Plug, Rows3, Rows4, Search, SlidersHorizontal, Sparkles, Sun, type LucideIcon } from "lucide-react";
import type { AdapterStatus, IndexQuote, LegIn } from "./api";
import ErrorBoundary from "./components/ErrorBoundary";
import CommandPalette, { openPalette } from "./components/CommandPalette";
import { requestLeg } from "./lib/addLeg";
import { Toaster } from "./components/shadcn/sonner";
import { DataBadge, Kbd } from "./components/ui";
import { useMarket } from "./hooks/useMarket";
import { useIndexQuotes } from "./hooks/useIndexQuotes";
import Ticker from "./components/Ticker";
import { ago } from "./lib/format";
import { spring } from "./lib/motion";
import { BookmarkSimple, ChartLineUp, ClockCounterClockwise, PlugsConnected, Sliders, Sparkle, type Icon as PhIcon } from "@phosphor-icons/react";
import Builder from "./pages/Builder";
import Connect from "./pages/Connect";
import History from "./pages/History";
import Plan from "./pages/Plan";
import Saved from "./pages/Saved";
import StaticBuilder from "./pages/StaticBuilder";

type Page = "plan" | "build" | "static" | "history" | "saved" | "connect";
type Group = "Build" | "Library" | "Settings";
const NAV_ICONS: Record<string, PhIcon> = { plan: Sparkle, build: ChartLineUp, static: Sliders, history: ClockCounterClockwise, saved: BookmarkSimple, connect: PlugsConnected };
const PAGES: { id: Page; label: string; short: string; nav: string; hint: string; icon: LucideIcon; group: Group }[] = [
  { id: "plan", nav: "Plan", short: "Plan", label: "Plan", hint: "Tell us your view; get 5 validated strategies", icon: Sparkles, group: "Build" },
  { id: "build", nav: "Live builder", short: "Live", label: "Live builder", hint: "Option chain + strategy builder with live prices", icon: Activity, group: "Build" },
  { id: "static", nav: "Static builder", short: "Static", label: "Static builder", hint: "Type strikes and premiums yourself; no live data needed", icon: SlidersHorizontal, group: "Build" },
  { id: "history", nav: "History", short: "History", label: "History", hint: "How far NIFTY really moves in a week", icon: HistoryIcon, group: "Library" },
  { id: "saved", nav: "Saved", short: "Saved", label: "Saved & compare", hint: "Saved strategies, compare payoffs", icon: Bookmark, group: "Library" },
  { id: "connect", nav: "Data & costs", short: "Connect", label: "Data & costs", hint: "IBKR TWS connection, costs, audit", icon: Plug, group: "Settings" },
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

function feedNote(st: string | null | undefined): string {
  switch (st) {
    case "LIVE": return "Real-time broker prices.";
    case "MOCK": return "Synthetic prices. Connect IBKR TWS for live quotes.";
    case "DELAYED": return "Delayed prices: indicative, not executable.";
    case "FROZEN": return "Market closed: last available prices.";
    case "STALE": return "No recent update. Results are indicative.";
    case "REPLAY": return "Replaying recorded data.";
    default: return "No market data. Open to connect.";
  }
}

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
  // header condenses once the page is scrolled: the ticker row folds away and the bar gains a shadow
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled((was) => (was ? y > 12 : y > 56)));
  const [navHover, setNavHover] = useState<Page | null>(null);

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
  // Publishes the header's height as --header-h so sticky elements below it can offset themselves.
  // A callback ref follows whichever <header> is mounted, so a re-mount cannot leave the observer on a stale node.
  const headerObserver = useRef<ResizeObserver | null>(null);
  const headerRef = useCallback((el: HTMLElement | null) => {
    headerObserver.current?.disconnect();
    headerObserver.current = null;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${el.getBoundingClientRect().height}px`);
    set();
    headerObserver.current = new ResizeObserver(set);
    headerObserver.current.observe(el);
  }, []);
  const goBack = () => {
    const to = backTo ?? "plan"; setBackTo(null); go(to);
    const y = scrollAt.current;
    setTimeout(() => window.scrollTo({ top: y }), 30);
  };

  return (
    <Ctx.Provider value={{ status, quotes, planIndex, setPlanIndex, go, planRange, setPlanRange, builderLegs, setBuilderLegs, backTo, mapToBuilder, builderMeta, goBack, capital, setCapital }}>
      <div className="flex min-h-full flex-col">
        {/* mobile bottom tab bar */}
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-[var(--line)] bg-[var(--surface)] px-1 py-1 md:hidden">
          {PAGES.map((p) => {
            const on = page === p.id;
            return (
              <button key={p.id} title={p.hint} onClick={() => go(p.id)} aria-current={on ? "page" : undefined}
                className={`flex w-16 flex-col items-center gap-1 rounded-xl py-2 text-[12px] leading-none transition-colors ${on ? "font-semibold text-[var(--accent)]" : "font-medium text-[var(--ink-2)]"}`}>
                <p.icon className="size-[18px]" aria-hidden strokeWidth={on ? 2.4 : 2} />
                <span className="max-w-full truncate">{p.short}</span>
              </button>
            );
          })}
        </nav>
        <div className="flex min-h-full min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <motion.header ref={headerRef} className="sticky top-0 z-30" initial={reduceMotion ? false : { y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          <div className={`grid h-14 grid-cols-[auto_1fr] items-center gap-4 border-b border-[var(--line)] bg-[var(--surface)] px-4 transition-shadow duration-200 md:grid-cols-[1fr_auto_1fr] ${scrolled ? "shadow-[0_6px_16px_-10px_rgba(15,23,42,.35)]" : ""}`}>
            <div className="flex min-w-0 items-center gap-3">
              <a href="#plan" onClick={() => go("plan")} aria-label="QuantDrift home" className="flex shrink-0 items-center gap-2">
                <img src="/favicon.svg" alt="" className="size-7 shrink-0" />
                <span className="text-[15px] font-bold">QuantDrift</span>
              </a>
              <span aria-hidden className="h-5 w-px shrink-0 bg-[var(--line)] md:hidden" />
              <div className="truncate text-[14px] font-semibold text-[var(--ink-2)] md:hidden">{PAGES.find((p) => p.id === page)?.label}</div>
            </div>
            <nav aria-label="Pages" className="hidden h-14 items-center justify-center gap-1 md:flex">
              {PAGES.map((p, i) => {
                const on = page === p.id;
                const NavIcon = NAV_ICONS[p.id];
                return (
                  <button key={p.id} title={`${p.hint} (${i + 1})`} onClick={() => go(p.id)} aria-current={on ? "page" : undefined}
                    onMouseEnter={() => setNavHover(p.id)} onMouseLeave={() => setNavHover((h) => (h === p.id ? null : h))} onFocus={() => setNavHover(p.id)} onBlur={() => setNavHover((h) => (h === p.id ? null : h))}
                    className={`relative flex h-14 items-center gap-2 whitespace-nowrap px-3.5 text-[13.5px] transition-colors ${on ? "font-semibold text-[var(--accent)]" : "font-medium text-[var(--ink-2)] hover:text-[var(--ink)]"}`}>
                    {navHover === p.id && !on && <motion.span aria-hidden layoutId="nav-hover" transition={spring} className="absolute inset-x-1 inset-y-2.5 -z-10 rounded-[8px] bg-[var(--hover)]" />}
                    <motion.span className="flex" whileTap={reduceMotion ? undefined : { scale: 0.88 }} animate={on && !reduceMotion ? { scale: [1, 1.18, 1] } : { scale: 1 }} transition={{ duration: 0.3 }}>
                      <NavIcon className="size-5" weight={on ? "fill" : "regular"} aria-hidden />
                    </motion.span>
                    {p.nav}
                    {on && <motion.span layoutId="nav-underline" transition={spring} className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-[var(--accent)]" />}
                  </button>
                );
              })}
            </nav>
            <div className="flex items-center justify-end gap-2">
              <button onClick={openPalette} aria-label="Jump to page or action" className="flex h-9 shrink-0 items-center gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface-2)] px-2.5 text-[var(--ink-3)] transition hover:bg-[var(--hover)] lg:w-56 lg:pr-2">
                <Search className="size-4" /> <span className="hidden flex-1 text-left text-[13px] lg:block">Search or jump to…</span> <span className="hidden lg:block"><Kbd>Ctrl K</Kbd></span>
              </button>
              <button onClick={() => go("connect")} title={status?.message || feedNote(socketUp ? status?.status : "UNAVAILABLE")}
                className="flex h-9 items-center gap-2 rounded-[6px] px-1.5 transition-colors hover:bg-[var(--hover)]">
                <DataBadge status={socketUp ? status?.status : "UNAVAILABLE"} className="border-0 bg-transparent p-0" />
                <span className="num hidden text-[12px] text-[var(--ink-3)] xl:inline">{ago(status?.spot_updated_at)}</span>
              </button>
              <button aria-label="Toggle light/dark theme" title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="flex size-9 items-center justify-center rounded-[6px] text-[var(--ink-2)] transition hover:bg-[var(--hover)] hover:text-[var(--ink)]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={theme} className="flex" initial={reduceMotion ? false : { rotate: -70, scale: 0.5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={reduceMotion ? undefined : { rotate: 70, scale: 0.5, opacity: 0 }} transition={{ duration: 0.18 }}>
                    {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
                  </motion.span>
                </AnimatePresence>
              </button>
              <button aria-label="Row density" title={density === "compact" ? "Row density: compact (click for comfortable)" : "Row density: comfortable (click for compact)"} onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")}
                className="flex size-9 items-center justify-center rounded-[6px] text-[var(--ink-2)] transition hover:bg-[var(--hover)] hover:text-[var(--ink)]">
                {density === "compact" ? <Rows4 className="size-[18px]" /> : <Rows3 className="size-[18px]" />}
              </button>
            </div>
          </div>
          <motion.div className="overflow-hidden border-[var(--line)] bg-[var(--surface)] px-4" initial={false}
            animate={{ height: scrolled ? 0 : 36, borderBottomWidth: scrolled ? 0 : 1 }} transition={reduceMotion ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
            <div className="h-9"><Ticker quotes={quotes} active={planIndex} onPick={(c) => { setPlanIndex(c); go("plan"); }} /></div>
          </motion.div>
          {status && status.status !== "LIVE" && !scrolled && (
            <div className="bg-[var(--sunken)] px-4 py-1 text-center text-[12px] text-[var(--ink-3)]">
              {status.status === "MOCK" && "Mock data: synthetic prices for testing."}
              {status.status === "DELAYED" && "Delayed market data: results are indicative, not executable. Check your IBKR NSE market-data subscription."}
              {status.status === "FROZEN" && "Market closed or frozen data: last available prices shown. Results are indicative."}
              {status.status === "STALE" && "Prices have not updated recently. Results are indicative until the feed recovers."}
              {status.status === "REPLAY" && `Replaying recorded data: ${status.message}`}
              {status.status === "UNAVAILABLE" && (status.message || "No market data.")}{" "}
              {status.status !== "MOCK" && status.status !== "REPLAY" && <button className="underline" onClick={() => go("connect")}>Open connection settings</button>}
            </div>
          )}
        </motion.header>
        <CommandPalette onLeg={(r) => { go("build"); requestLeg(r); }} items={[
          ...PAGES.map((p, i) => ({ id: p.id, group: "Go to", label: p.label, hint: p.hint, shortcut: String(i + 1), icon: <p.icon className="size-4" />, run: () => go(p.id) })),
          ...quotes.map((q) => ({ id: `idx-${q.code}`, group: "Plan for index", label: `Plan ${q.code}`, hint: q.name, run: () => { setPlanIndex(q.code); go("plan"); } })),
          { id: "theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />, run: () => setTheme(theme === "dark" ? "light" : "dark") },
        ]} />
        <Toaster theme={theme === "dark" ? "dark" : "light"} position="bottom-right" />
        <main className="w-full flex-1 px-4 py-4 2xl:px-6"><div className="w-full">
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
        </div></main>
        <footer className="shrink-0 border-t border-[var(--line)] px-4 py-3 text-center text-[12px] text-[var(--ink-3)]">
          Decision support only. QuantDrift never places orders. Options can lose more than the premium; payoffs, costs and margins are estimates; verify with your broker. Historical coverage is not a probability of profit.
        </footer>
        </div>
      </div>
    </Ctx.Provider>
  );
}
