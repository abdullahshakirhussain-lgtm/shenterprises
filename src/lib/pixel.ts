import { browserSession } from "./browserSession";
import { isPrivatePath } from "./trackingPaths";
/**
 * Meta Pixel (browser) helpers with Conversions API deduplication.
 *
 * Every tracked event gets a single event_id that is sent BOTH via the browser
 * Pixel (as eventID) AND mirrored to /api/meta/event (server CAPI) with the same
 * id. Meta dedupes on (event_name + event_id) so the event counts once with the
 * best of browser + server signal.
 *
 * Safe no-ops when the pixel isn't configured / blocked / SSR.
 * The CAPI access token is NEVER referenced here — it lives server-side only.
 */

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
  }
}

// Build-time fallback (works if the var IS present at build). We do NOT rely on
// this — the root layout seeds window.__META_PIXEL_ID from a RUNTIME env read,
// which survives Railway build caching. resolvePixelId() prefers the runtime one.
export const META_PIXEL_ID =
  typeof process !== "undefined" ? process.env.NEXT_PUBLIC_META_PIXEL_ID || "" : "";

/** The pixel id actually in effect at runtime. Prefers the value the server
 *  injected into window.__META_PIXEL_ID; falls back to the build-inlined const. */
export function resolvePixelId(): string {
  if (typeof window !== "undefined") {
    const w = (window as any).__META_PIXEL_ID;
    if (w) return String(w);
  }
  return META_PIXEL_ID;
}

/** Placeholder consent gate. No banner exists yet; returns true.
 *  Wire a real check here if a consent mechanism is added later. */
export function hasConsent(): boolean {
  return true;
}

function newEventId(): string {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Read a cookie value in the browser. */
function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Capture fbclid from the landing URL and persist the _fbc cookie in Meta's
 * required format: fb.1.{unixMs}.{fbclid}. Also keeps any existing _fbc.
 * Call once on app load. Safe to call repeatedly.
 */
export function captureFbclid() {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const fbclid = params.get("fbclid");
    if (!fbclid) return;
    if (readCookie("_fbc")?.endsWith("." + fbclid)) return;
    const val = `fb.1.${Date.now()}.${fbclid}`;
    // 90-day cookie, site-wide
    document.cookie = `_fbc=${encodeURIComponent(val)}; path=/; max-age=${90 * 24 * 60 * 60}; SameSite=Lax`;
  } catch {
    /* never break the page over analytics */
  }
}

type TrackOptions = {
  /** Optional PII forwarded to our own server endpoint (hashed there, never to Meta raw). */
  userData?: { email?: string | null; phone?: string | null; fullName?: string | null; externalId?: string | null };
  /** Provide your own id (e.g. for a server-fired Purchase that must dedupe). */
  eventId?: string;
  serverHandled?: boolean;
};

/**
 * Fire a standard Meta event on BOTH browser pixel and server CAPI (deduped).
 * Returns the event_id used (handy when the server must fire the twin event).
 */
export function pixelTrack(
  event: string,
  params?: Record<string, any>,
  opts?: TrackOptions
): string {
  const eventId = opts?.eventId || newEventId();
  if (typeof window === "undefined") return eventId;
  if (!resolvePixelId()) return eventId;   // Meta not configured — don't hit our server either
  if (!hasConsent()) return eventId;

  if (isPrivatePath(window.location.pathname)) return eventId;
  browserSession();

  // 1) Browser pixel (if loaded)
  void initializePixel().then(() => {
    window.fbq?.("track", event, params || {}, { eventID: eventId });
  }).catch(() => {});

  if (opts?.serverHandled) return eventId;

  // 2) Server CAPI mirror with the SAME event_id (fire-and-forget)
  try {
    fetch("/api/meta/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        eventName: event,
        eventId,
        customData: params || {},
        userData: opts?.userData || undefined,
        eventSourceUrl: window.location.origin + window.location.pathname,
      }),
    }).catch(() => {});
  } catch {}

  return eventId;
}


/**
 * Resolves once the page has finished loading and the browser is idle (about
 * 3–5 s after load). Meta's fbevents.js runs ~280 ms of main-thread work; doing
 * that while the visitor is first tapping made taps feel slow (Core Web Vitals
 * INP). Events tracked before then wait in the queue below, and every event is
 * also sent server-side straight away (CAPI, same event_id), so none are lost.
 */
function whenPageIdle(): Promise<void> {
  return new Promise(resolve => {
    const afterLoad = () => setTimeout(() => {
      const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o: { timeout: number }) => void);
      ric ? ric(() => resolve(), { timeout: 2000 }) : resolve();
    }, 2500);
    if (document.readyState === "complete") afterLoad();
    else window.addEventListener("load", afterLoad, { once: true });
  });
}

// A shared promise queues early events until server-hashed matching data is ready.
let initialization: Promise<void> | undefined;
function initializePixel(): Promise<void> {
 if (initialization) return initialization;
 initialization = (async () => {
   browserSession();
   await whenPageIdle();
   const matching = await fetch("/api/meta/identity", { signal: AbortSignal.timeout(5000), cache: "no-store" })
     .then(r => r.ok ? r.json() : {}).catch(() => ({}));
   if (!window.fbq) {
     const queue: any = function(...args: any[]) { queue.callMethod ? queue.callMethod(...args) : queue.queue.push(args); };
     queue.queue = []; queue.push = queue; queue.loaded = true; queue.version = "2.0";
     window.fbq = queue; (window as any)._fbq = queue;
     queue("init", resolvePixelId(), matching);
     const script = document.createElement("script");
     script.async = true; script.src = "https://connect.facebook.net/en_US/fbevents.js";
     document.head.appendChild(script);
   }
 })();
 return initialization;
}
