"use client";

import { practiceLaunch } from "@/lib/free-mocks/library";
import {AddKit} from "./KitActions";
import { kitCbt } from "@/lib/free-mocks/papers";
import {studentCopy} from "@/lib/student-ui";
import {useSettings} from "@/lib/store-hooks";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { StudyKit } from "@/lib/store-types";
import { BundleCardStyle } from "@/lib/store-types";
import { DEFAULT_BUNDLE_CARD_STYLE } from "@/lib/default-settings";
import { getExamLabel } from "@/lib/exam-labels";
import { finalItemPrice, useSiteSale } from "@/lib/sale-pricing";
import {
  FileTextIcon,
  ZapIcon,
  ShoppingBagIcon,
  EyeIcon,
} from "@/components/icons";

interface CourseCardProps {
  course: StudyKit;
  onBuyNow: (course: StudyKit) => void;
  cardStyle?: BundleCardStyle;
}

export default function CourseCard({
  course,
  onBuyNow,
  cardStyle,
}: CourseCardProps) {
  const [imgError, setImgError] = useState(false);
  const {settings}=useSettings();
  const copy=studentCopy(settings);
  const { paper, subject: subjectDemo } = kitCbt({ ...course }, settings?.paper_cbts);
  const demo = paper?.href ?? subjectDemo;
  const examLabel = getExamLabel(course.exam_id);
  const courseHref = `/course/${course.slug || course.id}`;

  const router = useRouter();
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const prefetched = useRef("");
  const cancelWarmup = () => clearTimeout(hoverTimer.current);
  useEffect(() => cancelWarmup, [courseHref]);

  // Only prefetch on deliberate interest, never for the whole visible grid.
  function warmKit() {
    const network = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (network?.saveData || network?.effectiveType?.includes("2g")) return;
    if (prefetched.current === courseHref) return;
    prefetched.current = courseHref;
    router.prefetch(courseHref);
  }

  const intent = {
    onMouseEnter: () => { hoverTimer.current = setTimeout(warmKit, 200); },
    onMouseLeave: cancelWarmup,
    onPointerDown: warmKit,
    onFocus: warmKit,
  };

  const style = {
    ...DEFAULT_BUNDLE_CARD_STYLE,
    ...cardStyle,
  };

  const mobileHeight = style.mobile_cover_height || 150;
  const desktopHeight = style.desktop_cover_height || 240;
  const mobilePad = style.mobile_card_padding ?? 8;
  const desktopPad = style.desktop_card_padding ?? 14;

  const coverHeightClass =
    style.mobile_aspect_ratio === "custom"
      ? "h-[var(--card-mobile-h)] sm:h-[var(--card-desktop-h)]"
      : style.mobile_aspect_ratio === "1/1"
      ? "aspect-square sm:aspect-auto sm:h-[var(--card-desktop-h)]"
      : style.mobile_aspect_ratio === "3/4"
      ? "aspect-[3/4] sm:aspect-auto sm:h-[var(--card-desktop-h)]"
      : "aspect-[4/5] sm:aspect-auto sm:h-[var(--card-desktop-h)]";

  const titleSizeClass =
    style.mobile_title_size === "xs"
      ? "text-xs sm:text-sm"
      : style.mobile_title_size === "sm"
      ? "text-sm sm:text-base font-bold"
      : "text-sm sm:text-base font-bold";

  const titleLinesClass =
    style.mobile_title_lines === 1 ? "line-clamp-1 sm:line-clamp-2" : "line-clamp-2";

  const mobileBtnText = style.button_text_mobile || (style.mobile_grid_cols === 3 ? "Buy" : style.button_text || "Buy");
  const desktopBtnText = style.button_text === "Grab This Deal" ? copy.buy : style.button_text || copy.buy;

  const isNumericStr = (s?: string) => Boolean(s && /^\d+$/.test(String(s).trim()));
  const validExam = !isNumericStr(examLabel) ? examLabel : "";
  const validBadge = course.badge && !isNumericStr(course.badge) ? course.badge : "";
  const displayTag = validExam || validBadge;
  const hasTag = Boolean(style.show_exam_tag && displayTag);

  // Site-wide sale: every product price drops automatically while the sale is live
  const { pct: salePct, isLive: saleLive } = useSiteSale();
  const salePrice = finalItemPrice(course, salePct);
  const [exam, subject] = course.title.split(/\s+:\s+/, 2);
  const strikePrice = saleLive ? course.price : course.original_price;
  const badgeText = strikePrice > salePrice ? Math.round((1 - salePrice / strikePrice) * 100) + "% OFF" : "";

  return (
    <article
      style={{
        "--card-mobile-h": `${mobileHeight}px`,
        "--card-desktop-h": `${desktopHeight}px`,
        "--card-mobile-pad": `${mobilePad}px`,
        "--card-desktop-pad": `${desktopPad}px`,
        "--btn-mobile-h": `${style.button_height_mobile || 28}px`,
      } as React.CSSProperties}
      className={`card-base flex flex-col h-full overflow-hidden bg-white group ${style.card_border_radius || "rounded-xl"}`}
    >
      {/* Cover Link to Main Page */}
      <Link
        href={courseHref}
        {...intent}
        prefetch={false}
        className={`relative w-full ${coverHeightClass} bg-stone-100 overflow-hidden cursor-pointer block`}
        aria-label={`View details for ${course.title}`}
      >
        {/* Book cover - fills full frame cleanly or shows styled fallback */}
        {course.cover_image && !imgError ? (
          <div className="relative w-full h-full overflow-hidden transition-transform duration-300 group-hover:scale-105">
            <Image
              src={course.cover_image}
              alt={course.title}
              fill
              loading="lazy"
              quality={75}
              unoptimized
              onError={() => setImgError(true)}
              className={style.cover_fit === "contain" ? "object-contain p-1 object-center" : "object-cover object-center"}
              sizes="(max-width: 640px) 50vw, 280px"
            />
          </div>
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-amber-700 via-stone-800 to-stone-900 flex flex-col items-center justify-center p-3 text-center text-white">
            <span className="text-3xl mb-1">📚</span>
            {displayTag && (
              <span className="text-[9px] uppercase tracking-wider font-extrabold text-amber-300 bg-black/40 px-2 py-0.5 rounded">
                {displayTag}
              </span>
            )}
            <p className="text-[11px] font-bold line-clamp-2 mt-2 px-1 text-stone-100">
              {course.title}
            </p>
          </div>
        )}

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-stone-900/0 group-hover:bg-stone-900/20 transition flex items-center justify-center opacity-0 group-hover:opacity-100">
          <span className="bg-white text-stone-900 text-xs font-bold px-3 py-2 rounded-md flex items-center gap-1.5 shadow-lg">
            <EyeIcon size={14} />
            View Course Details
          </span>
        </div>
      </Link>

      {/* Body */}
      <div className="p-[var(--card-mobile-pad)] sm:p-[var(--card-desktop-pad)] flex-1 flex flex-col gap-1.5 sm:gap-2">
        {hasTag && (
          <div className="flex items-center justify-between gap-1 min-h-[16px] sm:min-h-[18px]">
            <span className="text-[9px] sm:text-[10px] font-bold uppercase text-amber-800 bg-amber-50 border border-amber-200 px-1 py-0.2 rounded truncate max-w-[70%]">
              {displayTag}
            </span>
          </div>
        )}

        <Link
          href={courseHref}
          {...intent}
          prefetch={false}
          title={course.title}
          aria-label={course.title}
          className={`font-bold ${titleSizeClass} text-stone-900 leading-snug cursor-pointer hover:text-amber-700 transition`}
        >
          {subject && <span className="mb-1 line-clamp-2 text-xs font-semibold text-stone-600">{exam}</span>}
          <span className={titleLinesClass}>{subject?.replace(/ Practice Book$/i, "") || course.title}</span>
        </Link>

        {style.show_pages_format && (
          <div className="flex flex-wrap items-center gap-1 text-xs text-stone-600 font-medium">
            {!!course.pages_count && <>
              <FileTextIcon size={11} className="shrink-0" />
              <span>{course.pages_count}</span>
            </>}

            <span className="font-semibold text-emerald-800">{course.format}</span>
          </div>
        )}

        <div className="mt-auto pt-1 sm:pt-2 space-y-1 sm:space-y-1.5">
          {style.show_discount_badge && strikePrice>salePrice && <span className="inline-block rounded bg-stone-100 px-2 py-1 text-[11px] font-semibold text-stone-700">{badgeText}</span>}
          {demo && <a className="flex min-h-11 items-center justify-center rounded-lg border border-amber-800 text-xs font-bold text-amber-900" href={practiceLaunch(demo)} target="_blank" rel="noopener noreferrer">{paper || demo.startsWith("https:") ? "Try free mock test" : copy.try_demo} ↗</a>}
          {/* Inline Price + Button mode */}
          {style.button_layout === "inline_price" ? (
            <div className="flex flex-wrap items-center justify-between gap-1">
              <div className="flex items-baseline gap-1 shrink-0">
                <span className="text-base font-black text-stone-900">
                  ₹{salePrice}
                </span>
                {strikePrice > salePrice && <del className="text-xs text-stone-600">₹{strikePrice}</del>}
              </div>
              <button
                type="button"
                onClick={() => onBuyNow(course)}
                aria-label={`Buy ${course.title}`}
                data-track="buy_now"
                data-product={course.id}
                className="min-h-11 bg-amber-700 hover:bg-amber-800 text-white font-bold px-2 py-1 rounded-md text-[10px] sm:text-xs transition flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
              >
                {style.show_button_icon && <ShoppingBagIcon size={11} />}
                <span className="truncate">{mobileBtnText}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-black text-stone-900">
                  ₹{salePrice}
                </span>
                {strikePrice > salePrice && <del className="text-xs text-stone-600">₹{strikePrice}</del>}
              </div>

              {style.button_layout !== "hidden" && (
                <button
                  type="button"
                  onClick={() => onBuyNow(course)}
                  aria-label={`Buy ${course.title}`}
                data-track="buy_now"
                  data-product={course.id}
                  style={{
                    height: style.button_height_mobile ? `${style.button_height_mobile}px` : undefined,
                  }}
                  className={`w-full min-h-11 sm:min-h-0 bg-amber-700 hover:bg-amber-800 text-white font-bold transition active:scale-95 flex items-center justify-center gap-1 px-1.5 sm:px-3 cursor-pointer ${
                    style.button_layout === "compact_pill"
                      ? "rounded-full py-1 text-xs sm:py-1.5 sm:text-xs"
                      : "rounded-lg py-1 text-xs sm:py-1.5 sm:text-xs"
                  }`}
                >
                  {(style.show_button_icon || style.button_layout === "icon_only_mobile") && (
                    <ShoppingBagIcon
                      size={style.mobile_grid_cols === 3 ? 10 : 12}
                      className={!style.show_button_icon ? "shrink-0 sm:hidden" : "shrink-0"}
                    />
                  )}
                  {style.button_layout === "icon_only_mobile" ? (
                    <span className="hidden sm:inline truncate">{desktopBtnText}</span>
                  ) : (
                    <>
                      <span className="inline sm:hidden truncate font-extrabold">{mobileBtnText}</span>
                      <span className="hidden sm:inline truncate font-extrabold">{desktopBtnText}</span>
                    </>
                  )}
                </button>
              )}
            </>
          )}

          {style.button_layout !== "hidden" && !course.id.startsWith("bundle-") && <AddKit kit={course}/> }
          {style.show_instant_access && (
            <div
              className={`flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold ${
                course.delivery_ready === false ? "text-amber-800" : "text-emerald-800"
              }`}
            >
              {course.delivery_ready === false ? (
                <span className="truncate">Emailed within 1 hr</span>
              ) : (
                <>
                  <ZapIcon size={10} className="shrink-0" />
                  <span className="truncate">
                    {course.delivery_ready === true ? "Instant Download" : copy.digital}
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
