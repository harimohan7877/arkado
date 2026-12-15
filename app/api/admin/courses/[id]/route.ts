import { paperCbtKey } from "@/lib/free-mocks/papers";
import {publicMockPath} from "@/lib/free-mocks/library";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getStoreData, saveCatalogueCourse, deleteCatalogueCourse, saveUploadedFile, saveUploadedHtmlFile, isAllowedImageType, MAX_IMAGE_SIZE } from "@/lib/store-data";
import { isRealDriveLink } from "@/lib/deliver-order";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface Course {
  id: string;
  [key: string]: unknown;
}

const editableFields = new Set([
  "name", "exam_id", "cbt_paper_code", "title", "slug", "badge", "short_description", "description", "meta_title",
  "meta_description", "price", "original_price", "highlights", "subjects", "syllabus_preview",
  "pages_count", "format", "language", "cover_image", "show_in_slider", "slider_tagline",
  "is_featured", "featured_priority", "is_new_arrival", "new_arrival_priority", "sample_pdf_url",
  "drive_url", "verified_demo_html_mock_url", "demo_html_mock_enabled", "demo_html_mock_url",
  "rating", "rating_count", "is_active", "priority",
]);

function readCourses() {
  return getStoreData<Course[] | null>("courses", "data/courses.json", null, { freshPrimaryCourses: true });
}

function findCatalogueCourse(courses: Course[], id: string) {
  return courses.find((course) => course.id === id) ??
    courses.find((course) => course.slug === id);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const courses = await readCourses();
  if (!courses) return NextResponse.json({ error: "Live kits unavailable. Please retry." }, { status: 503 });
  const course = findCatalogueCourse(courses, id);
  if (!course) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(course);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const contentType = req.headers.get("content-type") || "";
  const courses = await readCourses();
  if (!courses) return NextResponse.json({ error: "Live kits unavailable. Please retry." }, { status: 503 });
  const course = findCatalogueCourse(courses, id);
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });

  const updates: Course = { ...course };
  updates.updated_at = new Date().toISOString();

  let coverFile: File | null = null;
  let mockHtmlFile: File | null = null;

  if (contentType.includes("application/json")) {
    const json = await req.json();
    if (!json || Array.isArray(json) || typeof json !== "object") return NextResponse.json({ error: "Invalid kit" }, { status: 400 });
    for (const key of Object.keys(json)) if (editableFields.has(key)) updates[key] = json[key];
  } else {
    const formData = await req.formData();
    for (const [key, value] of formData.entries()) {
      if (key === "cover") {
        coverFile = value as File;
      } else if (key === "mock_html_file") {
        mockHtmlFile = value as File;
      } else if (!editableFields.has(key)) {
        continue;
      } else if (["highlights", "subjects", "syllabus_preview"].includes(key)) {
        updates[key] = JSON.parse(value.toString() || "[]");
      } else if (["is_active", "show_in_slider", "is_featured", "is_new_arrival", "demo_html_mock_enabled"].includes(key)) {
        updates[key] = value === "true";
      } else if (
        ["original_price", "price", "discount_percent", "rating", "priority", "featured_priority", "new_arrival_priority"].includes(
          key
        )
      ) {
        updates[key] = Number(value);
      } else {
        updates[key] = value.toString();
      }
    }
  }

  if (updates.cbt_paper_code && !paperCbtKey(updates.exam_id, updates.cbt_paper_code)) {
    return NextResponse.json({ error: "Choose a matching exam and valid paper code." }, { status: 400 });
  }
  if (String(updates.exam_id) !== String(course.exam_id) && updates.cbt_paper_code === course.cbt_paper_code) {
    updates.cbt_paper_code = "";
  }

  // Never persist the bare Drive homepage as a link: delivery treats any
  // non-empty drive_url as a real file link, so a stored placeholder
  // would ship the Drive homepage to a paying customer as their
  // download. (The admin forms used to prefill it; the server strips it
  // here so no client can reintroduce it.)
  for (const key of ["drive_url", "sample_pdf_url"] as const) {
    if (!isRealDriveLink(updates[key] as string | undefined)) updates[key] = "";
  }

  if (updates.slug !== course.slug && updates.slug && courses.some(c => c.id !== course.id &&
    [c.id,c.slug].some(k => String(k).toLowerCase() === String(updates.slug).toLowerCase()))) {
    return NextResponse.json({error:"This slug belongs to another kit."},{status:409});
  }
  if (updates.price !== course.price || updates.original_price !== course.original_price || (updates.is_active && !course.is_active)) {
    const price = Number(updates.price);
    const mrp = Number(updates.original_price || price);
    if (!Number.isSafeInteger(price) || price < 1 || !Number.isSafeInteger(mrp) || mrp < price)
      return NextResponse.json({error:"Enter a positive price in rupees. MRP cannot be lower."},{status:400});
    updates.price = price;
    updates.original_price = mrp;
  }
  const safeId = crypto.randomUUID();

  if (coverFile && coverFile.size > 0) {
    if (coverFile.size > MAX_IMAGE_SIZE) {
      return NextResponse.json({ error: "File too large. Max 10MB allowed." }, { status: 400 });
    }
    if (!isAllowedImageType(coverFile.type, coverFile.name)) {
      return NextResponse.json({ error: "Invalid file type. Please upload an image." }, { status: 400 });
    }
    updates.cover_image = await saveUploadedFile(coverFile, "images/bundles", safeId);
    if(!updates.cover_image) return NextResponse.json({error:"Cover upload failed."},{status:502});
  }

  // Handle optional HTML mock test demo file upload (saves to permanent Supabase Cloud Storage & disk)
  if (mockHtmlFile && mockHtmlFile.size > 0) {
    const uploadedHtmlUrl = await saveUploadedHtmlFile(mockHtmlFile, safeId);
    if (!uploadedHtmlUrl) {
      return NextResponse.json({ error: "CBT upload failed. Kit was not saved. Please retry." }, { status: 502 });
    }
    updates.demo_html_mock_url = uploadedHtmlUrl;
  }

  if (mockHtmlFile?.size || !updates.demo_html_mock_enabled || !publicMockPath(updates.demo_html_mock_url)
      || updates.verified_demo_html_mock_url !== updates.demo_html_mock_url || String(updates.exam_id) !== String(course.exam_id)) {
    updates.verified_demo_html_mock_url = "";
  }

  if (updates.original_price && updates.price) {
    const orig = Number(updates.original_price);
    const prc = Number(updates.price);
    if (orig > 0) {
      updates.discount_percent = Math.round(((orig - prc) / orig) * 100);
    }
  }

  // Use the canonical ID from the lookup even if a request includes an ID field.
  updates.id = course.id;
  try {
    await saveCatalogueCourse(updates, course);
    return NextResponse.json(updates);
  } catch (error) {
    console.error("[admin courses] Could not update course:", error);
    return NextResponse.json({ error: "Course could not be saved." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const courses = await readCourses();
  if (!courses) return NextResponse.json({ error: "Live kits unavailable. Please retry." }, { status: 503 });
  const course = findCatalogueCourse(courses, id);
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  try {
    await deleteCatalogueCourse(course);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[admin courses] Could not delete course:", error);
    return NextResponse.json({ error: "Course could not be deleted." }, { status: 500 });
  }
}
