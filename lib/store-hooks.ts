"use client";

import { useState, useEffect } from "react";
import { Settings } from "@/lib/store-types";

// Client-side memory cache and in-flight request deduplication
const CLIENT_CACHE = new Map<string, { data: any; timestamp: number }>();
const PENDING_REQUESTS = new Map<string, Promise<any>>();
const CACHE_TTL_MS = 300 * 1000;

export function clearClientStoreCache() {
  CLIENT_CACHE.clear();
  PENDING_REQUESTS.clear();
}

export async function fetchWithCache<T>(url: string, bypassCache = false): Promise<T> {
  const cached = CLIENT_CACHE.get(url);
  if (!bypassCache && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data as T;
  }

  const inFlight = PENDING_REQUESTS.get(url);
  if (inFlight) {
    return inFlight as Promise<T>;
  }

  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => {
      if (PENDING_REQUESTS.get(url) === promise) {
        CLIENT_CACHE.set(url, { data, timestamp: Date.now() });
        PENDING_REQUESTS.delete(url);
      }
      return data;
    })
    .catch((err) => {
      if (PENDING_REQUESTS.get(url) === promise) PENDING_REQUESTS.delete(url);
      throw err;
    });

  PENDING_REQUESTS.set(url, promise);
  return promise as Promise<T>;
}

export function useSettings() {
  const url = `/api/settings`;
  const [settings, setSettings] = useState<Settings | null>(() => {
    return (CLIENT_CACHE.get(url)?.data as Settings) || null;
  });
  const [loading, setLoading] = useState(() => !settings);

  useEffect(() => {
    let mounted = true;
    fetchWithCache<Settings>(url)
      .then((data) => {
        if (mounted) {
          setSettings(data && typeof data === "object" ? data : null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setSettings(null);
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [url]);

  return { settings, loading };
}