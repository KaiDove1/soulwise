"use client";
import { useCallback, useSyncExternalStore } from "react";

const EVENT = "soulwise:url";
const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(EVENT, cb);
  };
};

/** Filter state kept in the query string, so a filtered view can be linked and Back works.
 *  The server renders the defaults; the browser picks up the query after hydration. */
export function useQuery() {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const set = useCallback((changes: Record<string, string | null>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) {
      if (v == null || v === "") p.delete(k);
      else p.set(k, v);
    }
    const q = p.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${q ? `?${q}` : ""}`);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [new URLSearchParams(search), set] as const;
}
