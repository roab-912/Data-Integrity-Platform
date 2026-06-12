"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Silently re-runs the current server component on an interval (via
 * router.refresh()), so live-changing statuses — proof generation, anchoring,
 * entry anchoring — update without the user pressing refresh.
 *
 * `enabled` lets a page poll only while something is actually in flight, to
 * avoid pointless background traffic once everything has settled.
 */
export default function AutoRefresh({
  enabled = true,
  intervalMs = 4000,
}: {
  enabled?: boolean;
  intervalMs?: number;
}) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(id);
  }, [router, enabled, intervalMs]);

  return null;
}
