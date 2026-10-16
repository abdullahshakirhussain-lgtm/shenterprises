"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps an admin page current: re-fetches its server data every 20s while the
 * tab is visible (and immediately when you come back to the tab), and flags
 * new orders with a banner + tab-title marker. `latestOrderId` is the newest
 * order id the server rendered; when it grows, a new order has arrived.
 */
export default function AdminLiveRefresh({ latestOrderId, intervalMs = 20_000 }: { latestOrderId: number; intervalMs?: number }) {
  const router = useRouter();
  const seen = useRef(latestOrderId);
  const [newCount, setNewCount] = useState(0);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") router.refresh(); };
    const id = setInterval(refresh, intervalMs);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", refresh); };
  }, [router, intervalMs]);

  useEffect(() => {
    if (latestOrderId > seen.current) {
      setNewCount(c => c + 1);
      seen.current = latestOrderId;
    }
  }, [latestOrderId]);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+ new\) /, "");
    document.title = newCount ? `(${newCount} new) ${base}` : base;
  }, [newCount]);

  if (!newCount) return null;
  return (
    <div role="status" className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-green-50 border border-green-300 px-4 py-2.5 text-sm text-green-800">
      <span><strong>New order received</strong>{newCount > 1 ? ` (${newCount})` : ""} — it&apos;s at the top of the list.</span>
      <button type="button" onClick={() => setNewCount(0)} className="font-semibold underline">Dismiss</button>
    </div>
  );
}
