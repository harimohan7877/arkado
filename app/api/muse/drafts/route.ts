import { timingSafeEqual } from "node:crypto";
import { museAllowed } from "@/lib/muse-access";
import { museToken } from "@/lib/muse-kits";
import { savedKits } from "@/lib/catalog-snapshot";
import { supabaseAdmin } from "@/lib/supabase";

const table = "arkado_muse_drafts";
let calls = 0,
  until = 0;
function reply(status: number, result: string) {
  return Response.json({ result }, { status, headers: { "Cache-Control": "private, no-store" } });
}
function clean(value: unknown, min: number, max: number) {
  if (typeof value !== "string" || /[<>\p{Cc}\p{Cs}]/u.test(value)) return "";
  const text = value.normalize().trim().replace(/\s+/gu, " ");
  return text.length >= min && text.length <= max ? text : "";
}
export async function POST(req: Request) {
  const token = museToken();
  const expected = Buffer.from("Bearer " + token);
  const actual = Buffer.from(req.headers.get("authorization") || "");
  if (!token || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return reply(401, "Unauthorized");
  if (Date.now() >= until) {
    until = Date.now() + 60000;
    calls = 0;
  }
  if (++calls > 20) return reply(429, "Slow down");
  if (!(await museAllowed("drafts"))) return reply(403, "Scope disabled");
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415, "Expected JSON");
  const reader = req.body?.getReader();
  if (!reader) return reply(400, "Missing draft");
  let body;
  try {
    let length = 0;
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        return reply(413, "Draft too large");
      }
      chunks.push(value);
    }
    body = JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return reply(400, "Invalid JSON");
  }
  if (!body || Object.keys(body).sort().join(",") !== "action,examId,slug,summary,title")
    return reply(400, "Unexpected fields");
  const { slug, examId, action } = body;
  const title = clean(body.title, 5, 220),
    summary = clean(body.summary, 10, 500);
  if (
    !title ||
    !summary ||
    typeof slug !== "string" ||
    !/^[a-z0-9][a-z0-9_-]{2,119}$/.test(slug) ||
    /^\d+$/.test(slug) ||
    typeof examId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(examId) ||
    !["preview", "save"].includes(action)
  )
    return reply(400, "Invalid draft");
  try {
    const kits = await savedKits();
    if (!kits.some((k) => String(k.exam_id) === examId))
      return reply(422, "Exam absent from snapshot");
    if (
      kits.some(
        (k) =>
          k.slug === slug ||
          String(k.id) === slug ||
          (String(k.exam_id) === examId &&
            clean(k.title, 1, 999).toLowerCase() === title.toLowerCase())
      )
    )
      return reply(409, "Catalog conflict");
    const drafts = await supabaseAdmin
      .from(table)
      .select("slug,title,summary,exam_id")
      .or("slug.eq." + slug + ",exam_id.eq." + examId)
      .limit(101);
    if (drafts.error || !drafts.data || drafts.data.length > 100)
      return reply(503, "Review queue unavailable");
    const match = drafts.data.find(
      (d) => d.slug === slug || d.title.toLowerCase() === title.toLowerCase()
    );
    if (match)
      return match.slug === slug &&
        match.title === title &&
        match.summary === summary &&
        match.exam_id === examId
        ? reply(200, "Already saved")
        : reply(409, "Draft conflict");
    if (action === "preview") return reply(200, "Ready for review");
    const { error } = await supabaseAdmin
      .from(table)
      .insert({ slug, title, summary, exam_id: examId });
    if (error?.code === "23505") return reply(409, "Concurrent draft. Retry preview");
    if (error) throw Error();
    return reply(201, "Saved for review");
  } catch {
    return reply(503, "Draft unavailable");
  }
}
