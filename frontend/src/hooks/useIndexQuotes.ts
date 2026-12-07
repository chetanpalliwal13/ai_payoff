import { useEffect, useState } from "react";
import { api, type IndexQuote } from "../api";

/** Live quotes for every supported index (header ticker, index picker). Polls; pauses while the tab is hidden. */
export function useIndexQuotes(everyMs = 2000): IndexQuote[] {
  const [quotes, setQuotes] = useState<IndexQuote[]>([]);
  useEffect(() => {
    let stop = false;
    const tick = () => {
      if (document.hidden) return;
      api.indexQuotes().then((r) => { if (!stop) setQuotes(r.quotes); }).catch(() => {});
    };
    tick();
    const t = setInterval(tick, everyMs);
    return () => { stop = true; clearInterval(t); };
  }, [everyMs]);
  return quotes;
}
