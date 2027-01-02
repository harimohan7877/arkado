"use client";

import { useSettings } from "@/lib/store-hooks";
import { Settings } from "@/lib/store-types";
import { DownloadIcon, ShieldIcon, FileTextIcon, ClockIcon, MessageSquareIcon } from "@/components/icons";

interface TrustStripProps {
  /** Server-fetched settings (homepage). When provided, skips the client-side fetch. */
  settings?: Settings | null;
}

export default function TrustStrip({ settings: settingsProp }: TrustStripProps) {
  const { settings: hookSettings } = useSettings();
  const settings = settingsProp !== undefined ? settingsProp : hookSettings;

  const getIcon = (iconName: string) => {
    switch (iconName) {
      case "download":
        return <DownloadIcon size={20} />;
      case "shield":
        return <ShieldIcon size={20} />;
      case "file":
        return <FileTextIcon size={20} />;
      case "clock":
        return <ClockIcon size={20} />;
      case "support":
      default:
        return <MessageSquareIcon size={20} />;
    }
  };

  const defaultItems = [
    { title: "Digital Delivery", desc: "Access files from your order", icon: "download" },
    { title: "Secure Payment", desc: "Secure Online Payment", icon: "shield" },
    { title: "High Quality Material", desc: "Curated & pattern-decoded", icon: "file" },
    { title: "Easy Access", desc: "Anytime, anywhere on Google Drive", icon: "clock" },
    { title: "Customer Support", desc: "Quick WhatsApp response", icon: "support" },
  ];

  const items = settings?.homepage?.trust_features && settings.homepage.trust_features.length > 0
    ? settings.homepage.trust_features
    : defaultItems;

  return (
    <>
      <section
        aria-label="Store guarantees"
        className="grid grid-cols-2 gap-2 sm:hidden"
      >
        {items.map((item) => (
          <div
            key={item.title}
            className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/90 px-2.5 py-2 last:odd:col-span-2"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 [&>svg]:h-4 [&>svg]:w-4">
              {getIcon(item.icon)}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold leading-tight text-stone-900">
                {item.title}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-stone-600">
                {item.desc}
              </p>
            </div>
          </div>
        ))}
      </section>
      <section className="hidden gap-3 sm:grid sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.title} className="trust-item">
          <div className="trust-icon">{getIcon(item.icon)}</div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 leading-tight truncate">
              {item.title}
            </p>
            <p className="text-[11px] text-slate-500 leading-tight mt-0.5 truncate">
              {item.desc}
            </p>
          </div>
        </div>
      ))}
    </section>
    </>
  );
}