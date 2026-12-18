"use client";

import {KitFilters} from "@/components/KitFilters";
import {readFilters} from "@/lib/kit-filters";
import { KIT_PAGE_SIZE, paginationNumbers, kitPageHref } from "@/lib/pagination";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CourseCard from "@/components/CourseCard";
import CartDrawer from "@/components/CartDrawer";
import { studentCopy } from "@/lib/student-ui";
import { useDiscovery, MockLinks } from "@/components/DiscoveryResults";
import { useSettings } from "@/lib/store-hooks";
import { getBundleCardStyle } from "@/lib/default-settings";
import { SearchIcon } from "@/components/icons";
import { useCart } from "@/components/CartProvider";

function SearchPageInner() {
  const params = useSearchParams();
  const q = (params.get("q") || "").slice(0, 100);
  const page = Math.max(1, Math.min(10000, Math.floor(Number(params.get("page"))) || 1));
  const filters = readFilters(params);
  const encoded = new URLSearchParams(filters).toString();
  const data = useDiscovery(q, page, true, false, encoded);
  const { kits: results, loading } = data;
  const router = useRouter();
  const pages = Math.max(1, Math.ceil(data.total / KIT_PAGE_SIZE));
  const outOfRange = !loading && !data.failed && !data.partialCatalog && page > pages;
  useEffect(() => {
    if (outOfRange) router.replace(kitPageHref(q, pages, encoded));
  }, [outOfRange, pages, q, router, encoded]);
  // Global cart — survives page navigation (persisted to localStorage)
  const { items: cart, isOpen: isCartOpen, addToCart, removeItem, openCart, closeCart } = useCart();
  const { settings } = useSettings();

  const copy = studentCopy(settings);
  const searchCardStyle = getBundleCardStyle(settings, "all_products");
  const sMobileCols = searchCardStyle.mobile_grid_cols === 3 ? "grid-cols-3" : "grid-cols-2";
  // Half-card tracks keep the incomplete row centred in the five-column layout.
  const sDesktopCols =
    searchCardStyle.desktop_grid_cols === 6
      ? "lg:grid-cols-6"
      : searchCardStyle.desktop_grid_cols === 4
        ? "lg:grid-cols-4"
        : searchCardStyle.desktop_grid_cols === 3
          ? "lg:grid-cols-3"
          : "lg:grid-cols-10 lg:[&>article]:col-span-2 lg:[&>article:nth-child(5n+1):nth-last-child(4)]:col-start-2 lg:[&>article:nth-child(5n+1):nth-last-child(3)]:col-start-3 lg:[&>article:nth-child(5n+1):nth-last-child(2)]:col-start-4 lg:[&>article:nth-child(5n+1):last-child]:col-start-5";

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar cartCount={cart.length} onCartClick={openCart} />

      <main
        id="kits"
        tabIndex={-1}
        className="scroll-mt-32 outline-none flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full"
      >
        <div className="mb-5">
          <h1 className="break-words text-2xl font-black text-slate-900">
            {q ? `Search results for "${q}"` : copy.all_products}
          </h1>
          <p role="status" className="text-sm text-stone-600 mt-1">
            {loading || outOfRange ? (
              copy.loading
            ) : data.failed ? (
              ""
            ) : (
              <>
                {data.total.toLocaleString("en-IN")} {copy.kit_count}
                {pages > 1 && page <= pages && (
                  <span className="ml-3 border-l border-stone-300 pl-3">
                    {copy.page_label} {page} / {pages}
                  </span>
                )}
              </>
            )}
          </p>
        </div>

        {data.partialCatalog && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Showing a saved catalog. Some kits and prices may be out of date. <button className="font-bold underline" onClick={()=>location.reload()}>Refresh</button>
        </p>}
        <form action="/search" method="GET" className="mb-6 flex max-w-2xl">
          <input
            name="q"
            key={q}
            aria-label="Search study kits"
            maxLength={100}
            type="text"
            defaultValue={q}
            placeholder={copy.search_placeholder}
            className="min-w-0 flex-1 px-4 py-2.5 rounded-l-md border border-slate-300 text-sm focus:outline-none focus:border-amber-700"
          />
          <button
            type="submit"
            aria-label="Search"
            className="px-5 bg-amber-700 hover:bg-amber-800 text-white rounded-r-md flex items-center justify-center transition"
          >
            <SearchIcon size={18} />
          </button>
          {Object.entries(filters).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
        </form>
        <KitFilters value={filters} onChange={next=>router.replace(kitPageHref(q,1,new URLSearchParams(next).toString()),{scroll:false})}/>

        {!encoded && !data.failed && page === 1 && (
          <div className="mb-4 grid gap-2">
            <MockLinks data={data} />
          </div>
        )}
        {data.failed ? (
          <div role="alert" className="card-base space-y-3 p-5 text-stone-700">
            <p>Search took too long or could not load. Please try again.</p>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-amber-800 px-4 font-semibold text-white"
              onClick={data.retry}
            >
              Retry search
            </button>
          </div>
        ) : loading || outOfRange ? (
          <div className="text-center py-16">
            <div className="w-12 h-12 rounded-full border-4 border-slate-200 border-t-amber-700 animate-spin mx-auto" />
          </div>
        ) : results.length === 0 ? (
          <div className="text-center py-16 card-base">
            <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
              <SearchIcon size={22} />
            </div>
            <h3 className="font-bold text-slate-800 text-base">{copy.empty}</h3>
            <p className="text-xs text-slate-500 mt-1">{copy.empty_hint}</p>
            <Link href="/search" className="btn-primary mt-4 inline-flex">
              Browse All Products
            </Link>
          </div>
        ) : (
          <div
            style={{ gap: searchCardStyle.card_gap ? `${searchCardStyle.card_gap}px` : undefined }}
            className={`grid ${sMobileCols} sm:grid-cols-3 ${sDesktopCols} gap-3 sm:gap-4`}
          >
            {results.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                onBuyNow={(c) => {
                  addToCart(c);
                }}
                cardStyle={searchCardStyle}
              />
            ))}
          </div>
        )}
        {!loading && !data.failed && !outOfRange && pages > 1 && page <= pages && (
          <nav aria-label={copy.kit_pages} className="mt-8 border-t border-stone-200 pt-5">
            <div className="flex items-center justify-center gap-1 sm:gap-2">
              {paginationNumbers(page, pages).map((n) =>
                typeof n === "number" ? (
                  <Link
                    key={n}
                    href={kitPageHref(q, n, encoded)}
                    onNavigate={() => {
                      document.getElementById("kits")?.focus({ preventScroll: true });
                      window.scrollTo({ top: 0, behavior: "instant" });
                    }}
                    prefetch={false}
                    aria-label={copy.page_label + " " + n}
                    aria-current={page === n ? "page" : undefined}
                    className="inline-flex min-h-11 min-w-0 w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-sm font-bold tabular-nums text-stone-800 transition hover:border-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 aria-[current=page]:border-orange-800 aria-[current=page]:bg-orange-800 aria-[current=page]:text-white"
                  >
                    {n}
                  </Link>
                ) : (
                  <span key={n} aria-hidden="true" className="px-0.5 text-stone-500 sm:px-2">
                    …
                  </span>
                )
              )}
            </div>
            <p className="mt-3 text-center text-sm tabular-nums text-stone-600">
              {(page - 1) * KIT_PAGE_SIZE + 1}–{(page - 1) * KIT_PAGE_SIZE + results.length} /{" "}
              {data.total.toLocaleString("en-IN")} {copy.kit_count}
            </p>
          </nav>
        )}
      </main>

      <CartDrawer
        isOpen={isCartOpen}
        onClose={closeCart}
        cartItems={cart}
        onRemoveItem={removeItem}
      />

      <Footer />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchPageInner />
    </Suspense>
  );
}
