"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CourseCard from "@/components/CourseCard";
import CartDrawer from "@/components/CartDrawer";
import SampleModal from "@/components/SampleModal";
import { Course } from "@/lib/store-types";
import {studentCopy} from "@/lib/student-ui";
import {useDiscovery, MockLinks} from "@/components/DiscoveryResults";
import { useSettings } from "@/lib/store-hooks";
import { getBundleCardStyle } from "@/lib/default-settings";
import { SearchIcon, WhatsappIcon } from "@/components/icons";
import { useCart } from "@/components/CartProvider";

function SearchPageInner() {
  const params = useSearchParams();
  const q = (params.get("q") || "").slice(0,100);
  const page = Math.max(1,Math.min(10000,Math.floor(Number(params.get("page")))||1));
  const data=useDiscovery(q,page);
  const {kits:results, loading}=data;
  const href=(n:number)=>"/search?q="+encodeURIComponent(q)+"&page="+n;
  // Global cart — survives page navigation (persisted to localStorage)
  const { items: cart, isOpen: isCartOpen, addToCart, removeItem, openCart, closeCart } = useCart();
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isSampleOpen, setIsSampleOpen] = useState(false);
  const { settings } = useSettings();

  const copy=studentCopy(settings);
  const searchCardStyle = getBundleCardStyle(settings, "all_products");
  const sMobileCols = searchCardStyle.mobile_grid_cols === 3 ? "grid-cols-3" : "grid-cols-2";
  const sDesktopCols =
    searchCardStyle.desktop_grid_cols === 6
      ? "lg:grid-cols-6"
      : searchCardStyle.desktop_grid_cols === 4
      ? "lg:grid-cols-4"
      : searchCardStyle.desktop_grid_cols === 3
      ? "lg:grid-cols-3"
      : "lg:grid-cols-5";

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar cartCount={cart.length} onCartClick={openCart} />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full">
        <div className="mb-5">
          <h1 className="text-2xl font-black text-slate-900">
            {q ? `Search results for "${q}"` : copy.all_products}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {loading ? copy.loading : data.failed ? "" : `${data.total} ${copy.kit_count}`}
          </p>
        </div>

        <form action="/search" method="GET" className="mb-6 flex max-w-2xl">
          <input
            name="q" key={q} aria-label="Search study kits" maxLength={100}
            type="text"
            defaultValue={q}
            placeholder={copy.search_placeholder}
            className="min-w-0 flex-1 px-4 py-2.5 rounded-l-md border border-slate-300 text-sm focus:outline-none focus:border-amber-700"
          />
          <button
            type="submit" aria-label="Search"
            className="px-5 bg-amber-700 hover:bg-amber-800 text-white rounded-r-md flex items-center justify-center transition"
          >
            <SearchIcon size={18} />
          </button>
        </form>

        <div className="mb-4 grid gap-2"><MockLinks data={data}/></div>
        {data.failed ? (
          <div role="alert" className="card-base space-y-3 p-5 text-stone-700">
            <p>Search took too long or could not load. Please try again.</p>
            <button type="button" className="min-h-11 rounded-lg bg-amber-800 px-4 font-semibold text-white"
              onClick={() => window.location.reload()}>Retry search</button>
          </div>
        ) : loading ? (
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
                onOpenSample={(c) => {
                  setSelectedCourse(c);
                  setIsSampleOpen(true);
                }}
                cardStyle={searchCardStyle}
              />
            ))}
          </div>
        )}
        {!loading && <nav className="mt-6 flex justify-center gap-6 text-sm font-bold text-amber-900">
          {page>1 && <Link href={href(page-1)}>← Previous</Link>}
          {page*24<data.total && <Link href={href(page+1)}>Next kits →</Link>}
        </nav>}
      </main>

      <SampleModal
        course={selectedCourse}
        isOpen={isSampleOpen}
        onClose={() => {
          setIsSampleOpen(false);
          setSelectedCourse(null);
        }}
        onBuyNow={(c) => {
          addToCart(c);
        }}
      />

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
