import { archivedTest } from "./test-archive";
import { normalizeIdentity } from "./business-identity";
import { capPageLifetime } from "./page-lifetime";
import {savedKits, syncSnapshot} from "./catalog-snapshot";
import { sanitizePublicCourse } from "./public-course";
import { commerceEvent } from "@/lib/commerce-events";
import { readFile, writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname } from "path";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { r2Upload } from "@/lib/r2";
import { SETTINGS_COLUMNS, SUPABASE_COLUMN_MAP } from "@/lib/constants";
import { applySettingsPatch, isSettingsObject } from "@/lib/settings-patch";
import { examSlug } from "@/lib/exam-slug";
import type { Exam, StudyKit } from "@/lib/store-types";
import routeKits from "../data/exam-route-kit-ids.json";

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/tiff",
  "image/svg+xml",
  "image/avif",
  "image/x-icon",
  "image/vnd.microsoft.icon",
];

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB

// Cover images + exam logos moved from Supabase Storage to Cloudflare R2
// (same bucket name and object keys, so the migration is a pure prefix swap).
// Rewrite at read time so both the DB rows and the local fallback snapshot
// serve R2 URLs while Supabase REST is 402-restricted. Once the DB itself is
// rewritten (after the 16 Dec reset) this becomes a no-op for R2 URLs.
const SUPABASE_COVER_PREFIX =
  "https://juhffafyorfjtahscups.supabase.co/storage/v1/object/public/arkado-uploads/";
const R2_PUBLIC_BASE = (
  process.env.R2_PUBLIC_URL || "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev"
).replace(/\/+$/, "") + "/";
// These four migrated object keys return 404. Serve the matching Arkado artwork
// from the deployment until the original R2 objects are restored.
const LOCAL_COVER_REPLACEMENTS = new Map([
  ["images/bundles/rajasthan-cet-2026-bundle.png", "/images/bundles/rajasthan-cet-12-2026-complete-selection-kit.jpg"],
  ["images/bundles/rajasthan-cet-grad-2026-bundle.png", "/images/bundles/rajasthan-cet-grad-2026-complete-selection-kit.jpg"],
  ["categories/img_1789710097234_m0h70.jpg", "/images/categories/rajasthan_category_logo.jpg"],
  ["categories/img_1789710087235_e96n4.jpg", "/images/categories/ssc_category_logo.jpg"],
]);

export function coverToR2(url: unknown): string {
  if (typeof url !== "string" || !url) return "";
  const prefix = [SUPABASE_COVER_PREFIX, R2_PUBLIC_BASE].find((base) => url.startsWith(base));
  if (!prefix) return url;
  const key = url.slice(prefix.length);
  return LOCAL_COVER_REPLACEMENTS.get(key) ?? R2_PUBLIC_BASE + key;
}

export function isAllowedImageType(mimeType?: string | null, fileName?: string | null): boolean {
  if (mimeType && (mimeType.startsWith("image/") || ALLOWED_IMAGE_TYPES.includes(mimeType.toLowerCase()))) {
    return true;
  }
  if (fileName) {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff", "svg", "avif", "ico"].includes(ext || "")) {
      return true;
    }
  }
  return false;
}

function getCandidatePaths(localFilePath: string): string[] {
  const norm = localFilePath.replaceAll("\\", "/");
  // Keep Next's file tracer inside the two directories used by the store.
  if (norm.split("/").includes("..")) throw new Error("Invalid storage path");
  if (norm.startsWith("data/")) return [join(process.cwd(), "data", norm.slice(5))];
  if (norm.startsWith("public/")) return [join(process.cwd(), "public", norm.slice(7))];
  throw new Error("Unsupported storage path");
}

export async function saveUploadedFile(file: File, folder: string = "logos", customName?: string): Promise<string> {
  try {
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    let outputBuffer: Buffer = buffer;
    let ext = file.name ? file.name.split(".").pop()?.toLowerCase() || "png" : "png";
    let mimeType = file.type || `image/${ext}`;

    try {
      // Dynamic import so sharp never breaks module evaluation on Linux / Vercel Serverless
      const sharpModule = await import("sharp");
      const sharp = sharpModule.default || sharpModule;
      outputBuffer = await sharp(buffer)
        .rotate() // Automatically orient based on EXIF (fixes camera rotation from smartphones)
        .resize({
          width: 1920,
          height: 1920,
          fit: "inside",
          withoutEnlargement: true,
        }) // Resize huge images down to max 1920px while preserving aspect ratio
        .webp({
          quality: 82, // Optimal visual quality vs byte size
          effort: 4,
        })
        .toBuffer();
      ext = "webp";
      mimeType = "image/webp";
    } catch {
      // A failed decode must never be published as a valid cover.
      return "";
    }

    // Clean customName and strip any existing extension like .jpg, .png, etc.
    const cleanBaseName = (customName || `${folder}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`)
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_");

    const fileName = `${cleanBaseName}.${ext}`;
    const storagePath = `${folder}/${fileName}`;

    // 1. Primary: Upload to Cloudflare R2 (Public bucket 'arkado-uploads')
    // Same object keys as Supabase used, so the DB rewrite is a prefix swap.
    const r2Url = await r2Upload(storagePath, outputBuffer, mimeType);
    if (r2Url) {
      // Also try writing to local disk for local dev
      try {
        const relativePath = `uploads/${folder}/${fileName}`;
        const candidates = getCandidatePaths(`public/${relativePath}`);
        for (const p of candidates) {
          const dir = dirname(p);
          await mkdir(dir, { recursive: true });
          await writeFile(p, outputBuffer);
        }
      } catch {}

      return r2Url;
    }

    // 2. Fallback: Upload to Supabase Storage (Public bucket 'arkado-uploads')
    // Gives permanent, high-speed CDN URL that never 404s or disappears on Vercel deployments
    try {
      const { data: uploadData, error: uploadErr } = await supabaseAdmin.storage
        .from("arkado-uploads")
        .upload(storagePath, outputBuffer, {
          contentType: mimeType,
          upsert: true,
        });

      if (!uploadErr && uploadData?.path) {
        const { data: publicUrlData } = supabaseAdmin.storage
          .from("arkado-uploads")
          .getPublicUrl(storagePath);

        if (publicUrlData?.publicUrl) {
          // Also try writing to local disk for local dev
          try {
            const relativePath = `uploads/${folder}/${fileName}`;
            const candidates = getCandidatePaths(`public/${relativePath}`);
            for (const p of candidates) {
              const dir = dirname(p);
              await mkdir(dir, { recursive: true });
              await writeFile(p, outputBuffer);
            }
          } catch {}

          return publicUrlData.publicUrl;
        }
      } else if (uploadErr) {
        console.warn("[saveUploadedFile] Supabase storage upload warning:", uploadErr.message);
      }
    } catch (sbStorageErr) {
      console.warn("[saveUploadedFile] Supabase storage exception:", sbStorageErr);
    }

    // Never store an image in a database field or claim a temporary write is durable.
    return "";
  } catch (err) {
    console.error("[store-data] Upload error:", err);
    return "";
  }
}

export async function saveUploadedHtmlFile(file: File, customName?: string): Promise<string> {
  try {
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const cleanBaseName = (customName || `mock_test_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`)
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_");

    const fileName = `${cleanBaseName}.html`;
    const storagePath = `mock-tests/${fileName}`;

    // 1. Primary: Upload to Cloudflare R2 (Public bucket 'arkado-uploads')
    // The /mock-tests/ route serves the file, so the returned URL stays the route URL.
    const r2Url = await r2Upload(storagePath, buffer, "text/html; charset=utf-8");
    if (r2Url) {
      // Also try writing to local disk for local dev
      try {
        const relativePath = `mock-tests/${fileName}`;
        const candidates = getCandidatePaths(`public/${relativePath}`);
        for (const p of candidates) {
          const dir = dirname(p);
          await mkdir(dir, { recursive: true });
          await writeFile(p, buffer);
        }
      } catch {}

      return `/mock-tests/${fileName}`;
    }

    // 2. Fallback: Upload to Supabase Storage (Public bucket 'arkado-uploads')
    try {
      const { data: uploadData, error: uploadErr } = await supabaseAdmin.storage
        .from("arkado-uploads")
        .upload(storagePath, buffer, {
          contentType: "text/html; charset=utf-8",
          upsert: true,
        });

      if (!uploadErr && uploadData?.path) {
        const { data: publicUrlData } = supabaseAdmin.storage
          .from("arkado-uploads")
          .getPublicUrl(storagePath);

        if (publicUrlData?.publicUrl) {
          // Also try writing to local disk for local dev
          try {
            const relativePath = `mock-tests/${fileName}`;
            const candidates = getCandidatePaths(`public/${relativePath}`);
            for (const p of candidates) {
              const dir = dirname(p);
              await mkdir(dir, { recursive: true });
              await writeFile(p, buffer);
            }
          } catch {}

          return `/mock-tests/${fileName}`;
        }
      } else if (uploadErr) {
        console.warn("[saveUploadedHtmlFile] Supabase storage warning:", uploadErr.message);
      }
    } catch (sbErr) {
      console.warn("[saveUploadedHtmlFile] Supabase storage exception:", sbErr);
    }

    // A serverless filesystem cannot persist an upload for the next request.
    if (process.env.NODE_ENV === "production") return "";
    try {
      const relativePath = `mock-tests/${fileName}`;
      const candidates = getCandidatePaths(`public/${relativePath}`);
      for (const p of candidates) {
        const dir = dirname(p);
        await mkdir(dir, { recursive: true });
        await writeFile(p, buffer);
      }
    } catch (writeErr) {
      console.error("[saveUploadedHtmlFile] Local write error:", writeErr);
      return "";
    }

    return `/mock-tests/${fileName}`;
  } catch (err) {
    console.error("[saveUploadedHtmlFile] Upload error:", err);
    return "";
  }
}

export type StoreSource = "primary" | "backup" | "snapshot" | "unavailable";
export type ReadInfo = {source: StoreSource; timestamp: number};
interface CacheEntry {
  source: StoreSource;
  data: any;
  timestamp: number;
}

const SERVER_STORE_CACHE: Record<string, CacheEntry> = {};
const CACHE_TTL_MS = 10 * 1000; // 10 seconds server cache for instant admin reflection

const VIEW_COLUMNS: Record<string, string> = {
  categories: "category_tree",
  settings: "storefront_settings",
  featured_exams: "featured_collections",
};

function featuredCollections(value: unknown) {
  const source = isSettingsObject(value) ? value : {};
  return {
    featured_exams: Array.isArray(source.featured_exams) ? source.featured_exams : [],
    new_arrivals: Array.isArray(source.new_arrivals) ? source.new_arrivals : [],
  };
}

export function hydrateSettingsWithEnv(settings: Record<string, any>) {
  if (!settings || typeof settings !== "object") return;
  const isPlaceholder = (val?: string) =>
    !val ||
    val.includes("PLACEHOLDER") ||
    val.includes("example.com") ||
    val === "910000000000" ||
    val === "+91 0000000000";

  if (process.env.DEFAULT_WHATSAPP_NUMBER && isPlaceholder(settings.whatsapp_support_number)) {
    settings.whatsapp_support_number = process.env.DEFAULT_WHATSAPP_NUMBER;
  }
  if (process.env.DEFAULT_SUPPORT_EMAIL && isPlaceholder(settings.gmail_support_email)) {
    settings.gmail_support_email = process.env.DEFAULT_SUPPORT_EMAIL;
  }
  if (settings.contact) {
    if (process.env.DEFAULT_SUPPORT_PHONE && isPlaceholder(settings.contact.phone)) {
      settings.contact.phone = process.env.DEFAULT_SUPPORT_PHONE;
    }
    if (process.env.DEFAULT_WHATSAPP_NUMBER && isPlaceholder(settings.contact.whatsapp_number)) {
      settings.contact.whatsapp_number = process.env.DEFAULT_WHATSAPP_NUMBER;
    }
    if (process.env.DEFAULT_SUPPORT_EMAIL && isPlaceholder(settings.contact.email)) {
      settings.contact.email = process.env.DEFAULT_SUPPORT_EMAIL;
    }
  }
  if (settings.social) {
    if (process.env.DEFAULT_WHATSAPP_NUMBER && (isPlaceholder(settings.social.whatsapp_url) || settings.social.whatsapp_url.includes("0000000000"))) {
      settings.social.whatsapp_url = `https://wa.me/${process.env.DEFAULT_WHATSAPP_NUMBER}`;
    }
    if (process.env.DEFAULT_SUPPORT_EMAIL && (isPlaceholder(settings.social.gmail_url) || settings.social.gmail_url.includes("example.com"))) {
      settings.social.gmail_url = `mailto:${process.env.DEFAULT_SUPPORT_EMAIL}`;
    }
  }
  normalizeIdentity(settings);
}

const PUBLIC_CATALOG_TAG = "arkado-public-catalog";
// Compact rows without descriptions fit larger cache pages. Keep below the
// 1,000-row API cap and keep the three-request concurrency limit unchanged.
// 4,702 kits need six pages in three rounds, including the initial count.
const PUBLIC_CATALOG_PAGE_SIZE = 800;
const PUBLIC_READ_TIMEOUT_MS = 3_000;
// Admin writes invalidate the tag immediately. This is the maximum age
// before external catalogue changes trigger background revalidation.
const PUBLIC_CATALOG_REVALIDATE_SECONDS = 604800;
const PUBLIC_SETTINGS_TAG = "arkado-public-settings";
const PUBLIC_CATALOG_RETRY_DELAY_MS = 60_000;
const LIST_COLUMNS =
  "id,title,sale_price,price,is_active,cover_image,language,exam_name,group_name,type,pages";

const PUBLIC_PRODUCT_COLUMNS = LIST_COLUMNS + ",description";

function mapMarketplaceKit(p: Record<string, any>) {
  return mapWithMetadata(p, {});
}

// Narrow cached lookup for public groups absent from the directory snapshot.
export const readRouteGroupKits = unstable_cache(async (examId: string) => {
  const groups: Record<string, string[]> = routeKits;
  if (!Object.hasOwn(groups, examId)) return [];
  const { data, error } = await supabaseAdmin.from("marketplace_products")
    .select(PUBLIC_PRODUCT_COLUMNS).in("id", groups[examId]).eq("is_active", true)
    .abortSignal(AbortSignal.timeout(8000)).retry(false);
  if (error) throw error;
  return (data ?? []).map(row => sanitizePublicCourse({ ...mapMarketplaceKit(row), exam_id: examId }) as StudyKit);
}, ["arkado-route-group-kits-v1"], { revalidate: 604800, tags: [PUBLIC_CATALOG_TAG] });

function mapWithMetadata(p: Record<string, any>, initial: object) {
  let meta: Record<string, any> = {...initial};
  if (p.description) {
    try {
      if (p.description.startsWith("{") || p.description.startsWith("[")) {
        meta = JSON.parse(p.description);
      }
    } catch {}
  }
  return {
    ...meta,
    id: p.id || meta.id,
    title: p.title || meta.title || "",
    price: p.sale_price !== null && p.sale_price !== undefined ? p.sale_price : (meta.price ?? 99),
    original_price: p.price !== null && p.price !== undefined ? p.price : (meta.original_price ?? 999),
    is_active: p.is_active !== null && p.is_active !== undefined ? p.is_active : (meta.is_active ?? true),
    cover_image: coverToR2(p.cover_image || meta.cover_image || ""),
    drive_url: p.drive_url || meta.drive_url || "",
    language: p.language || meta.language || "हिन्दी (Hindi)",
    exam_board: p.exam_name || meta.exam_board || "",
    category: p.group_name || meta.category || "",
    badge: p.type || meta.badge || "",
    pages_count: p.pages ? `${p.pages}+ Pages` : (meta.pages_count || ""),
  };
}

/** Checkout uses canonical cart IDs and only current primary rows. No public snapshot. */
export async function readCheckoutKits(ids: string[]) {
  const unique = [...new Set(ids)];
  const kits: Array<{ id: string; title: string; basePrice: number; deliveryUrl: string }> = [];
  const signal = AbortSignal.timeout(6000);
  for (let start = 0; start < unique.length; start += 20) {
    const batch = unique.slice(start, start + 20);
    const { data, error } = await supabaseAdmin.from("marketplace_products")
      // Older stores keep delivery metadata only in description.
      .select("*")
      .in("id", batch)
      .eq("is_active", true)
      .abortSignal(signal)
      .retry(false);
    if (error || !data) throw new Error("Checkout catalog unavailable");
    for (const row of data) {
      const basePrice = Number(row.sale_price);
      if (!row.is_active || !Number.isFinite(basePrice) || basePrice <= 0) continue;
      const kit = mapMarketplaceKit(row);
      kits.push({ id: String(kit.id), title: kit.title, basePrice, deliveryUrl: kit.drive_url });
    }
  }
  return kits;
}

// A cold product render must not wait through SDK retries or a catalog download.
const PRODUCT_READ_MS = 1500;
const snapshotIndexes = new WeakMap<object, Map<string, Record<string, unknown>>>();

async function snapshotProduct(id: string) {
  const rows = await savedKits().catch(() => []);
  let index = snapshotIndexes.get(rows);
  if (!index) {
    index = new Map();
    for (const row of rows) {
      if (!row.is_active) continue;
      const item = sanitizePublicCourse({ ...row, cover_image: coverToR2(row.cover_image) });
      for (const key of [row.id, row.slug]) {
        if (key) index.set(String(key).toLowerCase(), item);
      }
    }
    snapshotIndexes.set(rows, index);
  }
  return index.get(id.trim().toLowerCase());
}

export async function readPublicProduct(id: string) {
  try {
    const { data, error } = await supabaseAdmin.from("marketplace_products")
      .select(PUBLIC_PRODUCT_COLUMNS)
      .eq("id", id)
      .abortSignal(AbortSignal.timeout(PRODUCT_READ_MS))
      .maybeSingle()
      .retry(false);
    if (!error) {
      // A successful miss can be a slug alias. Never revive a hidden product.
      if (!data) return null;
      const course = mapMarketplaceKit(data);
      return course.is_active ? sanitizePublicCourse(course) : undefined;
    }
  } catch {
    // Transport failure. Use the public snapshot.
  }
  const saved = await snapshotProduct(id);
  if (!saved) throw new Error("Kit lookup temporarily unavailable");
  await capPageLifetime(900);
  return saved;
}

// Only the single-kit read needs full detail. Unknown IDs and renamed kits
// need metadata too, so fetch those deltas in bounded groups, never one per card.
const readDelta = unstable_cache(async (ids: string[]) => {
  const {data,error} = await supabaseAdmin.from("marketplace_products")
    .select("id,description").in("id",ids).abortSignal(AbortSignal.timeout(PUBLIC_READ_TIMEOUT_MS)).retry(false);
  if (error || !data || data.length !== ids.length) throw new Error("Catalog delta incomplete");
  return data.map(row => sanitizePublicCourse(mapMarketplaceKit(row)));
}, ["arkado-catalog-delta-v1"], {revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS, tags:[PUBLIC_CATALOG_TAG]});

async function hydrateList(rows: Record<string, any>[]) {
  const saved = new Map((await savedKits()).map(k=>[String(k.id),k]));
  const missing: string[] = [];
  for (const row of rows) {
    const previous = saved.get(String(row.id));
    if (row.is_active !== false && !row.description && row.title &&
        (!previous || previous.title !== row.title)) missing.push(String(row.id));
  }
  const delta = new Map<string,Record<string,unknown>>();
  for (let i=0;i<missing.length;i+=40) {
    for (const kit of await readDelta(missing.slice(i,i+40))) delta.set(String(kit.id),kit);
  }
  return rows.map(row=>{
    const base = delta.get(String(row.id)) ?? saved.get(String(row.id));
    return sanitizePublicCourse(mapWithMetadata(row, base ?? {}));
  });
}

// Cache bounded pages individually. The complete legacy response can exceed
// Next.js's per-entry cache limit. Cache only successful public reads.
const readPublicCatalogPage = unstable_cache(
  async (offset: number) => {
    const started = performance.now();
    const { data, error, status, count } = await supabaseAdmin
      .from("marketplace_products")
      .select(LIST_COLUMNS, offset === 0 ? {count:"exact"} : {})
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .abortSignal(AbortSignal.timeout(8_000))
      .retry(false)
      .range(offset, offset + PUBLIC_CATALOG_PAGE_SIZE - 1);
    const metrics = {
      event: "catalog_database_page",
      milliseconds: Math.round(performance.now() - started),
      rows: data?.length ?? 0,
      approximateJsonBytes: Buffer.byteLength(JSON.stringify(data ?? [])),
    };
    if (error) {
      console.warn(JSON.stringify({ ...metrics, status, offset, reason: status ? "http" : /timeout|abort/i.test(error.message) ? "timeout_or_abort" : "transport" }));
      commerceEvent("catalog_read_failed", "public_catalog", status);
      throw error;
    }
    if (!data || (offset === 0 && count == null)) throw new Error("Catalog metadata unavailable");
    console.info(JSON.stringify(metrics));
    // Cache compact primary rows only. Hydrate after cache retrieval.
    return { rows: data, count };
  },
  ["arkado-public-catalog-slim-v8"],
  { revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS, tags: [PUBLIC_CATALOG_TAG] },
);

let publicCatalogRead: Promise<Record<string, any>[]> | undefined;
let publicCatalogRetryAt = 0;
// Share the read-only public array across short bursts and discard on local writes.
let warmCatalog: {rows:Record<string,any>[]; until:number}|undefined;
let lastGood: typeof warmCatalog;
let catalogGeneration=0;
function clearWarmCatalog(){
  revalidateTag("arkado-search-prefix", {expire: 0});
  warmCatalog=undefined;
  lastGood=undefined;
  publicCatalogRead=undefined;
  catalogGeneration++;
  publicCatalogRetryAt=0;
}

// Track provenance without adding fields to courses or retaining old snapshots.
const fallbackCatalogs = new WeakSet<object>();

export function isFallbackCatalog(rows: object): boolean {
  return fallbackCatalogs.has(rows);
}

export function getPublicCatalog(): Promise<Record<string, any>[]> {
  if(warmCatalog && warmCatalog.until>Date.now()) return Promise.resolve(warmCatalog.rows);
  if (!publicCatalogRead) {
    const generation=catalogGeneration;
    publicCatalogRead = (async () => {
      if (Date.now() >= publicCatalogRetryAt) {
        try {
          // Count on the first request avoids speculative reads beyond the last page.
          const first = await readPublicCatalogPage(0);
          if (first.count == null || first.rows.length !== Math.min(first.count, PUBLIC_CATALOG_PAGE_SIZE)) {
            throw new Error("Catalog first page incomplete");
          }
          const courses = [...first.rows];
          const started = performance.now();
          const total = first.count;
          let offset = PUBLIC_CATALOG_PAGE_SIZE;
          while (offset < total) {
            if (performance.now() - started > 18000) throw new Error("Catalog deadline");
            const offsets = [offset];
            while (offsets.length < 3 && offset + offsets.length * PUBLIC_CATALOG_PAGE_SIZE < total)
              offsets.push(offset + offsets.length * PUBLIC_CATALOG_PAGE_SIZE);
            const pages = await Promise.all(offsets.map(start => readPublicCatalogPage(start)));
            for (const page of pages) courses.push(...page.rows);
            offset += offsets.length * PUBLIC_CATALOG_PAGE_SIZE;
          }
          if (courses.length !== total ||
              new Set(courses.map(c => c.id)).size !== courses.length)
            throw new Error("Catalog page mismatch");
          const live = await hydrateList(courses);
          if (generation === catalogGeneration) {
            lastGood = {rows: live, until: Date.now() + PUBLIC_CATALOG_RETRY_DELAY_MS};
          }
          return live;
        } catch (error) {
          console.warn("catalog_fallback", error instanceof Error && error.message.startsWith("Catalog ") ? error.message : "page read failed");
          if(generation===catalogGeneration) publicCatalogRetryAt = Date.now() + PUBLIC_CATALOG_RETRY_DELAY_MS;
        }
      }
      // Mark only the copy as stale. A failed refresh must not mutate a previous response.
      const rows = lastGood && Date.now() < lastGood.until ? lastGood.rows.slice() : await savedKits();
      fallbackCatalogs.add(rows);
      return rows;
    })().then(rows=>{
      if (generation === catalogGeneration && rows.length) {
        const until = Date.now() + CACHE_TTL_MS;
        warmCatalog = { rows, until: isFallbackCatalog(rows) ? Math.min(until, publicCatalogRetryAt) : until };
      }
      return rows;
    }).finally(() => { if(generation===catalogGeneration)publicCatalogRead = undefined; });
  }
  return publicCatalogRead;
}

/** Admin CRUD must never edit a stale snapshot. Old slug URLs retain their fallback. */
export async function readAdminKit(id: string): Promise<StoredStudyKit | null | undefined> {
  try {
    const { data, error } = await supabaseAdmin.from("marketplace_products")
      .select("*").eq("id", id).abortSignal(AbortSignal.timeout(PRODUCT_READ_MS)).retry(false).maybeSingle();
    if (error) return undefined;
    if (data) return mapMarketplaceKit(data);
    const catalog = await getStoreData<StoredStudyKit[] | null>(
      "courses", "data/courses.json", null, { freshPrimaryCourses: true }
    );
    return catalog ? (catalog.find(kit => kit.slug === id) ?? null) : undefined;
  } catch {
    return undefined;
  }
}

/** Only ask for titles of legacy orders missing display metadata. */
export async function readKitTitles(ids: string[]): Promise<Map<string, string>> {
  const titles = new Map<string, string>();
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) return titles;
  const signal = AbortSignal.timeout(2500);
  for (let start = 0; start < uniqueIds.length && !signal.aborted; start += 50) {
    try {
      const { data, error } = await supabaseAdmin.from("marketplace_products")
        .select("id,title").in("id", uniqueIds.slice(start, start + 50))
        .abortSignal(signal).retry(false);
      if (error) break;
      for (const row of data ?? []) if (row.title) titles.set(row.id, row.title);
    } catch {
      break;
    }
  }
  return titles;
}

async function readCompleteAdminOrders(summary: boolean, legacy = false): Promise<{data: Record<string, any>[] | null; error: unknown}> {
  const orders: Record<string, unknown>[] = [];
  const pageSize = 250;
  const signal = AbortSignal.timeout(6000);
  // PostgREST aliases keep the indexed storage names compatible with PhonePe.
  // The summary checks for late transaction IDs before hiding tests.
  const columns = summary
    ? "id,merchant_order_id:razorpay_order_id,customer_name,amount,payment_status,delivery_status,created_at,test_archived_at,razorpay_payment_id"
    : "*";
  let cursor: string | undefined;
  for (;;) {
    const query = supabaseAdmin.from("marketplace_orders")
      .select(legacy ? columns.replace(",test_archived_at","") : columns)
      .order("id", { ascending: true }).limit(pageSize)
      .abortSignal(signal).retry(false);
    if (cursor) query.gt("id", cursor);
    const { data, error } = await query;
    if(summary && !legacy && error?.code==="42703" && error.message.includes("test_archived_at"))
      return readCompleteAdminOrders(true,true);
    if (error || !data) return { data: null, error };
    const page = data as unknown as Record<string, unknown>[];
    orders.push(...page);
    if (page.length < pageSize) return { data: orders, error: null };
    const lastId = page.at(-1)?.id;
    if (typeof lastId !== "string" || !lastId || lastId === cursor) return { data: null, error: null };
    cursor = lastId;
  }
}

async function readGroups() {
  const {data,error} = await supabaseAdmin.from("marketplace_groups")
    .select("id,slug,name,logo_url,priority,is_active,description").order("priority",{ascending:true});
  if (error || !data?.length) throw new Error("Group tree unavailable");
  return data;
}
const cachedGroups = unstable_cache(readGroups,["arkado-groups-v2"],{
  revalidate: 21600, tags:["arkado-search-tree"],
});

export async function getStoreData<T>(
  key: string,
  localFilePath: string,
  defaultValue: T,
  options?: { publicGroups?: boolean; freshPrimaryCourses?: boolean; adminOrderView?: "list" | "summary"; onRead?: (info: ReadInfo) => void },
): Promise<T> {
  if (key === "courses_new") key = "courses";
  const cacheKey = options?.publicGroups ? "public-groups" : key;
  const remember = (data: unknown, source: StoreSource) => {
    const timestamp = Date.now();
    if (!options?.adminOrderView) SERVER_STORE_CACHE[cacheKey] = {data, source, timestamp};
    options?.onRead?.({source,timestamp});
  };
  const cached = SERVER_STORE_CACHE[cacheKey];
  if (!options?.freshPrimaryCourses && !options?.adminOrderView && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    options?.onRead?.({source:cached.source,timestamp:cached.timestamp});
    return cached.data as T;
  }

  // 1. PRIMARY DUAL-READ: Supabase Relational Tables (Direct SQL queries, indexed, sub-millisecond)
  if (key === "courses") {
    try {
      // Supabase caps server-side max rows at 1000 per request — paginate
      // with .range() so catalogs larger than 1000 products are fully read.
      const products: any[] = [];
      let expected: number | null = null;
      {
        const PAGE = 1000;
        let from = 0;
        for (;;) {
          const { data, error, status, count } = await supabaseAdmin
            .from("marketplace_products")
            .select("*", from === 0 ? { count: "exact" } : {})
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, from + PAGE - 1);
          if (error) {
            commerceEvent("catalog_read_failed", "primary_catalog", status);
            throw error;
          }
          if (from === 0) {
            if (count == null) throw new Error("Missing live inventory count");
            expected = count;
          }
          if (!data) throw new Error("Missing catalog page");
          if (data.length === 0) break;
          products.push(...data);
          if (data.length < PAGE || products.length === expected) break;
          from += PAGE;
        }
      }

      if ((expected !== null && products.length !== expected) ||
          new Set(products.map(row => row.id)).size !== products.length) {
        throw new Error("Incomplete admin catalog");
      }
      const courses = products.map(mapMarketplaceKit);
      remember(courses, "primary");
      return courses as unknown as T;
    } catch {
      options?.onRead?.({ source: "unavailable", timestamp: Date.now() });
      // Private callers need delivery metadata. Never substitute a public
      // snapshot or cache an incomplete legacy catalog as the live inventory.
      return defaultValue;
    }
  }

  if (key === "categories") {
    try {
      const groups = await (options?.publicGroups ? cachedGroups() : readGroups());

      if (Array.isArray(groups) && groups.length > 0) {
        const categories = groups.map((g) => {
          let meta: Record<string, any> = {};
          if (g.description) {
            try {
              if (g.description.startsWith("{") || g.description.startsWith("[")) {
                meta = JSON.parse(g.description);
              }
            } catch {}
          }
          return {
            ...meta,
            id: g.slug || meta.id || g.id,
            name: g.name || meta.name || "",
            logo_url: coverToR2(g.logo_url || meta.logo_url || ""),
            priority: typeof g.priority === "number" ? g.priority : (meta.priority ?? 1),
            is_active: g.is_active !== null && g.is_active !== undefined ? g.is_active : (meta.is_active ?? true),
          };
        });

        remember(categories, "primary");
        return categories as unknown as T;
      }
    } catch (err) {
      if (options?.publicGroups) {
        // Avoid reading a second, potentially obsolete settings blob on outage.
        const { savedDirectory } = await import("./directory-snapshot");
        const fallback = await savedDirectory();
        remember(fallback, "snapshot");
        return fallback as unknown as T;
      }
      console.warn("[store-data] Primary read from marketplace_groups failed, falling back to legacy:", err);
    }
  }

  if (key === "orders") {
    try {
      const { data: dbOrders, error: oErr } = options?.adminOrderView
        ? await readCompleteAdminOrders(options.adminOrderView === "summary")
        : await supabaseAdmin.from("marketplace_orders").select("*").order("created_at", { ascending: false });

      if (!oErr && Array.isArray(dbOrders)) {
        const explicitNotes = new Set<string>();
        let orders = dbOrders.map((d: Record<string, any>) => {
          const merchantOrderId = d.razorpay_order_id || (options?.adminOrderView && d.merchant_order_id) || d.id;
          if (typeof d.admin_note === "string") explicitNotes.add(String(merchantOrderId));
          const gatewayTransactionId = d.razorpay_payment_id || (options?.adminOrderView && d.gateway_transaction_id);
          return {
            id: merchantOrderId,
            order_id: merchantOrderId,
            db_id: d.id,
            ...(options?.adminOrderView && archivedTest(d) ? {testArchived:true} : {}),
            ...(options?.adminOrderView === "list" && d.muse_ack_at ? { muse_ack_at: d.muse_ack_at } : {}),
            name: d.customer_name || "Customer",
            customer_name: d.customer_name || "Customer",
            email: d.customer_email || "",
            customer_email: d.customer_email || "",
            phone: d.customer_phone || "",
            customer_phone: d.customer_phone || "",
            delivery_mode: d.delivery_mode || "both",
            delivery_status: d.delivery_status || "pending",
            status: d.delivery_status || "pending",
            payment_status: d.payment_status || "pending",
            amount: Number(d.amount) || 0,
            course_id: d.product_id || d.course_id || "",
            course_title: d.course_title || (options?.adminOrderView ? "" : "Course Bundle"),
            exam_name: d.course_title || (options?.adminOrderView ? "" : "Course Bundle"),
            ...(options?.adminOrderView === "list" && typeof d.utm_source === "string" ? { utm_source: d.utm_source } : {}),
            transaction_id: gatewayTransactionId || d.transaction_id || "",
            drive_url: d.drive_url || "",
            items: (d as Record<string, unknown>).items,
            admin_note: (d as Record<string, unknown>).admin_note
              ? String((d as Record<string, unknown>).admin_note)
              : "",
            created_at: d.created_at || new Date().toISOString(),
            updated_at: d.updated_at || d.created_at || new Date().toISOString(),
          };
        });

        // Merge FULL orders from admin_settings backup (not just admin_notes).
        // Covers deployments where the marketplace_orders insert failed but the
        // backup write in setStoreData() succeeded — without this, such orders
        // vanish completely (the success page still shows to the customer).
        try {
          const { data: settingsRow } = await supabaseAdmin
            .from("admin_settings")
            .select("openai_key")
            .limit(1)
            .maybeSingle();
          const raw = (settingsRow as { openai_key?: unknown } | null)?.openai_key;
          const backup = typeof raw === "string" ? JSON.parse(raw) : raw;
          const backupOrders = Array.isArray(backup) && backup.every(row =>
            row && typeof row === "object" && ("payment_status" in row || "customer_email" in row || "email" in row)
          ) ? backup : (backup as { orders?: unknown })?.orders;
          if (Array.isArray(backupOrders) && backupOrders.length > 0) {
            const seenIds = new Set(orders.flatMap(order => [order.order_id, order.db_id].filter(Boolean)));
            for (const bo of backupOrders) {
              const rec = bo as Record<string, unknown>;
              const key = String(rec.razorpay_order_id || rec.order_id || rec.id || "");
              if (key && ![key, rec.db_id, rec.id].some(id => id && seenIds.has(String(id)))) {
                orders.push({
                  id: key,
                  order_id: key,
                  db_id: (rec.db_id as string) || key,
                  name: rec.name || rec.customer_name || "Customer",
                  customer_name: rec.customer_name || rec.name || "Customer",
                  email: rec.email || rec.customer_email || "",
                  customer_email: rec.customer_email || rec.email || "",
                  phone: rec.phone || rec.customer_phone || "",
                  customer_phone: rec.customer_phone || rec.phone || "",
                  delivery_mode: rec.delivery_mode || "both",
                  delivery_status: rec.delivery_status || "pending",
                  status: rec.status || rec.delivery_status || "pending",
                  payment_status: rec.payment_status || "pending",
                  amount: Number(rec.amount) || 0,
                  course_id: String(rec.product_id || rec.course_id || ""),
                  course_title: (rec.course_title as string) || (options?.adminOrderView ? "" : "Course Bundle"),
                  exam_name: String(rec.exam_name || rec.course_title || (options?.adminOrderView ? "" : "Course Bundle")),
                  transaction_id: String(rec.razorpay_payment_id || rec.transaction_id || rec.utr || ""),
                  drive_url: (rec.drive_url as string) || "",
                  items: rec.items,
                  admin_note: (rec.admin_note as string) || "",
                  created_at: (rec.created_at as string) || new Date().toISOString(),
                  updated_at: (rec.updated_at as string) || (rec.created_at as string) || new Date().toISOString(),
                });
                seenIds.add(key);
              }
            }
            orders.sort(
              (a: { created_at: string }, b: { created_at: string }) =>
                new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
            );
          }
          // Reuse the same snapshot for notes and validated delivery items.
          if (Array.isArray(backupOrders)) {
            const notesById = new Map<string, string>();
            const itemsById = new Map<string, unknown>();
            for (const o of backupOrders) {
              const rec = o as Record<string, unknown>;
              const key = String(rec.razorpay_order_id || rec.order_id || rec.id || "");
              if (key && rec.admin_note) notesById.set(key, String(rec.admin_note));
              if (key && Array.isArray(rec.items) && rec.items.length > 0) itemsById.set(key, rec.items);
            }
            for (const o of orders) {
              if (!o.admin_note && !explicitNotes.has(String(o.order_id))) {
                const n = notesById.get(String(o.order_id));
                if (n) o.admin_note = n;
              }
              // Overlay validated line items (per-kit Drive URLs for delivery)
              // when the primary row doesn't have them (e.g. items column
              // migration not run yet, or older orders).
              if (!Array.isArray((o as Record<string, unknown>).items) || ((o as Record<string, unknown>).items as unknown[]).length === 0) {
                const it = itemsById.get(String(o.order_id));
                if (it) (o as Record<string, unknown>).items = it;
              }
            }
          }
        } catch { /* backup merge is best-effort */ }

        if (options?.adminOrderView === "summary") orders = orders.filter(o=>!o.testArchived);
        remember(orders, "primary");
        return orders as unknown as T;
      }
    } catch (err) {
      console.warn("[store-data] Primary read from marketplace_orders failed, falling back:", err);
    }
  }

  // Read only the requested field. The optional read-only view removes the
  // order backup before collections cross the network.
  const column = Object.hasOwn(SUPABASE_COLUMN_MAP, key) ? SUPABASE_COLUMN_MAP[key] : undefined;
  if (column) {
    try {
      const useView = process.env.ARKADO_SETTINGS_VIEW === "true" && key !== "orders";
      const field = useView ? VIEW_COLUMNS[key] : column;
      const table = useView ? "arkado_storefront_config" : "admin_settings";
      const { data, error } = await supabaseAdmin.from(table).select(field).limit(1).maybeSingle();
      if (error) throw error;
      const raw = (data as Record<string, unknown> | null)?.[field];
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (parsed != null) {
        let value = parsed;
        if (key === "featured_exams") value = featuredCollections(parsed);
        if (key === "orders") value = Array.isArray(parsed) ? parsed : parsed.orders || [];
        if (key === "settings") {
          if (!isSettingsObject(parsed)) throw new Error("Invalid settings");
          hydrateSettingsWithEnv(parsed);
        }
        if (Array.isArray(defaultValue) && !Array.isArray(value)) return defaultValue;
        remember(value, "backup");
        return value as T;
      }
    } catch {
      console.warn("[store-data] Settings read unavailable:", key);
    }
  }

  // 3. TERTIARY FALLBACK: Local candidate JSON files
  const candidates = getCandidatePaths(localFilePath);
  for (const p of candidates) {
    try {
      if (existsSync(p)) {
        const raw = await readFile(p, "utf-8");
        const payload = JSON.parse(raw);
        const parsed = key === "featured_exams" ? featuredCollections(payload) : payload;
        if (Array.isArray(defaultValue) && !Array.isArray(parsed)) return defaultValue;
        // Tertiary fallback reads the local snapshot raw — rewrite its
        // Supabase-hosted cover/logo URLs to R2 here as well.
        if (Array.isArray(parsed)) {
          for (const row of parsed as Record<string, unknown>[]) {
            if (row && typeof row === "object") {
              if (key === "categories" && row.logo_url) row.logo_url = coverToR2(row.logo_url);
            }
          }
        }
        if (key === "settings" && parsed && typeof parsed === "object") {
          hydrateSettingsWithEnv(parsed);
        }
        remember(parsed, "snapshot");
        return parsed as T;
      }
    } catch {}
  }

  return defaultValue;
}

// Shared across storefront requests. Leave the admin and commerce settings
// reads on their existing path and invalidate both paths after a save.
const readCachedStorefrontSettings = unstable_cache(
  async () => {
    const useView = process.env.ARKADO_SETTINGS_VIEW === "true";
    const field = useView ? "storefront_settings" : SETTINGS_COLUMNS.storefrontSettings;
    const { data, error } = await supabaseAdmin.from(useView ? "arkado_storefront_config" : "admin_settings")
      .select(field)
      .limit(1)
      .abortSignal(AbortSignal.timeout(PRODUCT_READ_MS))
      .maybeSingle()
      .retry(false);
    if (error) throw error;
    const raw = (data as Record<string, unknown> | null)?.[field];
    if (typeof raw !== "string" || !raw) return null;
    const settings: unknown = JSON.parse(raw);
    if (!isSettingsObject(settings)) throw new Error("Invalid storefront settings");
    return settings;
  },
  ["arkado-public-settings-v1"],
  { revalidate: 604800, tags: [PUBLIC_SETTINGS_TAG] },
);

let settingsRetryAt = 0;
let settingsGeneration = 0;
let storefrontSettingsRead: ReturnType<typeof readCachedStorefrontSettings> | undefined;

export async function readStorefrontSettings<T>(defaults: T): Promise<T> {
  if (Date.now() < settingsRetryAt) return defaults;
  const generation = settingsGeneration;
  storefrontSettingsRead ??= readCachedStorefrontSettings().catch(() => {
    if (generation === settingsGeneration) settingsRetryAt = Date.now() + PUBLIC_CATALOG_RETRY_DELAY_MS;
    return null;
  }).finally(() => {
    if (generation === settingsGeneration) storefrontSettingsRead = undefined;
  });
  const cached = await storefrontSettingsRead;
  if (!cached) return defaults;
  // Normalize even cache hits from deployments with older contact defaults.
  const settings = { ...cached };
  for (const key of ["contact", "about", "social"]) {
    if (isSettingsObject(cached[key])) settings[key] = { ...cached[key] };
  }
  hydrateSettingsWithEnv(settings);
  return settings as T;
}

function invalidateStorefrontSettings() {
  revalidateTag("arkado-search-prefix", {expire: 0});
  settingsGeneration++;
  storefrontSettingsRead = undefined;
  settingsRetryAt = 0;
  revalidateTag(PUBLIC_SETTINGS_TAG, { expire: 0 });
  for (const path of ["/api/settings", "/api/search-suggest", "/free-mock-tests", "/"]) revalidatePath(path);
}

/** Compare the saved version so two editors can safely patch different settings. */
export async function patchStoreSettings(patch: Record<string, unknown>) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error: readError } = await supabaseAdmin.from("admin_settings")
      .select("id, gemini_key, updated_at").limit(1).maybeSingle();
    if (readError) throw readError;
    if (!row) throw new Error("Settings storage has not been initialized.");

    const raw = row.gemini_key;
    const current: unknown = typeof raw === "string" && raw.trim().startsWith("{")
      ? JSON.parse(raw)
      : JSON.parse(await readFile(join(process.cwd(), "data/settings.json"), "utf8"));
    if (!isSettingsObject(current)) throw new Error("Stored settings are invalid.");

    const previousTime = row.updated_at ? Date.parse(row.updated_at) : 0;
    const updatedAt = new Date(Math.max(Date.now(), (previousTime || 0) + 1)).toISOString();
    const updated = { ...applySettingsPatch(current, patch), updated_at: updatedAt };
    const update = supabaseAdmin.from("admin_settings")
      .update({ gemini_key: JSON.stringify(updated), updated_at: updatedAt }).eq("id", row.id);
    const { data: saved, error: writeError } = await (row.updated_at
      ? update.eq("updated_at", row.updated_at)
      : update.is("updated_at", null)).select("id").maybeSingle();
    if (writeError) throw writeError;
    if (saved) {
      delete SERVER_STORE_CACHE.settings;
      invalidateStorefrontSettings();
      return updated;
    }
  }
  return null;
}

type StoredStudyKit = { id: string; [key: string]: unknown };

function toMarketplaceKitRow(course: StoredStudyKit) {
  const basePrice = typeof course.price === "number" ? course.price : 99;
  const listPrice = typeof course.original_price === "number"
    ? course.original_price
    : typeof course.price === "number" ? course.price : 999;
  return {
    id: String(course.id),
    title: course.title || "",
    exam_name: course.exam_board || course.exam_id || "",
    group_name: course.category || "",
    type: course.badge || "notes",
    price: listPrice,
    sale_price: basePrice,
    pages: typeof course.pages_count === "string" ? parseInt(course.pages_count.replace(/\D/g, "")) || 0 : (course.pages_count || 0),
    language: course.language || "हिन्दी (Hindi)",
    drive_url: course.drive_url || "",
    cover_image: course.cover_image || "",
    description: JSON.stringify(course),
    is_active: course.is_active !== false,
    created_at: course.created_at || course.updated_at || new Date().toISOString(),
  };
}

export function refreshRecoveredCatalogue() {
  clearWarmCatalog();
  revalidatePath("/api/courses");
  revalidatePath("/api/search-suggest");
  revalidatePath("/");
}

function invalidateCatalogue() {
  revalidateTag(PUBLIC_CATALOG_TAG, { expire: 0 });
  delete SERVER_STORE_CACHE.courses;
  clearWarmCatalog();
  delete SERVER_STORE_CACHE.featured_exams;
  for (const path of ["/api/courses", "/api/search-suggest", "/exams", "/sitemap.xml", "/"]) {
    revalidatePath(path);
  }
}

async function invalidateCoursePages(courses: StoredStudyKit[]) {
  const paths = new Set<string>();
  const examIds = new Set<string>();
  for (const course of courses) {
    for (const value of [course.id, course.slug]) {
      if (typeof value === "string" && value.trim()) paths.add(`/course/${encodeURIComponent(value)}`);
    }
    if (course.exam_id != null && String(course.exam_id).trim()) examIds.add(String(course.exam_id));
  }
  if (examIds.size) {
    // The public exam routes derive canonical slugs from the category tree.
    const categories = await getStoreData<{ boards?: { exams?: Exam[] }[] }[]>("categories", "data/categories.json", []);
    for (const category of categories) {
      for (const board of category.boards ?? []) {
        for (const exam of board.exams ?? []) {
          if (examIds.has(String(exam.id))) paths.add(`/exams/${encodeURIComponent(examSlug(exam))}`);
        }
      }
    }
  }
  for (const path of paths) revalidatePath(path);
}

export async function createCatalogueCourse(course: StoredStudyKit) {
  const { error } = await supabaseAdmin.from("marketplace_products").insert(toMarketplaceKitRow(course));
  if (error?.code === "23505") return false;
  if (error) throw error;
  await syncSnapshot([mapMarketplaceKit(toMarketplaceKitRow(course))]);
  invalidateCatalogue();
  await invalidateCoursePages([course]);
  return true;
}

export async function saveCatalogueCourse(course: StoredStudyKit, previous?: StoredStudyKit) {
  const { error } = await supabaseAdmin.from("marketplace_products")
    .upsert(toMarketplaceKitRow(course), { onConflict: "id" });
  if (error) throw error;
  await syncSnapshot([mapMarketplaceKit(toMarketplaceKitRow(course))]);
  invalidateCatalogue();
  await invalidateCoursePages(previous ? [previous, course] : [course]);
}

export async function deleteCatalogueCourse(course: StoredStudyKit) {
  const { error } = await supabaseAdmin.from("marketplace_products").delete().eq("id", course.id);
  if (error) throw error;
  await syncSnapshot([{id:String(course.id),is_active:false}]);
  invalidateCatalogue();
  await invalidateCoursePages([course]);
}

async function saveFeaturedCollections(value: unknown) {
  const patch = Array.isArray(value) ? { featured_exams: value } : value;
  if (!isSettingsObject(patch)) throw new Error("Invalid collections");
  const changes: Record<string, unknown[]> = {};
  for (const name of ["featured_exams", "new_arrivals"]) {
    if (!(name in patch)) continue;
    const entries = patch[name];
    if (!Array.isArray(entries)) throw new Error("Invalid collection entries");
    changes[name] = entries;
  }
  if (!Object.keys(changes).length) throw new Error("No collections supplied");
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await supabaseAdmin.from("admin_settings")
      .select("id, openai_key, updated_at").limit(1).maybeSingle();
    if (error || !row) throw new Error("Collection storage unavailable");
    const shared = row.openai_key == null ? {} : JSON.parse(row.openai_key);
    if (!isSettingsObject(shared)) throw new Error("Unexpected shared backup format");
    const updated = new Date(Math.max(Date.now(), (Date.parse(row.updated_at) || 0) + 1));
    const write = supabaseAdmin.from("admin_settings").update({
      [SETTINGS_COLUMNS.collectionsAndOrders]: JSON.stringify({ ...shared, ...changes }),
      updated_at: updated.toISOString(),
    }).eq("id", row.id);
    const result = await (row.updated_at ? write.eq("updated_at", row.updated_at)
      : write.is("updated_at", null)).select("id").maybeSingle();
    if (result.error) throw new Error("Saving collections failed");
    if (result.data) return;
  }
  throw new Error("Collections changed. Reload and retry.");
}

export async function setStoreData<T>(key: string, localFilePath: string, data: T): Promise<void> {
  // Clear all server cache entries on write so no stale cross-references remain
  delete SERVER_STORE_CACHE[key];
  if (key === "courses_new") throw new Error("Use the live catalog editor.");
  if (key === "courses") delete SERVER_STORE_CACHE["featured_exams"];
  const jsonContent = key === "courses" || key === "featured_exams" ? "" : JSON.stringify(data, null, 2);

  // 1. PRIMARY DUAL-WRITE: Write to relational tables (marketplace_products / marketplace_groups)
  if (key === "courses") {
    if (!Array.isArray(data)) throw new Error("Invalid catalog.");
    const courses = data as StoredStudyKit[];
    if (courses.length === 0 || courses.some((course) => !String(course?.id ?? "").trim())) {
      throw new Error("A catalogue update must contain courses with stable IDs.");
    }

    // A bulk request must cover every existing ID. Only the per-kit endpoint
    // deletes products, so a concurrent insert cannot be pruned by this save.
    const ids = new Set(courses.map(kit => String(kit.id).trim()));
    if (ids.size !== courses.length) throw new Error("Duplicate kit IDs.");
    const pageSize = 1000;
    const checkedIds = new Set<string>();
    let checked = 0;
    let total = 0;
    do {
      const { data: page, error, count } = await supabaseAdmin.from("marketplace_products")
        .select("id", checked === 0 ? { count: "exact" } : {})
        .order("id").range(checked, checked + pageSize - 1);
      if (error) throw error;
      if (checked === 0) {
        if (count == null) throw new Error("Cannot verify live catalog count.");
        total = count;
      }
      if (!page || total > ids.size || page.some(row => !ids.has(String(row.id))) ||
          (!page.length && checked < total)) {
        throw new Error("Incomplete catalog. Reload live kits before saving.");
      }
      for (const row of page) checkedIds.add(String(row.id));
      checked += page.length;
    } while (checked < total);
    if (checkedIds.size !== total || checked !== total) throw new Error("Live catalog changed. Retry.");

    const { error } = await supabaseAdmin.from("marketplace_products")
      .upsert(courses.map(toMarketplaceKitRow), { onConflict: "id" });
    if (error) throw error;
    if (process.env.ARKADO_CATALOG_R2 === "1") await syncSnapshot(courses.map(c => mapMarketplaceKit(toMarketplaceKitRow(c))));
  } else if (key === "categories" && Array.isArray(data)) {
    try {
      const rows = (data as any[]).map((cat, idx) => ({
        name: cat.name || cat.name_hi || "",
        slug: cat.id || `category-${idx}`,
        description: JSON.stringify(cat),
        logo_url: cat.logo_url || "",
        priority: typeof cat.priority === "number" ? cat.priority : (idx + 1),
        is_active: cat.is_active !== false,
      }));

      const { error: gErr } = await supabaseAdmin
        .from("marketplace_groups")
        .upsert(rows, { onConflict: "slug" });

      if (gErr) {
        console.warn("[store-data] marketplace_groups upsert error:", gErr.message);
      }
    } catch (err) {
      console.error("[store-data] marketplace_groups write error:", err);
    }
  }

  // Limit reads to the settings fields owned by this operation.
  if (key === "featured_exams") {
    await saveFeaturedCollections(data);
    delete SERVER_STORE_CACHE.featured_exams;
  } else if (key === "categories" || key === "settings" || key === "orders") {
    try {
      const table = supabaseAdmin.from("admin_settings");
      const { data: existing }: { data: { id: string; openai_key?: string } | null } = key === "orders"
        ? await table.select("id, openai_key").limit(1).maybeSingle()
        : await table.select("id").limit(1).maybeSingle();

      if (existing?.id) {
        const updatePayload: Record<string, any> = { updated_at: new Date().toISOString() };
        if (key === "categories") {
          updatePayload[SETTINGS_COLUMNS.categoryTree] = jsonContent;
        } else if (key === "orders") {
          let merged: Record<string, any> = {};
          try {
            merged = existing.openai_key ? JSON.parse(existing.openai_key) : {};
          } catch {}
          merged.orders = data;
          updatePayload.openai_key = JSON.stringify(merged);

        } else if (key === "settings") {
          updatePayload[SETTINGS_COLUMNS.storefrontSettings] = jsonContent;
        }

        await supabaseAdmin
          .from("admin_settings")
          .update(updatePayload)
          .eq("id", existing.id);
      }
    } catch (err) {
      console.error(`[store-data] Supabase save error for key=${key}:`, err);
    }
  }

  // 3. On-demand Edge CDN & Next.js cache purge (Bust-on-write pattern)
  try {
    if (key === "courses" || key === "featured_exams") {
      if (key === "featured_exams") revalidateTag("arkado-collections", {expire:0});
      if (key === "courses") {
        // Bulk replacement has no per-kit diff, including renamed and removed URLs.
        revalidatePath("/course/[id]", "page");
        revalidatePath("/exams/[slug]", "page");
        revalidatePath("/sitemap.xml");
        clearWarmCatalog();
        revalidateTag(PUBLIC_CATALOG_TAG, { expire: 0 });
      }
      revalidatePath("/api/courses");
      revalidatePath("/api/search-suggest");
      revalidatePath("/exams");
      revalidatePath("/");
    } else if (key === "categories") {
      delete SERVER_STORE_CACHE["public-groups"];
      revalidatePath("/api/search-suggest");
      revalidateTag("arkado-search-prefix", {expire: 0});
      revalidateTag("arkado-search-tree", {expire: 0});
      revalidatePath("/api/categories");
      revalidatePath("/category/[id]", "page");
      revalidatePath("/exams");
      revalidatePath("/exams/[slug]", "page");
      revalidatePath("/sitemap.xml");
      revalidatePath("/api/exams");
      revalidatePath("/");
    } else if (key === "blog_posts") {
      revalidatePath("/sitemap.xml");
    } else if (key === "settings") {
      invalidateStorefrontSettings();
    } else if (key === "orders") {
      revalidatePath("/api/admin/orders");
      revalidatePath("/api/admin/stats");
    }
  } catch {}

  if (key === "courses" || key === "featured_exams") return;
  // 4. Write to local candidate paths (for local development and git sync)
  const candidates = getCandidatePaths(localFilePath);
  for (const p of candidates) {
    try {
      const dir = dirname(p);
      await mkdir(dir, { recursive: true });
      await writeFile(p, jsonContent, "utf-8");
    } catch {}
  }
}
