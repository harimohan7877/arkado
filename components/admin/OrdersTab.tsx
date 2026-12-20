"use client";

import { useState, useEffect } from "react";
import CampaignPanel from "./CampaignPanel";
import {oldestFirst} from "@/lib/admin-queue";
import { WhatsappIcon } from "@/components/icons";

export interface Order {
  id: string;
  order_id: string;
  utm_source?: string;
  db_id?: string;
  customer_name: string;
  customer_email: string;
  customer_phone?: string;
  name?: string;
  email?: string;
  phone?: string;
  delivery_mode: "whatsapp" | "gmail" | "both";
  /** PhonePe transaction id (was UTR before the PhonePe migration). */
  transaction_id: string;
  amount: number;
  course_id: string;
  course_title: string;
  exam_name: string;
  payment_status: "pending" | "paid" | "failed";
  delivery_status: "pending" | "pending_link" | "delivered";
  drive_url?: string;
  admin_note?: string;
  created_at: string;
  updated_at?: string;
  terms_accepted?: boolean;
  terms_accepted_at?: string;
  terms_version?: string;
  items?: Array<{
    id: string;
    title: string;
    price: number;
    drive_url: string;
    bundle_items?: Array<{ id: string; title: string; drive_url: string }>;
  }>;
}

interface OrdersTabProps {
  getAuthHeaders: () => Record<string, string>;
  orders?: Order[];
  initialTab?: OrderSubTab;
}

export type OrderSubTab = "pending" | "link_pending" | "approved" | "fake" | "all";

export default function OrdersTab({ getAuthHeaders, orders: initialOrders = [], initialTab = "pending" }: OrdersTabProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [loading, setLoading] = useState(true);
  const [available,setAvailable] = useState(false);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<OrderSubTab>(initialTab);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/orders", { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        if(res.headers.get("X-Arkado-Source")!=="primary" || !Array.isArray(data)) throw new Error("Unavailable");
        setOrders(data);
        setAvailable(true);
      } else throw new Error("Unavailable");
    } catch {
      setAvailable(false);
      setMessage({ type: "error", text: "ऑर्डर्स लोड करने में त्रुटि आई।" });
    } finally {
      setLoading(false);
    }
  };

  // 1. Add the Drive link & send the delivery email (paid orders only).
  // For pending_link orders the admin pastes the link in the detail
  // modal; for delivered orders this is a re-send (no link needed).
  const handleSendLink = async (order: Order, driveUrl?: string, isResend = false) => {
    if (approvingId) return;
    setApprovingId(order.id);
    setMessage(null);

    try {
      const res = await fetch(`/api/admin/orders/${order.id}/send-link`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(isResend ? { resend: true } : { drive_url: driveUrl || "" }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "लिंक नहीं भेजा जा सका।");
      }

      if (!isResend) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id || o.order_id === order.order_id
              ? { ...o, payment_status: "paid", delivery_status: "delivered", drive_url: driveUrl || o.drive_url }
              : o
          )
        );
      }

      const targetEmail = order.customer_email || order.email || "छात्र";
      const msgId = data.messageId ? ` (ID: ${String(data.messageId).slice(0, 24)}…)` : "";
      setMessage({
        type: "success",
        text: isResend
          ? `✅ ऑर्डर ${order.order_id} का Drive-link ईमेल दोबारा भेज दिया गया (${targetEmail})।${msgId}`
          : `✅ ऑर्डर ${order.order_id} का Drive-link भेज दिया गया! Google Drive नोट्स ईमेल (${targetEmail}) पर भेज दिए गए और यह 'स्वीकृत' सब-सेक्शन में चला गया।${msgId}`,
      });
    } catch (err: any) {
      console.error("Send-link error:", err);
      setMessage({
        type: "error",
        text: `❌ ईमेल भेजने में त्रुटि: ${err.message || "कृपया SMTP सेटिंग्स जांचें"}`,
      });
    } finally {
      setApprovingId(null);
    }
  };

  // 2. Mark as Fake / Rejected (Moves out of Pending into Fake sub-section)
  const handleMarkAsFake = async (order: Order) => {
    if (actionId) return;

    const confirmed = window.confirm(
      `🚫 क्या आप इस ऑर्डर को 'फर्जी / अस्वीकृत (Fake / Rejected)' में डालना चाहते हैं?\n\nOrder ID: ${order.order_id}\nनाम: ${order.customer_name || order.name}\nराशि: ₹${order.amount}\n\nयह ऑर्डर मुख्य पेंडिंग स्क्रीन से हटकर 'फर्जी' सब-सेक्शन में सुरक्षित हो जाएगा।`
    );
    if (!confirmed) return;

    setActionId(order.id);
    setMessage(null);

    try {
      const url = `/api/admin/orders/${order.id}${order.db_id ? `?db_id=${order.db_id}` : ""}`;
      const res = await fetch(url, {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ payment_status: "failed", delivery_status: "pending" }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "ऑर्डर अपडेट नहीं हो सका।");
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id || o.order_id === order.order_id || (order.db_id && o.db_id === order.db_id)
            ? { ...o, payment_status: "failed" }
            : o
        )
      );

      if (expandedOrder === order.id) setExpandedOrder(null);

      setMessage({
        type: "success",
        text: `🚫 ऑर्डर ${order.order_id} को 'फर्जी / अस्वीकृत' सब-सेक्शन में स्थानांतरित कर दिया गया।`,
      });
    } catch (err: any) {
      console.error("Mark fake error:", err);
      setMessage({
        type: "error",
        text: `❌ एरर: ${err.message || "सर्वर समस्या"}`,
      });
    } finally {
      setActionId(null);
    }
  };

  // 4b. Save internal admin note (visible only in admin panel, never to customer)
  const handleSaveNote = async (order: Order, note: string) => {
    const url = `/api/admin/orders/${order.id}${order.db_id ? `?db_id=${order.db_id}` : ""}`;
    const res = await fetch(url, {
      method: "PUT",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ admin_note: note.slice(0, 500) }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || "नोट सेव नहीं हो सका।");
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === order.id || o.order_id === order.order_id || (order.db_id && o.db_id === order.db_id)
          ? { ...o, admin_note: note.slice(0, 500) }
          : o
      )
    );
  };

  // 3. Restore Order back to Pending
  const handleRestoreOrder = async (order: Order) => {
    if (actionId) return;
    setActionId(order.id);
    setMessage(null);

    try {
      const url = `/api/admin/orders/${order.id}${order.db_id ? `?db_id=${order.db_id}` : ""}`;
      const res = await fetch(url, {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ payment_status: "pending", delivery_status: "pending" }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "ऑर्डर रीस्टोर नहीं हो सका।");
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id || o.order_id === order.order_id || (order.db_id && o.db_id === order.db_id)
            ? { ...o, payment_status: "pending", delivery_status: "pending" }
            : o
        )
      );

      if (expandedOrder === order.id) setExpandedOrder(null);

      setMessage({
        type: "success",
        text: `↻ ऑर्डर ${order.order_id} को वापस 'सत्यापन बाकी' (Pending) में रीस्टोर कर दिया गया।`,
      });
    } catch (err: any) {
      console.error("Restore error:", err);
      setMessage({
        type: "error",
        text: `❌ एरर: ${err.message || "सर्वर समस्या"}`,
      });
    } finally {
      setActionId(null);
    }
  };

  // 4. Permanently Delete Fake/Invalid Submission from Supabase Database
  const handlePermanentDelete = async (order: Order) => {
    if (actionId) return;

    const confirmed = window.confirm(
      `🗑️ क्या आप इस ऑर्डर को Supabase डेटाबेस से हमेशा के लिए पूरी तरह मिटाना (Permanently Delete) चाहते हैं?\n\nOrder ID: ${order.order_id}\nनाम: ${order.customer_name || order.name}\nराशि: ₹${order.amount}\n\n⚠️ चेतावनी: यह क्रिया वापस नहीं ली जा सकती!`
    );
    if (!confirmed) return;

    setActionId(order.id);
    setMessage(null);

    try {
      const url = `/api/admin/orders/${order.id}${order.db_id ? `?db_id=${order.db_id}` : ""}`;
      const res = await fetch(url, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "ऑर्डर नहीं हटाया जा सका।");
      }

      setOrders((prev) =>
        prev.filter(
          (o) =>
            o.id !== order.id &&
            o.order_id !== order.order_id &&
            (!order.db_id || o.db_id !== order.db_id)
        )
      );
      if (expandedOrder === order.id) setExpandedOrder(null);

      setMessage({
        type: "success",
        text: `🗑️ ऑर्डर ${order.order_id} डेटाबेस से हमेशा के लिए मिटा दिया गया।`,
      });
    } catch (err: any) {
      console.error("Delete error:", err);
      setMessage({
        type: "error",
        text: `❌ हटाने में त्रुटि: ${err.message || "सर्वर समस्या"}`,
      });
    } finally {
      setActionId(null);
    }
  };

  // 5. Export to Excel (CSV)
  const exportToExcelCSV = () => {
    const listToExport = filteredOrders;
    if (listToExport.length === 0) {
      setMessage({ type: "error", text: "डाउनलोड करने के लिए कोई ऑर्डर मौजूद नहीं है।" });
      return;
    }

    const headers = [
      "Order ID",
      "Date",
      "Customer Name",
      "Mobile Number",
      "Email Address",
      "Course Title",
      "Amount (INR)",
      "Payment Status",
      "Delivery Status",
      "Transaction ID",
      "Google Drive Link",
    ];

    const rows = listToExport.map((o) => [
      `"${o.order_id || o.id}"`,
      `"${new Date(o.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}"`,
      `"${(o.customer_name || o.name || "").replace(/"/g, '""')}"`,
      `"${(o.customer_phone || o.phone || "").replace(/"/g, '""')}"`,
      `"${(o.customer_email || o.email || "").replace(/"/g, '""')}"`,
      `"${(o.course_title || "").replace(/"/g, '""')}"`,
      o.amount || 0,
      `"${o.payment_status}"`,
      `"${o.delivery_status}"`,
      `"${(o.transaction_id || "").replace(/"/g, '""')}"`,
      `"${(o.drive_url || "").replace(/"/g, '""')}"`,
    ]);

    // Prepend UTF-8 BOM so Excel displays Hindi characters accurately
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Arkado_${activeTab}_orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setMessage({ type: "success", text: "📥 Excel (CSV) शीट सफलतापूर्वक डाउनलोड हो गई!" });
  };

  const handleSendWhatsApp = (order: Order) => {
    const txnLine = order.transaction_id ? `\nTransaction ID: ${order.transaction_id}` : "";
    // Per-kit download links: bundle orders list every kit, single-kit
    // orders list their one kit. Falls back to order.drive_url for old orders.
    let linksSection = `\n\nयहाँ आपके नोट्स व अध्ययन सामग्री की डाउनलोड लिंक उपलब्ध है:\n${order.drive_url || "https://www.arkado.store/dashboard"}`;
    const _items = (order as any).items;
    if (Array.isArray(_items)) {
      const _kitLines: string[] = [];
      for (const _li of _items) {
        if (Array.isArray(_li.bundle_items) && _li.bundle_items.length > 0) {
          for (const _k of _li.bundle_items) {
            if (_k.drive_url) _kitLines.push(`• ${_k.title}: ${_k.drive_url}`);
          }
        } else if (_li.drive_url) {
          _kitLines.push(`• ${_li.title || order.course_title}: ${_li.drive_url}`);
        }
      }
      if (_kitLines.length > 1) {
        linksSection = `\n\nआपके बंडल में ${_kitLines.length} स्टडी किट हैं — सभी डाउनलोड लिंक:\n${_kitLines.join("\n")}`;
      } else if (_kitLines.length === 1) {
        linksSection = `\n\nआपकी डाउनलोड लिंक:\n${_kitLines[0].replace(/^• /, "")}`;
      }
    }
    const msg = `नमस्ते ${order.customer_name}!\n\nआपने Arkado से "${order.course_title}" के लिए ₹${order.amount} का भुगतान किया है।\n\nOrder ID: ${order.order_id}${txnLine}${linksSection}\n\nधन्यवाद! — Team Arkado`;
    const rawDigits = (order.customer_phone || order.phone || "").replace(/\D/g, "").slice(-10);
    const phone = rawDigits ? `91${rawDigits}` : "";
    const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const copyToClipboard = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setMessage({ type: "success", text: `${label} कॉपी हो गया!` });
  };

  // Sub-Section Categories
  // pending = payment not done yet (abandoned / in-progress checkouts)
  // The delivery queue includes paid orders being processed and orders awaiting a link.
  const pendingOrders = orders.filter(
    (o) => o.payment_status !== "paid" && o.payment_status !== "failed" && o.delivery_status !== "delivered"
  );
  const linkPendingOrders = orders.filter(
    (o) => o.payment_status === "paid" && (o.delivery_status === "pending_link" || o.delivery_status === "pending")
  );
  const approvedOrders = orders.filter(
    (o) => o.payment_status === "paid" && o.delivery_status === "delivered"
  );
  const fakeOrders = orders.filter(
    (o) => o.payment_status === "failed"
  );

  // Sub-Section Filtering
  const filteredOrders = orders
    .filter((o) => {
      if (activeTab === "pending") {
        return o.payment_status !== "paid" && o.payment_status !== "failed" && o.delivery_status !== "delivered";
      }
      if (activeTab === "link_pending") {
        return linkPendingOrders.includes(o);
      }
      if (activeTab === "approved") {
        return o.payment_status === "paid" && o.delivery_status === "delivered";
      }
      if (activeTab === "fake") {
        return o.payment_status === "failed";
      }
      return true; // 'all'
    })
    .filter((o) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (o.customer_name || o.name || "").toLowerCase().includes(q) ||
        (o.customer_email || o.email || "").toLowerCase().includes(q) ||
        (o.customer_phone || o.phone || "").includes(q) ||
        (o.order_id || o.id || "").toLowerCase().includes(q) ||
        (o.transaction_id || "").toLowerCase().includes(q) ||
        (o.course_title || "").toLowerCase().includes(q)
      );
    })
    .sort((a,b)=>activeTab==="link_pending"?oldestFirst(a,b):oldestFirst(b,a));

  if (!available) return <div role="status" className="rounded-xl bg-white p-6">{loading?"ऑर्डर लोड हो रहे हैं…":"लाइव ऑर्डर उपलब्ध नहीं हैं।"} {!loading&&<button onClick={fetchOrders} className="min-h-11 underline">फिर जाँचें</button>}</div>;
  const stats = {
    total: orders.length,
    pending: pendingOrders.length,
    linkPending: linkPendingOrders.length,
    approved: approvedOrders.length,
    fake: fakeOrders.length,
    revenue: orders.filter((o) => o.payment_status === "paid").reduce((sum, o) => sum + (Number(o.amount) || 0), 0),
  };

  const getPaymentChip = (status: Order["payment_status"]) => {
    if (status === "paid") return "bg-emerald-50 text-emerald-700 border-emerald-200 font-bold";
    if (status === "failed") return "bg-red-50 text-red-700 border-red-200 font-bold";
    return "bg-amber-50 text-amber-800 border-amber-300 font-bold";
  };

  const getDeliveryChip = (status: Order["delivery_status"]) => {
    if (status === "delivered") return "bg-emerald-50 text-emerald-700 border-emerald-200 font-bold";
    if (status === "pending_link") return "bg-orange-50 text-orange-800 border-orange-300 font-bold";
    return "bg-amber-50 text-amber-800 border-amber-300 font-bold";
  };

  return (
    <div className="space-y-5">
      <CampaignPanel orders={orders} />
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-2xl border border-stone-200 shadow-xs">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-stone-900 flex items-center gap-2">
            <span>📑</span> ऑर्डर व पेमेंट (Orders & Payments)
          </h2>
          <p className="text-stone-500 text-xs sm:text-sm mt-0.5">
            PhonePe पेमेंट — 'लिंक बाकी' वाले पेड ऑर्डर में Drive लिंक डालकर 1-क्लिक में ईमेल भेजें, या फर्जी प्रविष्टियों को हटाएं।
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={exportToExcelCSV}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 transition shadow-xs cursor-pointer"
          >
            <span>📥</span>
            <span>Export to Excel (CSV)</span>
          </button>
          <button
            onClick={fetchOrders}
            disabled={loading}
            className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-xl disabled:opacity-50 transition cursor-pointer flex items-center gap-1"
          >
            <span className={loading ? "animate-spin" : ""}>↻</span>
            <span>{loading ? "लोड हो रहा है..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards - Clickable to switch sub-tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div onClick={() => setActiveTab("pending")} className="cursor-pointer">
          <StatCard
            label="⏳ पेमेंट बाकी (Pending)"
            value={stats.pending}
            accent="amber"
            highlight={stats.pending > 0}
            active={activeTab === "pending"}
          />
        </div>
        <div onClick={() => setActiveTab("link_pending")} className="cursor-pointer">
          <StatCard
            label="🔗 डिलीवरी बाकी (Delivery Queue)"
            value={stats.linkPending}
            accent="amber"
            highlight={stats.linkPending > 0}
            active={activeTab === "link_pending"}
          />
        </div>
        <div onClick={() => setActiveTab("approved")} className="cursor-pointer">
          <StatCard
            label="✅ स्वीकृत व डिलीवर्ड (Approved)"
            value={stats.approved}
            accent="emerald"
            active={activeTab === "approved"}
          />
        </div>
        <div onClick={() => setActiveTab("fake")} className="cursor-pointer">
          <StatCard
            label="🚫 फर्जी / अस्वीकृत (Fake)"
            value={stats.fake}
            accent="rose"
            active={activeTab === "fake"}
          />
        </div>
        <div>
          <StatCard
            label="💰 सत्यापित कुल आय (Revenue)"
            value={`₹${stats.revenue.toLocaleString("en-IN")}`}
            accent="emerald"
          />
        </div>
      </div>

      {/* Toast Alert Message */}
      {message && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-xs anim-fade-in-up ${
            message.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-red-50 border-red-300 text-red-800"
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="text-stone-400 hover:text-stone-700 font-bold px-1 cursor-pointer">✕</button>
        </div>
      )}

      {/* Sub-Tabs Navigation (Zero Kachra Sectioning) */}
      <div className="bg-white border border-stone-200 rounded-2xl p-2 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {/* Sub-Tab 1: Pending */}
          <button
            onClick={() => setActiveTab("pending")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition cursor-pointer shrink-0 ${
              activeTab === "pending"
                ? "bg-amber-500 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>⏳</span>
            <span>सत्यापन बाकी (Pending)</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === "pending" ? "bg-white/25 text-white" : "bg-amber-100 text-amber-900"
              }`}
            >
              {pendingOrders.length}
            </span>
          </button>

          {/* Sub-Tab: Link Pending (paid, link not ready — 1-hour promise) */}
          <button
            onClick={() => setActiveTab("link_pending")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition cursor-pointer shrink-0 ${
              activeTab === "link_pending"
                ? "bg-orange-500 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>🔗</span>
            <span>डिलीवरी बाकी (Delivery Queue)</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === "link_pending" ? "bg-white/25 text-white" : "bg-orange-100 text-orange-900"
              }`}
            >
              {linkPendingOrders.length}
            </span>
          </button>

          {/* Sub-Tab 2: Approved */}
          <button
            onClick={() => setActiveTab("approved")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition cursor-pointer shrink-0 ${
              activeTab === "approved"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>✅</span>
            <span>स्वीकृत व डिलीवर्ड (Approved)</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === "approved" ? "bg-white/25 text-white" : "bg-emerald-100 text-emerald-900"
              }`}
            >
              {approvedOrders.length}
            </span>
          </button>

          {/* Sub-Tab 3: Fake */}
          <button
            onClick={() => setActiveTab("fake")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition cursor-pointer shrink-0 ${
              activeTab === "fake"
                ? "bg-rose-600 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>🚫</span>
            <span>फर्जी / अस्वीकृत (Fake)</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === "fake" ? "bg-white/25 text-white" : "bg-rose-100 text-rose-900"
              }`}
            >
              {fakeOrders.length}
            </span>
          </button>

          {/* Sub-Tab 4: All */}
          <button
            onClick={() => setActiveTab("all")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 transition cursor-pointer shrink-0 ${
              activeTab === "all"
                ? "bg-stone-800 text-white shadow-xs"
                : "text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            }`}
          >
            <span>📋</span>
            <span>सभी ऑर्डर्स (All)</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                activeTab === "all" ? "bg-white/25 text-white" : "bg-stone-200 text-stone-800"
              }`}
            >
              {orders.length}
            </span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative min-w-[240px] md:w-72">
          <input
            type="text"
            placeholder="🔍 खोजें: नाम, मोबाइल, Transaction ID, Order ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-3 pr-8 py-1.5 rounded-xl border border-stone-300 bg-stone-50 text-stone-900 focus:border-amber-600 focus:bg-white focus:outline-none text-xs"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Excel-Style Dense Table for Desktop */}
      <div className="hidden lg:block bg-white border border-stone-200 rounded-2xl shadow-xs overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-16 text-center text-stone-400 text-sm space-y-2">
            <span className="text-3xl block">
              {activeTab === "pending" ? "🎉" : activeTab === "fake" ? "🛡️" : "📦"}
            </span>
            <p className="font-bold text-stone-700">
              {search
                ? "खोज के अनुसार कोई ऑर्डर नहीं मिला।"
                : activeTab === "pending"
                ? "कोई पेंडिंग ऑर्डर नहीं है! सभी ऑर्डर्स सत्यापित हो चुके हैं।"
                : activeTab === "approved"
                ? "अभी तक कोई स्वीकृत ऑर्डर नहीं है।"
                : activeTab === "fake"
                ? "कोई फर्जी या अस्वीकृत ऑर्डर नहीं है।"
                : "कोई ऑर्डर मौजूद नहीं है।"}
            </p>
            {activeTab === "pending" && !search && (
              <p className="text-xs text-stone-400">नया ऑर्डर आते ही वह सीधे यहाँ दिखाई देगा।</p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-stone-100/90 backdrop-blur-xs sticky top-0 z-10 border-b border-stone-300 text-stone-700 font-extrabold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3 border-r border-stone-200">तारीख / ID</th>
                  <th className="p-3 border-r border-stone-200">विद्यार्थी का नाम व फोन</th>
                  <th className="p-3 border-r border-stone-200">ईमेल (Drive Link Destination)</th>
                  <th className="p-3 border-r border-stone-200">कोर्स</th>
                  <th className="p-3 text-right border-r border-stone-200">राशि</th>
                  <th className="p-3 border-r border-stone-200">Transaction ID</th>
                  <th className="p-3 text-center border-r border-stone-200">स्थिति (Status)</th>
                  <th className="p-3 text-right min-w-[200px]">एक्शन</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 font-medium text-stone-800">
                {filteredOrders.map((order, idx) => {
                  const phoneDigits = (order.customer_phone || order.phone || "").replace(/\D/g, "").slice(-10);
                  const isApproved = order.payment_status === "paid" && order.delivery_status === "delivered";
                  const isFailed = order.payment_status === "failed";
                  const isLinkPending = order.payment_status === "paid" && (order.delivery_status === "pending_link" || order.delivery_status === "pending");
                  const isApproving = approvingId === order.id;
                  const isActing = actionId === order.id;

                  return (
                    <tr
                      key={order.id}
                      className={`hover:bg-amber-50/40 transition-colors ${
                        idx % 2 === 0 ? "bg-white" : "bg-stone-50/50"
                      } ${!isApproved && !isFailed ? "bg-amber-50/20" : isFailed ? "bg-rose-50/20" : ""}`}
                    >
                      {/* Date & Order ID */}
                      <td className="p-3 border-r border-stone-200 align-top">
                        <div className="font-mono font-bold text-stone-900 text-[11px] flex items-center gap-1">
                          <span>{order.order_id || order.id}</span>
                          <button
                            onClick={() => copyToClipboard(order.order_id || order.id, "Order ID")}
                            className="text-stone-400 hover:text-stone-700 text-[10px] cursor-pointer"
                            title="Copy Order ID"
                          >
                            📋
                          </button>
                        </div>
                        <div className="text-[10px] text-stone-400 mt-0.5">
                          {new Date(order.created_at).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </td>

                      {/* Student Name & Mobile */}
                      <td className="p-3 border-r border-stone-200 align-top">
                        <p className="font-bold text-stone-900 text-xs">{order.customer_name || order.name || "N/A"}</p>
                        {phoneDigits ? (
                          <div className="flex items-center gap-1.5 mt-1 font-mono text-[11px] text-stone-600">
                            <span>{phoneDigits}</span>
                            <a
                              href={`https://wa.me/91${phoneDigits}?text=${encodeURIComponent(
                                `नमस्ते ${order.customer_name || order.name}! Arkado Order (${order.order_id}) के संबंध में:`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-700 hover:text-emerald-800 font-bold inline-flex items-center gap-0.5 bg-emerald-50 px-1 rounded border border-emerald-200"
                              title="WhatsApp पर मैसेज करें"
                            >
                              <WhatsappIcon size={11} className="text-emerald-600 inline" /> चैट
                            </a>
                          </div>
                        ) : (
                          <span className="text-[10px] text-stone-400">नंबर नहीं दिया</span>
                        )}
                      </td>

                      {/* Email Address */}
                      <td className="p-3 border-r border-stone-200 align-top">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-stone-700 text-[11px] truncate max-w-[190px]">
                            {order.customer_email || order.email || "N/A"}
                          </span>
                          {(order.customer_email || order.email) && (
                            <button
                              onClick={() => copyToClipboard(order.customer_email || order.email || "", "Email")}
                              className="text-stone-400 hover:text-stone-700 text-[10px] cursor-pointer"
                              title="Copy Email"
                            >
                              📋
                            </button>
                          )}
                        </div>
                        <span className="text-[10px] text-amber-700 font-semibold">नोट्स इसी ईमेल पर जाएंगे</span>
                      </td>

                      {/* Course */}
                      <td className="p-3 border-r border-stone-200 align-top">
                        <p className="font-bold text-stone-900 text-xs truncate max-w-[200px]" title={order.course_title}>
                          {order.course_title}
                        </p>
                        <p className="text-[10px] text-stone-400">{order.exam_name || "Course Bundle"}</p>
                      </td>

                      {/* Amount */}
                      <td className="p-3 text-right font-black text-emerald-800 text-sm border-r border-stone-200 align-top">
                        ₹{order.amount}
                      </td>

                      {/* PhonePe Transaction ID */}
                      <td className="p-3 border-r border-stone-200 align-top">
                        {order.transaction_id && order.transaction_id.trim().length > 0 ? (
                          <div className="flex items-center gap-1 bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200 w-fit">
                            <span className="font-mono font-bold text-xs">{order.transaction_id}</span>
                            <button
                              onClick={() => copyToClipboard(order.transaction_id, "Transaction ID")}
                              className="text-emerald-700 hover:text-emerald-950 text-[10px] font-bold cursor-pointer"
                              title="Copy Transaction ID"
                            >
                              📋
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-stone-400 italic">—</span>
                        )}
                      </td>

                      {/* Status Badges */}
                      <td className="p-3 text-center border-r border-stone-200 align-top space-y-1">
                        <div>
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getPaymentChip(order.payment_status)}`}>
                            {order.payment_status === "paid" ? "₹ Paid" : order.payment_status === "failed" ? "🚫 Rejected" : "⏳ Pending"}
                          </span>
                        </div>
                        <div>
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getDeliveryChip(order.delivery_status)}`}>
                            {order.delivery_status === "delivered"
                              ? "✉️ Delivered"
                              : order.delivery_status === "pending_link"
                              ? "🔗 Link Pending"
                              : order.payment_status === "paid" ? "⏳ Delivery processing" : "⏳ Not Sent"}
                          </span>
                        </div>
                        <div>
                          {order.terms_accepted ? (
                            <span
                              className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-50 text-emerald-800 border-emerald-200"
                              title={`Terms accepted${order.terms_accepted_at ? ` on ${new Date(order.terms_accepted_at).toLocaleString("en-IN")}` : ""}${order.terms_version ? ` (v${order.terms_version})` : ""}`}
                            >
                              ✓ T&C
                            </span>
                          ) : (
                            <span
                              className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border bg-stone-100 text-stone-500 border-stone-200"
                              title="No T&C acceptance recorded (order placed before this feature)"
                            >
                              T&C —
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Contextual Actions Based on Order State */}
                      <td className="p-3 text-right align-top">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* Case 1a: Paid but link pending — add the Drive link & send */}
                          {isLinkPending && (
                            <>
                              <button
                                onClick={() => setExpandedOrder(order.id)}
                                className="px-2.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-black text-[11px] rounded-lg transition shadow-xs flex items-center gap-1 cursor-pointer"
                                title="Drive लिंक डालें व छात्र को ईमेल भेजें (1 घंटे का वादा)"
                              >
                                <span>🔗</span>
                                <span>Add Link & Send</span>
                              </button>

                              <button
                                onClick={() => handleMarkAsFake(order)}
                                disabled={isActing}
                                className="px-2 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[11px] rounded-lg border border-amber-200 transition disabled:opacity-50 cursor-pointer flex items-center gap-1"
                                title="फर्जी ऑर्डर चिन्हित करें (Move to Fake Sub-Section)"
                              >
                                {isActing ? "..." : "🚫 Fake"}
                              </button>
                            </>
                          )}

                          {/* Case 1b: Payment not done — nothing to send yet */}
                          {!isApproved && !isFailed && !isLinkPending && (
                            <>
                              <button
                                onClick={() => handleMarkAsFake(order)}
                                disabled={isActing}
                                className="px-2 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[11px] rounded-lg border border-amber-200 transition disabled:opacity-50 cursor-pointer flex items-center gap-1"
                                title="फर्जी ऑर्डर चिन्हित करें (Move to Fake Sub-Section)"
                              >
                                {isActing ? "..." : "🚫 Fake"}
                              </button>

                              <button
                                onClick={() => handlePermanentDelete(order)}
                                disabled={isActing}
                                className="px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[11px] rounded-lg border border-red-200 transition disabled:opacity-50 cursor-pointer flex items-center gap-1"
                                title="डेटाबेस से हमेशा के लिए पूरी तरह मिटाएं (Delete Permanently)"
                              >
                                {isActing ? "..." : "🗑️ Delete"}
                              </button>
                            </>
                          )}

                          {/* Case 2: Approved & Delivered */}
                          {isApproved && (
                            <>
                              <button
                                onClick={() => handleSendLink(order, undefined, true)}
                                disabled={isApproving}
                                className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-[10px] rounded-lg transition cursor-pointer"
                                title="छात्र को दोबारा ईमेल भेजें"
                              >
                                {isApproving ? "भेज रहा है..." : "↻ Re-send Email"}
                              </button>
                            </>
                          )}

                          {/* Case 3: Fake / Rejected */}
                          {isFailed && (
                            <>
                              <button
                                onClick={() => handleRestoreOrder(order)}
                                disabled={isActing}
                                className="px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-[10px] rounded-lg border border-stone-300 transition cursor-pointer"
                                title="वापस पेंडिंग में भेजें"
                              >
                                {isActing ? "..." : "↻ Restore"}
                              </button>
                              <button
                                onClick={() => handlePermanentDelete(order)}
                                disabled={isActing}
                                className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] rounded-lg transition shadow-xs cursor-pointer"
                                title="डेटाबेस से हमेशा के लिए पूरी तरह मिटाएं"
                              >
                                {isActing ? "..." : "🗑️ Delete"}
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => setExpandedOrder(order.id === expandedOrder ? null : order.id)}
                            className="px-2 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-semibold rounded-lg transition cursor-pointer"
                          >
                            विवरण
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Mobile Card View */}
      <div className="lg:hidden space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-stone-400 text-sm bg-white border border-stone-200 rounded-2xl">
            {search
              ? "खोज के अनुसार कोई ऑर्डर नहीं मिला।"
              : activeTab === "pending"
              ? "🎉 कोई पेंडिंग ऑर्डर नहीं है! सभी ऑर्डर्स सत्यापित हैं।"
              : "कोई ऑर्डर नहीं मिला।"}
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isApproved = order.payment_status === "paid" && order.delivery_status === "delivered";
            const isFailed = order.payment_status === "failed";
            const isLinkPending = order.payment_status === "paid" && (order.delivery_status === "pending_link" || order.delivery_status === "pending");
            const isApproving = approvingId === order.id;
            const isActing = actionId === order.id;
            const phoneDigits = (order.customer_phone || order.phone || "").replace(/\D/g, "").slice(-10);

            return (
              <div
                key={order.id}
                className={`bg-white border rounded-2xl p-4 space-y-3 shadow-xs ${
                  !isApproved && !isFailed ? "border-amber-300 bg-amber-50/10" : isFailed ? "border-rose-300 bg-rose-50/10" : "border-stone-200"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                      {order.order_id || order.id}
                    </span>
                    <h3 className="font-bold text-stone-900 text-sm mt-1">{order.customer_name || order.name}</h3>
                    <p className="text-[11px] text-stone-600 line-clamp-1">{order.course_title}</p>
                  </div>
                  <p className="font-black text-emerald-800 text-base shrink-0">₹{order.amount}</p>
                </div>

                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-stone-500 text-[11px]">मोबाइल:</span>
                    <span className="font-mono font-bold text-stone-800">{phoneDigits || "N/A"}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-stone-500 text-[11px]">ईमेल:</span>
                    <span className="font-mono text-stone-800 text-[11px] truncate max-w-[190px]">{order.customer_email || order.email}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-stone-500 text-[11px]">Transaction ID:</span>
                    <span className="font-mono font-bold text-emerald-700">{order.transaction_id || "—"}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className={`px-2 py-0.5 rounded-full font-bold border text-[10px] ${getPaymentChip(order.payment_status)}`}>
                    {order.payment_status === "paid" ? "₹ Paid" : order.payment_status === "failed" ? "🚫 Rejected" : "⏳ Pending"}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full font-bold border text-[10px] ${getDeliveryChip(order.delivery_status)}`}>
                    {order.delivery_status === "delivered"
                      ? "✉️ Delivered"
                      : order.delivery_status === "pending_link"
                      ? "🔗 Link Pending"
                      : "⏳ Pending Delivery"}
                  </span>
                </div>

                {/* Mobile Action Buttons */}
                <div className="flex gap-2 pt-2 border-t border-stone-200">
                  {isLinkPending && (
                    <>
                      <button
                        onClick={() => setExpandedOrder(order.id)}
                        className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-black text-xs rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs"
                      >
                        🔗 Add Link & Send
                      </button>
                      <button
                        onClick={() => handleMarkAsFake(order)}
                        disabled={isActing}
                        className="px-2.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold rounded-xl border border-amber-200 disabled:opacity-50 cursor-pointer"
                        title="Move to Fake"
                      >
                        🚫 Fake
                      </button>
                    </>
                  )}

                  {!isApproved && !isFailed && !isLinkPending && (
                    <>
                      <button
                        onClick={() => handleMarkAsFake(order)}
                        disabled={isActing}
                        className="px-2.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold rounded-xl border border-amber-200 disabled:opacity-50 cursor-pointer"
                        title="Move to Fake"
                      >
                        🚫 Fake
                      </button>
                      <button
                        onClick={() => handlePermanentDelete(order)}
                        disabled={isActing}
                        className="px-2.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold rounded-xl border border-red-200 disabled:opacity-50 cursor-pointer"
                        title="Delete Permanently"
                      >
                        🗑️ Delete
                      </button>
                    </>
                  )}

                  {isApproved && (
                    <button
                      onClick={() => handleSendLink(order, undefined, true)}
                      disabled={isApproving}
                      className="flex-1 py-2.5 bg-stone-100 text-stone-700 font-bold text-xs rounded-xl"
                    >
                      {isApproving ? "..." : "↻ Re-send"}
                    </button>
                  )}

                  {isFailed && (
                    <>
                      <button
                        onClick={() => handleRestoreOrder(order)}
                        disabled={isActing}
                        className="flex-1 py-2 bg-stone-100 text-stone-800 font-bold text-xs rounded-xl border border-stone-300"
                      >
                        ↻ Restore
                      </button>
                      <button
                        onClick={() => handlePermanentDelete(order)}
                        disabled={isActing}
                        className="px-3 py-2 bg-red-600 text-white font-bold text-xs rounded-xl"
                      >
                        🗑️ Delete
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => setExpandedOrder(order.id === expandedOrder ? null : order.id)}
                    className="px-3 py-2.5 bg-stone-100 text-stone-700 text-xs font-semibold rounded-xl"
                  >
                    विवरण
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Expanded Order Detail Modal */}
      {expandedOrder && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-stone-900/60 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={() => setExpandedOrder(null)} />
          <div className="relative bg-white border border-stone-200 rounded-t-3xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto z-10 p-5 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-stone-900">ऑर्डर संपूर्ण विवरण (Full Details)</h3>
              <button
                onClick={() => setExpandedOrder(null)}
                className="w-9 h-9 rounded-lg hover:bg-stone-100 text-stone-500 flex items-center justify-center text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            {(() => {
              const currentOrder = orders.find((o) => o.id === expandedOrder || o.order_id === expandedOrder);
              if (!currentOrder) return null;
              return (
                <OrderDetailCard
                  order={currentOrder}
                  onClose={() => setExpandedOrder(null)}
                  onSendLink={(driveUrl?: string, isResend?: boolean) => handleSendLink(currentOrder, driveUrl, isResend)}
                  onMarkFake={() => handleMarkAsFake(currentOrder)}
                  onRestore={() => handleRestoreOrder(currentOrder)}
                  onPermanentDelete={() => handlePermanentDelete(currentOrder)}
                  onSendWhatsApp={handleSendWhatsApp}
                  copyToClipboard={copyToClipboard}
                  isApproving={approvingId === currentOrder.id}
                  isActing={actionId === currentOrder.id}
                  onSaveNote={(note) => handleSaveNote(currentOrder, note)}
                />
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
  highlight,
  active,
}: {
  label: string;
  value: string | number;
  accent: "emerald" | "amber" | "stone" | "rose";
  highlight?: boolean;
  active?: boolean;
}) {
  const accents = {
    emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
    amber: "bg-amber-50 border-amber-300 text-amber-800",
    stone: "bg-stone-50 border-stone-200 text-stone-700",
    rose: "bg-rose-50 border-rose-200 text-rose-700",
  };

  return (
    <div
      className={`border rounded-2xl p-4 transition ${accents[accent]} ${
        active ? "ring-2 ring-stone-900 shadow-md scale-[1.01]" : highlight ? "ring-2 ring-amber-500/50 shadow-sm" : ""
      }`}
    >
      <p className="text-[10px] uppercase tracking-wider font-extrabold text-stone-500">{label}</p>
      <p className="text-xl sm:text-2xl font-black mt-1 text-stone-900">{value}</p>
    </div>
  );
}

function OrderDetailCard({
  order,
  onClose,
  onSendLink,
  onMarkFake,
  onRestore,
  onPermanentDelete,
  onSendWhatsApp,
  copyToClipboard,
  isApproving,
  isActing,
  onSaveNote,
}: {
  order: Order;
  onClose: () => void;
  onSendLink: (driveUrl?: string, isResend?: boolean) => void;
  onMarkFake: () => void;
  onRestore: () => void;
  onPermanentDelete: () => void;
  onSendWhatsApp: (o: Order) => void;
  copyToClipboard: (t: string, l: string) => void;
  isApproving: boolean;
  isActing: boolean;
  onSaveNote: (note: string) => Promise<void>;
}) {
  const isApproved = order.payment_status === "paid" && order.delivery_status === "delivered";
  const isFailed = order.payment_status === "failed";
  const isLinkPending = order.payment_status === "paid" && (order.delivery_status === "pending_link" || order.delivery_status === "pending");
  const [note, setNote] = useState(order.admin_note || "");
  const [savingNote, setSavingNote] = useState(false);
  const [noteMsg, setNoteMsg] = useState("");
  const [linkInput, setLinkInput] = useState(order.drive_url || "");

  // reset fields when a different order is opened
  useEffect(() => {
    setNote(order.admin_note || "");
    setNoteMsg("");
    setLinkInput(order.drive_url || "");
  }, [order.id, order.admin_note, order.drive_url]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
        <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center text-xl shrink-0">
          📦
        </div>
        <div className="min-w-0">
          <h4 className="font-bold text-stone-900 text-sm truncate">{order.course_title}</h4>
          <p className="text-xs text-stone-500">{order.exam_name || "Course Bundle"}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <DetailItem label="विद्यार्थी का नाम" value={order.customer_name || order.name || "N/A"} />
        <DetailItem
          label="ईमेल पता (नोट्स लिंक डिलीवरी)"
          value={order.customer_email || order.email || "N/A"}
          copyable
          onCopy={() => copyToClipboard(order.customer_email || order.email || "", "Email")}
        />
        <DetailItem
          label="मोबाइल / WhatsApp"
          value={order.customer_phone || order.phone || "N/A"}
          copyable
          onCopy={() => copyToClipboard(order.customer_phone || order.phone || "", "Phone")}
        />
        <DetailItem label="भुगतान राशि" value={`₹${order.amount}`} />
        <DetailItem
          label="PhonePe Transaction ID"
          value={order.transaction_id || "—"}
          copyable={Boolean(order.transaction_id)}
          onCopy={() => copyToClipboard(order.transaction_id, "Transaction ID")}
        />
        <DetailItem
          label="Order ID"
          value={order.order_id || order.id}
          copyable
          onCopy={() => copyToClipboard(order.order_id || order.id, "Order ID")}
        />
        <DetailItem
          label="तारीख व समय"
          value={new Date(order.created_at).toLocaleString("hi-IN", { timeZone: "Asia/Kolkata" })}
        />
        <DetailItem
          label="Google Drive लिंक"
          value={order.drive_url || "डिफ़ॉल्ट कोर्स ड्राइव"}
          copyable={Boolean(order.drive_url)}
          onCopy={() => copyToClipboard(order.drive_url || "", "Drive Link")}
        />
      </div>

      {/* Bundle contents — which kits are inside this order */}
      {Array.isArray((order as any).items) && (order as any).items.some((li: any) => Array.isArray(li.bundle_items) && li.bundle_items.length > 0) && (
        <div className="mt-3 p-3.5 bg-emerald-50/60 rounded-xl border border-emerald-200">
          <p className="text-xs font-bold text-emerald-900 mb-2">🎁 बंडल में शामिल किट्स ({(order as any).items.flatMap((li: any) => li.bundle_items || []).length})</p>
          <div className="space-y-1.5">
            {(order as any).items.flatMap((li: any) => li.bundle_items || []).map((k: any, i: number) => (
              <div key={i} className="flex items-center justify-between gap-2 text-xs bg-white rounded-lg px-2.5 py-1.5 border border-emerald-100">
                <span className="font-semibold text-stone-800 truncate">{i + 1}. {k.title}</span>
                {k.drive_url ? (
                  <button
                    onClick={() => copyToClipboard(k.drive_url, k.title)}
                    className="shrink-0 text-emerald-700 font-bold hover:underline"
                  >
                    📋 लिंक कॉपी
                  </button>
                ) : (
                  <span className="shrink-0 text-stone-400">लिंक नहीं है</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Drive link — paid orders whose link is pending (1-hour promise) */}
      {isLinkPending && (
        <div className="p-3.5 bg-orange-50/70 rounded-xl border border-orange-300">
          <label className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
            <span>🔗</span> Drive लिंक डालें — भेजते ही छात्र को ईमेल मिल जाएगा (1 घंटे का वादा)
          </label>
          <input
            type="url"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="https://drive.google.com/..."
            className="mt-2 w-full border border-orange-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
          />
          <p className="text-[11px] text-orange-800/80 mt-1.5">
            बंडल के हर किट का अपना लिंक पहले से है तो यह खाली छोड़ दें — किट-वार लिंक ईमेल हो जाएंगे।
          </p>
        </div>
      )}

      {/* Internal admin note — never shown to the customer */}
      <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200">
        <label className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
          <span>📝</span> अंदरूनी नोट (सिर्फ तुम्हारे लिए — ग्राहक को नहीं दिखेगा)
        </label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="e.g. कल कॉल किया — आज पेमेंट करेगा"
          className="mt-2 w-full border border-amber-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
        />
        <div className="mt-2 flex items-center gap-2">
          <button
            onClick={async () => {
              setSavingNote(true);
              setNoteMsg("");
              try {
                await onSaveNote(note.trim());
                setNoteMsg("✅ सेव हो गया");
              } catch (err: any) {
                setNoteMsg(`❌ ${err.message || "सेव नहीं हुआ"}`);
              } finally {
                setSavingNote(false);
              }
            }}
            disabled={savingNote}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition cursor-pointer"
          >
            {savingNote ? "सेव हो रहा..." : "नोट सेव करो"}
          </button>
          {noteMsg && <span className="text-[11px] font-semibold text-stone-600">{noteMsg}</span>}
        </div>
      </div>

      {/* Action Footer inside Modal */}
      <div className="flex flex-wrap gap-2 pt-4 border-t border-stone-200">
        {isLinkPending && (
          <>
            <button
              onClick={() => {
                onSendLink(linkInput.trim() || undefined, false);
                onClose();
              }}
              disabled={isApproving}
              className="flex-1 py-3 bg-orange-600 hover:bg-orange-700 text-white font-extrabold rounded-xl text-sm transition shadow-sm disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isApproving ? "ईमेल भेजा जा रहा है..." : "🔗 Send Link & Email"}
            </button>
            <button
              onClick={() => {
                onMarkFake();
                onClose();
              }}
              disabled={isActing}
              className="px-3.5 py-3 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-xl text-sm border border-amber-300 transition cursor-pointer"
            >
              🚫 Mark as Fake
            </button>
          </>
        )}

        {!isApproved && !isFailed && !isLinkPending && (
          <>
            <button
              onClick={() => {
                onMarkFake();
                onClose();
              }}
              disabled={isActing}
              className="px-3.5 py-3 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-xl text-sm border border-amber-300 transition cursor-pointer"
            >
              🚫 Mark as Fake
            </button>
            <button
              onClick={() => {
                onPermanentDelete();
                onClose();
              }}
              disabled={isActing}
              className="px-3.5 py-3 bg-red-50 hover:bg-red-100 text-red-700 font-bold rounded-xl text-sm border border-red-200 transition cursor-pointer"
            >
              🗑️ Delete Permanently
            </button>
          </>
        )}

        {isApproved && (
          <button
            onClick={() => {
              onSendLink(undefined, true);
              onClose();
            }}
            disabled={isApproving}
            className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-sm transition cursor-pointer"
          >
            ↻ Re-send Drive Link Email
          </button>
        )}

        {isFailed && (
          <>
            <button
              onClick={() => {
                onRestore();
                onClose();
              }}
              disabled={isActing}
              className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-sm border border-stone-300 transition cursor-pointer"
            >
              ↻ Restore to Pending
            </button>
            <button
              onClick={() => {
                onPermanentDelete();
                onClose();
              }}
              disabled={isActing}
              className="px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-sm transition cursor-pointer"
            >
              🗑️ Permanently Delete
            </button>
          </>
        )}

        <button
          onClick={() => {
            onSendWhatsApp(order);
          }}
          className="px-4 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-xl text-sm border border-emerald-300 transition flex items-center gap-1.5 cursor-pointer"
        >
          <WhatsappIcon size={16} className="text-emerald-600 inline" /> WhatsApp
        </button>

        <button
          onClick={onClose}
          className="px-4 py-3 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 font-semibold text-sm transition cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function DetailItem({
  label,
  value,
  copyable,
  onCopy,
}: {
  label: string;
  value: string;
  copyable?: boolean;
  onCopy?: () => void;
}) {
  return (
    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
      <p className="text-[10px] text-stone-500 uppercase tracking-wider font-bold">{label}</p>
      <div className="flex items-center justify-between gap-2 mt-1">
        <span className="font-mono text-xs text-stone-900 truncate" title={value}>
          {value}
        </span>
        {copyable && onCopy && (
          <button
            onClick={onCopy}
            className="text-[10px] bg-stone-200 hover:bg-stone-300 px-2 py-0.5 rounded font-semibold text-stone-700 shrink-0 cursor-pointer"
          >
            Copy
          </button>
        )}
      </div>
    </div>
  );
}
