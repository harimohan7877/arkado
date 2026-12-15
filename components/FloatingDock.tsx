"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import SocialFab from "./SocialFab";
import { HomeIcon, GridIcon, FileTextIcon, CartIcon, UserIcon } from "./icons";
import { useSettings } from "@/lib/store-hooks";
import { studentCopy } from "@/lib/student-ui";

export function MobileNavigation({
  onCartClick,
  count,
}: {
  onCartClick: () => void;
  count: number;
}) {
  const path = usePathname();
  const { settings } = useSettings();
  const copy = studentCopy(settings);
  if (path.startsWith("/course/") || settings?.homepage?.discovery_hero?.mobile_nav === false)
    return null;
  const entries = [
    ["/", copy.home, HomeIcon],
    ["/exams", copy.exams, GridIcon],
    ["/free-mock-tests", copy.tests, FileTextIcon],
    ["", copy.cart, CartIcon],
    ["/auth", copy.account, UserIcon],
  ] as const;
  return (
    <nav
      aria-label="Student navigation"
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-3px_16px_#29252408] md:hidden"
    >
      {entries.map(([href, label, Icon]) => {
        const active =
          path === href || (href === "/exams" && /^\/(category|exams|search)\b/.test(path));
        const cls =
          "relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold active:bg-stone-100 " +
          (active ? "text-amber-900 bg-amber-50" : "text-stone-600");
        const content = (
          <>
            <Icon size={20} />
            <span className="max-w-full truncate">{label}</span>
          </>
        );
        return href ? (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cls}
          >
            {content}
          </Link>
        ) : (
          <button key="cart" className={cls} onClick={onCartClick}>
            {content}
            {count > 0 && (
              <span className="absolute top-1 right-[18%] rounded-full bg-amber-800 px-1.5 text-white">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
export default function FloatingDock() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  if (path.includes("admin") || path.startsWith("/free-mock-tests/")) return null;
  return (
    <div className="hidden md:block">
      <SocialFab open={open} onOpenChange={setOpen} displaced={false} />
    </div>
  );
}
