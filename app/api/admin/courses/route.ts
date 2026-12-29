import {publishError} from "@/lib/publish-guard";
import { prepareRecovery } from "@/lib/catalog-snapshot";
import { refreshRecoveredCatalogue } from "@/lib/store-data";
import { paperCbtKey } from "@/lib/free-mocks/papers";
import {publicMockPath} from "@/lib/free-mocks/library";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/admin-auth";
import { getStoreData, createCatalogueCourse, saveUploadedFile, saveUploadedHtmlFile, isAllowedImageType, MAX_IMAGE_SIZE } from "@/lib/store-data";
import { isRealDriveLink } from "@/lib/deliver-order";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function readCourses() {
  return getStoreData<any[] | null>("courses", "data/courses.json", null, { freshPrimaryCourses: true });
}

export async function GET(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const recover = req.nextUrl.searchParams.has("view") ? undefined : await prepareRecovery();
    const courses = await readCourses();
    if (!courses) return NextResponse.json({ error: "Live kits unavailable. Please retry." }, { status: 503 });
    if (recover && await recover(courses)) refreshRecoveredCatalogue();
    const view = req.nextUrl.searchParams.get("view");
    const headers = { "Cache-Control": "private, no-store" };
    if (view === "picker") {
      return NextResponse.json(courses.filter(kit => kit.is_active).map(kit => ({
        id: kit.id, exam_id: kit.exam_id, title: kit.title,
        exam_name: kit.exam_name, price: kit.price, cover_image: kit.cover_image, is_active: true,
      })), { headers });
    }
    if (view === "exam-links") {
      return NextResponse.json(courses.map(kit => ({ id: kit.id, exam_id: kit.exam_id })), { headers });
    }
    return NextResponse.json(courses, { headers });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to load courses" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await verifyAdminSession(req))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const contentType = req.headers.get("content-type") || "";
    let data: any = {};
    let coverFile: File | null = null;
    let mockHtmlFile: File | null = null;

    if (contentType.includes("application/json")) {
      data = await req.json();
    } else {
      const formData = await req.formData();
      for (const [key, value] of formData.entries()) {
        if (key === "cover") {
          coverFile = value as File;
        } else if (key === "mock_html" || key === "mock_html_file") {
          mockHtmlFile = value as File;
        } else if (
          [
            "price",
            "original_price",
            "priority",
            "featured_priority",
            "new_arrival_priority",
            "rating",
          ].includes(key)
        ) {
          data[key] = Number(value);
        } else if (
          [
            "is_featured",
            "is_new_arrival",
            "is_active",
            "demo_html_mock_enabled",
          ].includes(key)
        ) {
          data[key] = value === "true" || value === "1";
        } else if (
          [
            "highlights",
            "subjects",
            "syllabus_preview",
            "learning_outcomes",
            "target_audience",
          ].includes(key)
        ) {
          try {
            data[key] = JSON.parse(value.toString());
          } catch {
            data[key] = value.toString();
          }
        } else {
          data[key] = value.toString();
        }
      }
    }

    if (data.is_active === true) {
      const error = publishError(data);
      if (error) return NextResponse.json({error}, {status:400});
    }
    const courses = await readCourses();
    if (!courses) return NextResponse.json({ error: "Live kits unavailable. Please retry." }, { status: 503 });
    const slug = String(data.slug || data.title || "").trim().toLowerCase().replace(/\s+/g, "-");
    const id = String(data.id || slug).trim();
    if (!String(data.title||"").trim() || !slug || !id || /[/?#]/.test(id+slug)) {
      return NextResponse.json({error:"Enter a title and a valid kit ID and slug."},{status:400});
    }
    const conflict = () => NextResponse.json({error:"Kit ID or slug already exists. Edit the existing kit or change the slug."},{status:409});
    if(courses.some(c=>[c.id,c.slug].some(k=>k && [slug,id.toLowerCase()].includes(String(k).toLowerCase())))) return conflict();
    if (data.cbt_paper_code && !paperCbtKey(data.exam_id, data.cbt_paper_code)) {
      return NextResponse.json({ error: "Choose a matching exam and valid paper code." }, { status: 400 });
    }
    const price = Number(data.price);
    const originalPrice = Number(data.original_price || price);
    if(!Number.isSafeInteger(price) || price<1 || !Number.isSafeInteger(originalPrice) || originalPrice<price){
      return NextResponse.json({error:"Enter a positive price in rupees. MRP cannot be lower."},{status:400});
    }
    const assetId = crypto.randomUUID();
    let coverImage = data.cover_image || "";
    if (coverFile && coverFile.size > 0) {
      if (coverFile.size > MAX_IMAGE_SIZE) {
        return NextResponse.json({ error: "File too large. Max 10MB allowed." }, { status: 400 });
      }
      if (!isAllowedImageType(coverFile.type, coverFile.name)) {
        return NextResponse.json({ error: "Invalid file type. Please upload an image." }, { status: 400 });
      }
      coverImage = await saveUploadedFile(coverFile, "images/bundles", assetId);
      if (!coverImage) return NextResponse.json({error:"Cover upload failed."},{status:502});
    }

    // Handle optional HTML mock test demo file upload (saves to permanent Supabase Cloud Storage & disk)
    if (mockHtmlFile && mockHtmlFile.size > 0) {
      const safeName = assetId;
      const uploadedHtmlUrl = await saveUploadedHtmlFile(mockHtmlFile, safeName);
      if (!uploadedHtmlUrl) {
        return NextResponse.json({ error: "CBT upload failed. Kit was not saved. Please retry." }, { status: 502 });
      }
      data.demo_html_mock_url = uploadedHtmlUrl;
    }

    const discountPercent = Math.round((1 - price / originalPrice) * 100);

    const newCourse = {
      ...data,
      id,
      exam_id: data.exam_id || "",
      title: data.title || "",
      slug,
      badge: data.badge || "Complete Kit",
      short_description: data.short_description || "",
      meta_title: data.meta_title || "",
      meta_description: data.meta_description || "",
      original_price: originalPrice,
      price,
      discount_percent: discountPercent,
      highlights: Array.isArray(data.highlights) ? data.highlights : [],
      subjects: Array.isArray(data.subjects) ? data.subjects : [],
      syllabus_preview: Array.isArray(data.syllabus_preview) ? data.syllabus_preview : [],
      pages_count: data.pages_count || "",
      format: data.format || "Printable PDF",
      language: data.language || "Hindi",
      cover_image: coverImage,
      is_featured: Boolean(data.is_featured),
      featured_priority: Number(data.featured_priority || 1),
      is_new_arrival: Boolean(data.is_new_arrival),
      new_arrival_priority: Number(data.new_arrival_priority || 1),
      sample_pdf_url: isRealDriveLink(data.sample_pdf_url) ? data.sample_pdf_url : "",
      drive_url: isRealDriveLink(data.drive_url) ? data.drive_url : "",
      verified_demo_html_mock_url: !mockHtmlFile?.size && data.demo_html_mock_enabled && publicMockPath(data.demo_html_mock_url)
        && data.verified_demo_html_mock_url === data.demo_html_mock_url ? data.demo_html_mock_url : "",
      demo_html_mock_enabled: Boolean(data.demo_html_mock_enabled),
      demo_html_mock_url: data.demo_html_mock_url || "",
      rating: Number(data.rating || 0),
      rating_count: data.rating_count || "",
      is_active: data.is_active === true,
      priority: Number(data.priority || courses.length + 1),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (!(await createCatalogueCourse(newCourse))) return conflict();
    return NextResponse.json(newCourse, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create course" }, { status: 500 });
  }
}
