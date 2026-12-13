import { cn } from "@/lib/utils";

/** CE / PE / FUT tag. Futures use the accent tone and the word FUT, so colour is never the only signal. */
export default function RightTag({ right, className }: { right: string; className?: string }) {
  const cls = right === "C" ? "bg-[var(--good-soft)] text-[var(--good-ink)]" : right === "P" ? "bg-[var(--bad-soft)] text-[var(--bad-ink)]" : "bg-[var(--accent-soft)] text-[var(--accent)]";
  return <span className={cn("inline-flex h-5 items-center rounded px-1.5 text-[11.5px] font-bold", cls, className)}>{right === "C" ? "CE" : right === "P" ? "PE" : "FUT"}</span>;
}

/** Strike text for a leg: futures have no strike. */
export const strikeText = (l: { right: string; strike: number }) => (l.right === "F" ? "Future" : String(l.strike));
