import { useEffect, useRef, useState } from "react";
import type { AdapterStatus, OptionChain } from "../api";

/** Live market status (and optionally one expiry's chain) over the backend WebSocket, with auto-reconnect. */
export function useMarket(expiry?: string | null, underlying = "NIFTY") {
  const [status, setStatus] = useState<AdapterStatus | null>(null);
  const [chain, setChain] = useState<OptionChain | null>(null);
  const [chainError, setChainError] = useState<string | null>(null);
  const [socketUp, setSocketUp] = useState(false);
  const retry = useRef(0);

  useEffect(() => {
    setChain(null); setChainError(null);
    let ws: WebSocket | null = null;
    let closed = false;
    let timer: number | undefined;
    const open = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const tok = sessionStorage.getItem("qd_token");
      const q = new URLSearchParams();
      if (expiry) q.set("expiry", expiry);
      q.set("underlying", underlying);
      if (tok) q.set("token", tok);
      ws = new WebSocket(`${proto}://${location.host}/ws/market?${q}`);
      ws.onopen = () => { retry.current = 0; setSocketUp(true); };
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.status) setStatus(m.status);
        if (m.chain) { setChain(m.chain); setChainError(null); }
        if (m.chain_error) setChainError(m.chain_error);
      };
      ws.onclose = () => {
        setSocketUp(false);
        if (closed) return;
        const wait = Math.min(10000, 500 * 2 ** retry.current++);
        timer = window.setTimeout(open, wait);
      };
    };
    open();
    return () => { closed = true; window.clearTimeout(timer); ws?.close(); };
  }, [expiry, underlying]);

  return { status, chain, chainError, socketUp };
}
