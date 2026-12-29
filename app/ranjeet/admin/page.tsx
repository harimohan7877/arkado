"use client";

import { useState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import CategoriesTab from "@/components/admin/CategoriesTab";
import FeaturedTab from "@/components/admin/FeaturedTab";
import ExamsTab from "@/components/admin/ExamsTab";
import CoursesTab from "@/components/admin/CoursesTab";
import {queueAge,type CourseIssue} from "@/lib/admin-queue";
import OrdersTab, { type OrderSubTab } from "@/components/admin/OrdersTab";
import SecurityTab from "@/components/admin/SecurityTab";
import MuseAccess from "@/components/admin/MuseAccess";
import MuseDraftList from "@/components/admin/MuseDraftList";
import ReviewsTab from "@/components/admin/ReviewsTab";
import SettingsTab from "@/components/admin/SettingsTab";
import SectionsTab from "@/components/admin/SectionsTab";
import BlogTab from "@/components/admin/BlogTab";
import CategoryExportButton from "@/components/admin/CategoryExportButton";
import CategoryGridControl from "@/components/admin/CategoryGridControl";

interface AlertOrderItem {
  order_id: string;
  name: string;
  amount: number;
  hours_ago: number;
  minutes: number|null;
}

interface AlertCourseItem {
  id: string;
  title: string;
}

interface StatsAlerts {
  pendingOrders: number;
  stalePendingOrders: { count: number; items: AlertOrderItem[] };
  undeliveredPaid: { count: number; items: AlertOrderItem[] };
  coursesNoCover: { count: number; items: AlertCourseItem[] };
  coursesNoSample: { count: number; items: AlertCourseItem[] };
  coursesNoDrive: { count: number; items: AlertCourseItem[] };
}

interface Stats {
  activeCourses:number;
  previewsToCheck:number;
  incomplete:boolean;
  ordersReady:boolean;
  coursesReady:boolean;
  sources:Record<string,{source:string;timestamp:number}>;
  totalRevenue: number;
  totalOrders?: number;
  warning?: string;
  alerts?: StatsAlerts | null;
  storage?: {
    jsonStoreBytes: number;
    uploads: { files: number; bytes: number; source:string } | null;
    dbRows: { orders: number|null; products: number|null };
  };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

type TabType = "dashboard" | "categories" | "featured" | "sections" | "exams" | "courses" | "orders" | "blog" | "settings" | "security" | "reviews";

const NAV_ITEMS: { id: TabType; label: string; short: string; icon: string }[] = [
  { id: "dashboard", label: "Dashboard", short: "Dashboard", icon: "" },
  { id: "categories", label: "Categories", short: "Categories", icon: "" },
  { id: "featured", label: "Featured & New Arrivals", short: "Featured", icon: "" },
  { id: "sections", label: "Sections Layout", short: "Sections", icon: "" },
  { id: "exams", label: "Exams", short: "Exams", icon: "" },
  { id: "courses", label: "Courses & Books", short: "Courses", icon: "" },
  { id: "orders", label: "Orders", short: "Orders", icon: "" },
  { id: "reviews", label: "Reviews", short: "Reviews", icon: "" },
  { id: "blog", label: "Blog / Articles", short: "Blog", icon: "" },
  { id: "security", label: "Security", short: "Security", icon: "" },
  { id: "settings", label: "Settings", short: "Settings", icon: "" },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>("categories");
  const [issue,setIssue]=useState<CourseIssue>("all");
  const [orderTab, setOrderTab] = useState<OrderSubTab>("pending");
  const [stats, setStats] = useState<Stats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  // Auth rides on the HttpOnly session cookie set by /api/admin/login —
  // same-origin fetch sends it automatically, so no token is needed here.
  // The raw passcode is never stored in JS, localStorage, or cookies.
  const getAuthHeaders = () => ({
    "Content-Type": "application/json",
  });

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // Session cookie may already be gone — still navigate to login.
    }
    router.push("/ranjeet/admin/login");
  };

  const fetchStats = async () => {
    setStats(null);
    setLoadingStats(true);
    try {
      const res = await fetch("/api/admin/stats", { headers: getAuthHeaders() });
      if (res.status === 401) {
        // Session expired or invalid — proxy will also bounce, go to login.
        router.push("/ranjeet/admin/login");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch {
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    startTransition(() => {
      if (activeTab === "dashboard") {
        fetchStats();
      }
    });
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-stone-100 flex flex-col font-sans">
      {/* Top Header */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex flex-wrap gap-2 items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative h-8 w-24 sm:h-9 sm:w-32">
              <Image
                src="/logo.svg"
                alt="Arkado"
                fill
                priority
                unoptimized
                className="object-contain"
              />
            </div>
            <span className="hidden sm:inline-block px-2.5 py-0.5 bg-amber-100 text-amber-800 text-[11px] font-bold rounded-full">
              एडमिन पोर्टल
            </span>
          </div>

          <div className="contents sm:flex sm:items-center sm:gap-3">
            {activeTab === "categories" && (
              <div className="order-last flex w-full flex-wrap items-center gap-2 sm:order-none sm:w-auto">
                <CategoryGridControl getAuthHeaders={getAuthHeaders} />
                <CategoryExportButton getAuthHeaders={getAuthHeaders} />
              </div>
            )}
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1"
            >
              <span>🌐</span>
              <span className="sr-only sm:not-sr-only">वेबसाइट देखें</span>
            </a>
            <button
              onClick={handleLogout}
              className="text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>🔒</span>
              <span>लॉगआउट</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1 py-1 scrollbar-none">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => {setIssue("all"); setOrderTab("pending"); setActiveTab(item.id)}}
              aria-pressed={activeTab===item.id} className={`min-h-11 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === item.id
                  ? "bg-amber-800 text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6">
        {activeTab === "categories" && <CategoriesTab getAuthHeaders={getAuthHeaders} />}
        {activeTab === "featured" && <FeaturedTab getAuthHeaders={getAuthHeaders} />}
        {activeTab === "sections" && <SectionsTab getAuthHeaders={getAuthHeaders} />}
        {activeTab === "exams" && <ExamsTab getAuthHeaders={getAuthHeaders} />}
        {activeTab === "courses" && <CoursesTab initialIssue={issue} getAuthHeaders={getAuthHeaders} />}
        {activeTab === "security" && <><SecurityTab /><MuseAccess /><MuseDraftList /></>}
        {activeTab === "reviews" && <ReviewsTab />}
        {activeTab === "settings" && <SettingsTab getAuthHeaders={getAuthHeaders} />}

        {activeTab === "dashboard" && (
          <div className="space-y-4">
            {!loadingStats && (!stats || stats.incomplete) && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              लाइव डेटा उपलब्ध नहीं है — {[!stats?.ordersReady && "ऑर्डर",!stats?.coursesReady && "किट"].filter(Boolean).join(", ")}।
              <button className="ml-3 min-h-11 font-bold underline" onClick={fetchStats}>फिर जाँचें</button>
            </div>}
            {stats && !loadingStats && <div className="flex flex-wrap items-center gap-3 text-xs text-stone-700">
              {["orders","courses","categories"].map(key=>{
                const info=stats.sources?.[key];
                return <span key={key}>{key} · {info?.source || "unavailable"} {info && new Date(info.timestamp).toLocaleTimeString("en-IN")}</span>
              })}
              <button onClick={fetchStats} className="min-h-11 font-bold underline">Refresh</button>
            </div>}
            {!loadingStats && stats?.alerts && (
              <div className="border border-stone-200 bg-white rounded-2xl p-5 shadow-xs">
                <h2 className="font-extrabold text-stone-900">आज के काम</h2>
                {stats.alerts.stalePendingOrders.count === 0 &&
                stats.alerts.undeliveredPaid.count === 0 &&
                stats.alerts.pendingOrders === 0 &&
                stats.alerts.coursesNoCover.count === 0 &&
                stats.alerts.coursesNoSample.count === 0 &&
                stats.alerts.coursesNoDrive.count === 0 && !stats.previewsToCheck && !stats.incomplete ? (
                  <p className="text-xs text-emerald-700 font-semibold mt-2">
                    ✅ सब बढ़िया है — कोई pending काम नहीं है।
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {stats.ordersReady && stats.alerts.undeliveredPaid.count > 0 && (
                      <div className="bg-white rounded-xl border border-amber-200 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-amber-800">
                            🟠 {stats.alerts.undeliveredPaid.count} भुगतान वाले ऑर्डर की डिलीवरी बाकी है। सबसे पुराने पहले, समय ऑर्डर बनने से।
                          </p>
                          <button
                            onClick={() => { setOrderTab("link_pending"); setActiveTab("orders"); }}
                            className="text-[11px] font-bold text-amber-700 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
                          >
                            Orders देखो
                          </button>
                        </div>
                        <div className="mt-2 space-y-1">
                          {stats.alerts.undeliveredPaid.items.map((o) => (
                            <p key={o.order_id} className="text-[11px] text-stone-600 font-mono">
                              {o.order_id} • {o.name} • ₹{o.amount} • <strong className={(o.minutes??0)>=60?"text-red-800":"text-amber-900"}>{queueAge(o.minutes)}</strong>
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                    {stats.ordersReady && stats.alerts.stalePendingOrders.count > 0 && (
                      <div className="bg-white rounded-xl border border-red-200 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-red-800">
                            {stats.alerts.stalePendingOrders.count} ऑर्डर 24 घंटे से लंबित हैं। भुगतान जाँचें।
                          </p>
                          <button
                            onClick={() => { setOrderTab("pending"); setActiveTab("orders"); }}
                            className="text-[11px] font-bold text-red-700 bg-red-100 hover:bg-red-200 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
                          >
                            Orders देखो
                          </button>
                        </div>
                        <div className="mt-2 space-y-1">
                          {stats.alerts.stalePendingOrders.items.map((o) => (
                            <p key={o.order_id} className="text-[11px] text-stone-600 font-mono">
                              {o.order_id} • {o.name} • ₹{o.amount} • {o.hours_ago}h se
                            </p>
                          ))}
                        </div>
                      </div>
                    )}
                    {stats.ordersReady && stats.alerts.pendingOrders > stats.alerts.stalePendingOrders.count && (
                      <p className="text-xs text-stone-600 font-semibold px-1">
                        ⏳ कुल {stats.alerts.pendingOrders} orders payment-verification के इंतज़ार में हैं।
                      </p>
                    )}
                    {stats.coursesReady && stats.previewsToCheck>0 && <button className="min-h-11 text-sm font-bold text-amber-900 underline" onClick={()=>{setIssue("demo");setActiveTab("courses")}}>{stats.previewsToCheck} डेमो का मिलान करें →</button>}
                    {stats.coursesReady && stats.alerts.coursesNoDrive.count > 0 && (
                      <div className="bg-white rounded-xl border border-red-200 p-3 flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-red-800">
                          🔴 {stats.alerts.coursesNoDrive.count} किट में डिलीवरी लिंक बाकी है। भुगतान के बाद 1 घंटे में लिंक भेजना होगा।
                        </p>
                        <button
                          onClick={() => {setIssue("drive");setActiveTab("courses")}}
                          className="text-[11px] font-bold text-red-700 bg-red-100 hover:bg-red-200 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
                        >
                          Courses देखो
                        </button>
                      </div>
                    )}
                    {stats.coursesReady && stats.alerts.coursesNoCover.count > 0 && (
                      <div className="bg-white rounded-xl border border-amber-200 p-3 flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-amber-800">
                          🟡 {stats.alerts.coursesNoCover.count} courses में cover image नहीं है
                        </p>
                        <button
                          onClick={() => {setIssue("cover");setActiveTab("courses")}}
                          className="text-[11px] font-bold text-amber-700 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
                        >
                          Courses देखो
                        </button>
                      </div>
                    )}
                    {stats.coursesReady && stats.alerts.coursesNoSample.count > 0 && (
                      <div className="bg-white rounded-xl border border-amber-200 p-3 flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-amber-800">
                          🟡 {stats.alerts.coursesNoSample.count} courses में sample PDF नहीं है
                        </p>
                        <button
                          onClick={() => {setIssue("sample");setActiveTab("courses")}}
                          className="text-[11px] font-bold text-amber-700 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
                        >
                          Courses देखो
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-extrabold text-stone-900">प्लेटफ़ॉर्म ओवरव्यू</h2>
            {loadingStats ? (
              <p className="text-xs text-stone-500">आंकड़े लोड हो रहे हैं...</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
                  <div className="text-xl font-extrabold text-stone-900">{!stats?.coursesReady ? "—" : stats?.activeCourses ?? "—"}</div>
                  <div className="text-xs text-stone-500 mt-1">सक्रिय किट</div>
                </div>
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200">
                  <div className="text-xl font-extrabold text-emerald-800">{!stats?.ordersReady ? "—" : `₹${stats.totalRevenue}`}</div>
                  <div className="text-xs text-emerald-600 mt-1">कुल आय</div>
                </div>
                <div className="p-4 bg-amber-50 rounded-xl border border-amber-200">
                  <div className="text-xl font-extrabold text-amber-800">{!stats?.ordersReady ? "—" : stats?.totalOrders ?? "—"}</div>
                  <div className="text-xs text-amber-600 mt-1">कुल ऑर्डर्स</div>
                </div>
                <div className="p-4 bg-sky-50 rounded-xl border border-sky-200">
                  <div className="text-xl font-extrabold text-sky-800">{!stats?.coursesReady ? "—" : stats?.previewsToCheck ?? "—"}</div>
                  <div className="text-xs text-sky-600 mt-1">डेमो मिलान बाकी</div>
                </div>
              </div>
            )}
          </div>

          {/* Storage usage */}
          {!loadingStats && stats?.storage && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-3">
              <h2 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
                <span>💾</span> स्टोरेज
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
                  <div className="text-lg font-extrabold text-stone-900">{formatBytes(stats.storage.jsonStoreBytes)}</div>
                  <div className="text-xs text-stone-500 mt-1">JSON डेटा (courses, orders, settings…)</div>
                </div>
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
                  <div className="text-lg font-extrabold text-stone-900">{stats.storage.uploads ? formatBytes(stats.storage.uploads.bytes) : "—"}</div>
                  <div className="text-xs text-stone-500 mt-1">{stats.storage.uploads ? `${stats.storage.uploads.source} · ${stats.storage.uploads.files} files · अधिकतम 5 मिनट पुराना` : "स्टोरेज की पुष्टि नहीं हुई"}</div>
                </div>
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
                  <div className="text-lg font-extrabold text-stone-900">{stats.incomplete ? "—" : Number(stats.storage.dbRows.orders) + Number(stats.storage.dbRows.products)}</div>
                  <div className="text-xs text-stone-500 mt-1">DB rows {stats.incomplete ? "" : `(${stats.storage.dbRows.orders} orders + ${stats.storage.dbRows.products} products)`}</div>
                </div>
              </div>
              <p className="text-[11px] text-stone-400">
                ये स्टोरेज आँकड़े हैं। डेटा डाउनलोड और बचे हुए कोटे की जानकारी Supabase में जाँचें।
              </p>
              <button
                onClick={async () => {
                  try {
                    const res = await fetch("/api/admin/export", { headers: getAuthHeaders() });
                    if (!res.ok) throw new Error("Export failed");
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `arkado-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                  } catch {
                    alert("Backup download nahi ho paya — phir try karo.");
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                <span>💾</span> Catalog Backup Download Karo
              </button>
              <p className="text-[11px] text-stone-400">Courses, categories, featured, blog aur settings — ek JSON file mein. (Orders ismein nahi hain — unka alag CSV export Orders tab mein hai.)</p>
            </div>
          )}

          </div>
        )}

        {activeTab === "orders" && <OrdersTab getAuthHeaders={getAuthHeaders} initialTab={orderTab} />}
        {activeTab === "blog" && <BlogTab getAuthHeaders={getAuthHeaders} />}
      </main>
    </div>
  );
}
