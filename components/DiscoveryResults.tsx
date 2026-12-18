"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { searchKey, localSearch, rememberSearch, empty, type Results } from "@/lib/search-client";

import { useSettings } from "@/lib/store-hooks";
import { studentCopy } from "@/lib/student-ui";

export function useDiscovery(query: string, page = 0, enabled = true, directory = false, filters = "") {
  const key = enabled ? searchKey(query, page, directory) + (page && filters ? "&" + filters : "") : "";
  const [state, setState] = useState<{ key: string; data: Results }>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    void localSearch(key).then((hit) => {
      if (closed) return;
      if (hit) {
        setState({ key, data: hit });
        return;
      }
      timer = setTimeout(
        async () => {
          timeout = setTimeout(() => controller.abort(), 8000);
          try {
            const response = await fetch(key, { signal: controller.signal });
            if (!response.ok) throw new Error();
            const data = await response.json();
            if (!Array.isArray(data.kits) || !Array.isArray(data.exams)) throw new Error();
            if (!closed) {
              rememberSearch(key, data);
              setState({ key, data });
            }
          } catch {
            if (!closed) setState({ key, data: { ...empty, failed: true } });
          } finally {
            clearTimeout(timeout);
          }
        },
        page ? 0 : 260
      );
    });
    return () => {
      closed = true;
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key, page, attempt]);
  return {
    ...(key && state?.key === key ? state.data : empty),
    query,
    loading: Boolean(key && state?.key !== key),
    retry: () => {
      setState(undefined);
      retry((a) => a + 1);
    },
  };
}

export function MockLinks({
  data,
  close,
}: {
  data: Results & { query: string };
  close?: () => void;
}) {
  const copy = studentCopy(useSettings().settings);
  return (
    <>
      {data.mocks.map((m) => (
        <Link
          key={m.id}
          href={m.href}
          prefetch={false}
          onClick={close}
          className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-100"
        >
          {m.name}
          <span className="shrink-0 text-xs text-amber-900">{copy.free_cbt} →</span>
        </Link>
      ))}
      {data.mockTotal > data.mocks.length && (
        <Link
          className="block p-3 text-sm font-bold text-amber-900"
          prefetch={false}
          onClick={close}
          href={"/free-mock-tests?q=" + encodeURIComponent(data.query)}
        >
          View all matching tests ({data.mockTotal}) →
        </Link>
      )}
      {data.suggestion && (
        <Link
          href={"/search?q=" + encodeURIComponent(data.suggestion)}
          onClick={close}
          className="block p-3 text-amber-900 underline"
        >
          {copy.suggestion} {data.suggestion}?
        </Link>
      )}
      {data.failed && <p role="alert">{copy.search_error}</p>}
    </>
  );
}

export function DirectoryMatches({
  query,
  showEmpty,
  data,
}: {
  query: string;
  showEmpty: boolean;
  data: ReturnType<typeof useDiscovery>;
}) {
  if (data.loading) return <p role="status">Searching kits and free tests…</p>;
  return (
    <div className="grid gap-2">
      <MockLinks data={data} />
      {data.kits.map((kit) => (
        <Link
          className="rounded-xl border border-stone-200 bg-white p-4 text-sm font-semibold hover:border-amber-700"
          key={kit.id}
          prefetch={false}
          href={"/course/" + encodeURIComponent(kit.slug || kit.id)}
        >
          {kit.title}
        </Link>
      ))}
      {data.total > 0 ? (
        <Link
          className="py-2 font-bold text-amber-900 underline"
          href={"/search?q=" + encodeURIComponent(query)}
        >
          View all matching kits ({data.total}) →
        </Link>
      ) : (
        showEmpty &&
        !data.failed &&
        !data.mocks.length &&
        !data.suggestion && (
          <p>
            No matches yet. Try a shorter exam name or{" "}
            <Link href="/free-mock-tests" className="underline">
              browse free tests
            </Link>
            .
          </p>
        )
      )}
    </div>
  );
}
