"use client";

import { useCallback, useEffect, useState } from "react";

export const POLL_MS = 4000;

/** Fetch JSON now and every `intervalMs` while the tab is visible. */
export function useLive<T>(url: string | null, intervalMs = POLL_MS) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<number>();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        const json = (await res.json()) as { error?: unknown };
        if (!alive) return;
        setStatus(res.status);
        if (res.ok) {
          setData(json as T);
          setError(undefined);
        } else {
          setError(typeof json.error === "string" ? json.error : "Request failed");
          if (res.status === 401) window.location.href = "/login";
        }
      } catch {
        if (alive) setError("Connection lost. Retrying…");
      }
    };
    void load();
    const timer = intervalMs > 0 ? setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, intervalMs) : undefined;
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [url, intervalMs, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, status, refresh };
}

export class ApiError extends Error {}

export async function api<T = unknown>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined || body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: unknown };
  if (!res.ok) throw new ApiError(typeof json.error === "string" ? json.error : `Request failed (${res.status})`);
  return json as T;
}

export const post = <T = unknown>(url: string, body: unknown = {}) => api<T>(url, "POST", body);
