"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Course } from "@/lib/store-types";

import { useSettings } from "@/lib/store-hooks";
import { studentCopy } from "@/lib/student-ui";

type Results = {
  kits: Course[];
  mocks: { id: string; name: string }[];
  total: number;
  suggestion: string;
  failed?: boolean;
};
const empty: Results = { kits: [], mocks: [], total: 0, suggestion: "" };

export function useDiscovery(query: string, page = 0, enabled = true) {
  const key =
    enabled && (query.trim() || page)
      ? "/api/search-suggest?q=" +
        encodeURIComponent(query.trim().slice(0, 100)) +
        (page ? "&view=grid&page=" + page : "")
      : "";
  const [state, setState] = useState<{ key: string; data: Results }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        const deadline = new AbortController();
        const cancel = () => deadline.abort();
        controller.signal.addEventListener("abort", cancel, { once: true });
        const timeout = setTimeout(cancel, 10_000);
        try {
          const response = await fetch(key, { signal: deadline.signal });
          if (!response.ok) throw new Error();
          const data = await response.json();
          if (!Array.isArray(data.kits)) throw new Error();
          if (!controller.signal.aborted) setState({ key, data });
        } catch {
          if (!controller.signal.aborted) setState({ key, data: { ...empty, failed: true } });
        } finally {
          clearTimeout(timeout);
          controller.signal.removeEventListener("abort", cancel);
        }
      },
      page ? 0 : 260
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, page]);
  return {
    ...(state?.key === key ? state.data : empty),
    loading: Boolean(key && state?.key !== key),
  };
}

export function MockLinks({ data, close }: { data: Results; close?: () => void }) {
  const copy = studentCopy(useSettings().settings);
  return (
    <>
      {data.mocks.map((m) => (
        <Link
          key={m.id}
          href={"/free-mock-tests/" + m.id}
          prefetch={false}
          onClick={close}
          className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-2 text-sm font-bold text-amber-950 hover:bg-amber-100"
        >
          {m.name}
          <span className="shrink-0 text-xs text-amber-900">{copy.free_cbt} →</span>
        </Link>
      ))}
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

export function DirectoryMatches({ query, showEmpty }: { query: string; showEmpty: boolean }) {
  const data = useDiscovery(query);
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
