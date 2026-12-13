"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

/** Lightweight visible-tab status checks; fetches do not occupy the Server Action queue. */
/** After this long without any interaction, checks slow down to one per `IDLE_POLL_MS`. */
const IDLE_AFTER_MS = 60_000;
const IDLE_POLL_MS = 15_000;

export function CoupleSync({ revision, children }: { revision: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [locked, setLocked] = useState(false);
  const refreshing = useRef(false);
  useEffect(() => { refreshing.current = pending; }, [pending]);
  useEffect(() => {
    const refreshContent = /^\/(home|dates|memories|plan|couple|notifications)(\/|$)/.test(pathname);
    let disposed = false, running = false, latest = revision, lastPoll = 0, lastRefresh = 0, lastTouch = 0, lastActive = Date.now();
    let controller: AbortController | undefined;
    let deadline: number | undefined;
    const apply = () => {
      if (!refreshContent || disposed || latest === revision || refreshing.current || document.visibilityState !== "visible" || Date.now() - lastRefresh < 5_000 || Date.now() - lastTouch < 750) return;
      if (document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')
        || document.querySelector('[role="dialog"], [data-uploading="true"], form fieldset:disabled')) return;
      lastRefresh = Date.now();
      startTransition(() => router.refresh());
    };
    const tick = async () => {
      apply();
      if (disposed || running || document.visibilityState !== "visible" || !navigator.onLine || Date.now() - lastPoll < 1_000) return;
      // Idle tab: poll every 15 s instead of every 5 s. Any interaction or returning to the tab resets it.
      if (Date.now() - lastActive > IDLE_AFTER_MS && Date.now() - lastPoll < IDLE_POLL_MS - 500) return;
      running = true; lastPoll = Date.now(); controller = new AbortController();
      deadline = window.setTimeout(() => controller?.abort(), 8_000);
      try {
        const response = await fetch("/api/couple/updates", { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        if (!disposed && [401, 403, 409].includes(response.status)) {
          // Unmount private content/calls and clear the router cache, even while typing.
          setLocked(true);
          window.location.replace(response.status === 401 ? "/login" : "/history-access");
          return;
        }
        if (!response.ok) return;
        const data: unknown = await response.json();
        if (!disposed && data && typeof data === "object" && "revision" in data && typeof data.revision === "string") { latest = data.revision; apply(); }
      } catch { /* Offline or a temporary failure: retry on the next visible check. */ }
      finally { window.clearTimeout(deadline); running = false; }
    };
    const touch = () => { lastTouch = Date.now(); lastActive = lastTouch; };
    const active = () => { lastActive = Date.now(); };
    const interval = window.setInterval(() => void tick(), 5_000);
    const initial = window.setTimeout(() => void tick(), 500);
    const resume = () => { lastActive = Date.now(); void tick(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("pointerdown", touch, { passive: true });
    document.addEventListener("keydown", active);
    document.addEventListener("touchstart", active, { passive: true });
    return () => {
      disposed = true; controller?.abort(); document.removeEventListener("keydown", active); document.removeEventListener("touchstart", active); window.clearTimeout(deadline); window.clearTimeout(initial); window.clearInterval(interval);
      document.removeEventListener("visibilitychange", resume); window.removeEventListener("focus", resume); window.removeEventListener("online", resume); document.removeEventListener("pointerdown", touch);
    };
  }, [revision, pathname, router, startTransition]);
  return locked ? <div role="status" className="p-6 text-sm text-ink-muted">Checking your access…</div> : children;
}
