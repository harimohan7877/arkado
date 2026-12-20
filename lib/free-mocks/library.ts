export const mockOrigin = "https://pub-8b0c45cfa26a4254bfa6ef948d6e03a3.r2.dev";

type CatalogueKit = Record<string, unknown>;

const localMockPath = /^\/mock-tests\/[a-z0-9][a-z0-9/_-]*\.html$/i;
const legacyStoragePrefix = "/storage/v1/object/public/arkado-uploads";
const reviewedKitPreviews = new Map<string, string>([
  ["ssc-cgl-maths-1000-mcq-book", "/mock-tests/ssc-cgl-maths-demo-test.html"],
  ["ssc-cgl-reasoning-1000-mcq-book", "/mock-tests/ssc-cgl-reasoning-demo-test.html"],
  ["ssc-cgl-english-1000-mcq-book", "/mock-tests/ssc-cgl-english-demo-test.html"],
  ["ssc-cgl-gk-1000-mcq-book", "/mock-tests/ssc-cgl-gk-demo-test.html"],
]);

export function publicMockPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (localMockPath.test(value)) return value;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash) return null;
    if (url.origin === mockOrigin && localMockPath.test(url.pathname) && url.href === value) return value;
    if (["arkado.store", "www.arkado.store"].includes(url.hostname) && localMockPath.test(url.pathname)) {
      return url.pathname;
    }
    if (url.hostname === "juhffafyorfjtahscups.supabase.co" && url.pathname.startsWith(legacyStoragePrefix + "/mock-tests/")) {
      const path = url.pathname.slice(legacyStoragePrefix.length);
      return localMockPath.test(path) ? path : null;
    }
  } catch {
    // Malformed or unsupported URL.
  }
  return null;
}

export function reviewedKitMockPath(course: CatalogueKit): string | null {
  if (course.is_active === false || course.demo_html_mock_enabled !== true) return null;
  const configured = publicMockPath(course.demo_html_mock_url);
  // An explicit approval matches the exact public URL. Replacing that URL
  // requires fresh review before the prominent product action reappears.
  if (configured && configured === publicMockPath(course.verified_demo_html_mock_url)) return configured;

  if (typeof course.id !== "string") return null;
  if (configured !== "/mock-tests/ssc-cgl-20q-demo-cbt-simulator.html") return null;
  return reviewedKitPreviews.get(course.id) ?? null;
}

export function listKitDemos(courses: CatalogueKit[]) {
  const demos = new Map<string, { kit: string; title: string; language: string; href: string }>();
  for (const course of courses) {
    if (course.is_active === false || course.demo_html_mock_enabled !== true) continue;
    const reviewed=reviewedKitMockPath(course);
    const href = reviewed ?? publicMockPath(course.demo_html_mock_url);
    // Missing in the R2 audit. An admin can restore it after checking the file.
    if (!reviewed && href==="/mock-tests/rajasthan-cet-2026-bundle.html") continue;
    const kit = course.slug || course.id;
    if (!href || typeof kit !== "string" || !/^[a-z0-9_-]+$/i.test(kit)) continue;
    if (typeof course.title !== "string" || !course.title.trim() || demos.has(kit)) continue;
    demos.set(kit, {
      kit,
      title: course.title,
      language: typeof course.language === "string" ? course.language : "",
      href,
    });
  }
  const counts=new Map<string,number>();
  for(const {href} of demos.values())counts.set(href,(counts.get(href)||0)+1);
  return [...demos.values()].map(d=>({...d,shared:(counts.get(d.href)||0)>1})).sort((a, b) => a.title.localeCompare(b.title));
}

// The Arkado route decorates indexed R2 scorecards. Local demos retain their paths.
export function practiceLaunch(href: string) {
  return href.startsWith(mockOrigin + "/mock-tests/") && publicMockPath(href) === href
    ? href.slice(mockOrigin.length) : href;
}
