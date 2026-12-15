"use client";

import {hasIssue,issueNames,type CourseIssue} from "@/lib/admin-queue";
import {publicMockPath} from "@/lib/free-mocks/library";
import { useState, useEffect, startTransition, useMemo } from "react";

interface Course {
  id: string;
  exam_id: string;
  title: string;
  slug: string;
  badge: string;
  short_description: string;
  meta_title?: string;
  meta_description?: string;
  original_price: number;
  price: number;
  discount_percent: number;
  highlights: string[];
  subjects: string[];
  syllabus_preview: { subject: string; chapters: string[] }[];
  pages_count: string;
  format: string;
  language: string;
  cover_image: string;
  show_in_slider: boolean;
  slider_tagline: string;
  sample_pdf_url: string;
  drive_url: string;
  cbt_paper_code?: string;
  demo_html_mock_enabled?: boolean;
  demo_html_mock_url?: string;
  verified_demo_html_mock_url?: string;
  rating: number;
  rating_count: string;
  is_active: boolean;
  is_featured?: boolean;
  featured_priority?: number;
  is_new_arrival?: boolean;
  new_arrival_priority?: number;
  is_auto_synced?: boolean;
  priority: number;
  created_at?: string;
  updated_at?: string;
}

interface Exam {
  id: string;
  name: string;
  short_name: string;
  logo_url?: string;
  board?: string;
  category_name?: string;
  is_active?: boolean;
}

interface CoursesTabProps {
  initialIssue?:CourseIssue;
  getAuthHeaders: () => Record<string, string>;
}

export default function CoursesTab({ getAuthHeaders,initialIssue="all" }: CoursesTabProps) {
  const [issue,setIssue]=useState<CourseIssue>(initialIssue);
  const [page,setPage]=useState(1);
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [kitsUnavailable, setKitsUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [examSearchFilter, setExamSearchFilter] = useState("");

  const [formData, setFormData] = useState<Partial<Course>>({
    exam_id: "",
    title: "",
    slug: "",
    badge: "Complete Selection Kit",
    short_description: "",
    meta_title: "",
    meta_description: "",
    original_price: 0,
    price: 0,
    highlights: [],
    subjects: [],
    syllabus_preview: [],
    pages_count: "",
    format: "Printable PDF",
    language: "Hindi",
    cover_image: "",
    show_in_slider: false,
    slider_tagline: "",
    is_featured: false,
    featured_priority: 1,
    is_new_arrival: false,
    new_arrival_priority: 1,
    sample_pdf_url: "",
    drive_url: "",
    cbt_paper_code: "",
    demo_html_mock_enabled: false,
    demo_html_mock_url: "",
    rating: 0,
    rating_count: "",
    is_active: false,
    priority: 1,
  });

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [mockHtmlFile, setMockHtmlFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"basic" | "content" | "delivery">("basic");
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "custom" | "synced">("all");

  const fetchData = async () => {
    try {
      setLoading(true);
      const [coursesRes, examsRes] = await Promise.all([
        fetch(`/api/admin/courses?t=${Date.now()}`, { headers: getAuthHeaders(), cache: "no-store" }),
        fetch(`/api/admin/exams?t=${Date.now()}`, { headers: getAuthHeaders(), cache: "no-store" }),
      ]);
      if (!coursesRes.ok) throw new Error("Live kits unavailable");
      {
        setKitsUnavailable(false);
        const cData = await coursesRes.json();
        setCourses(Array.isArray(cData) ? cData : []);
      }
      if (examsRes.ok) {
        const examsData = await examsRes.json();
        const list = Array.isArray(examsData) ? examsData : [];
        setExams(
          list.map((e: any) => ({
            id: e.id,
            name: e.name,
            short_name: e.short_name || e.name,
            logo_url: e.logo_url || "",
            board: e.board || "",
            category_name: e.category_name || "",
            is_active: e.is_active,
          }))
        );
      }
    } catch (err) {
      setKitsUnavailable(true);
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    startTransition(() => {
      fetchData();
    });
  }, []);

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const selectPresetCover = (url: string) => {
    if (formData.cover_image === url) {
      // Toggle off if already selected
      setFormData((prev) => ({ ...prev, cover_image: "" }));
      setCoverFile(null);
      setCoverPreview(null);
    } else {
      setFormData((prev) => ({ ...prev, cover_image: url }));
      setCoverFile(null);
      setCoverPreview(url);
    }
  };

  const removeCoverImage = () => {
    setFormData((prev) => ({ ...prev, cover_image: "" }));
    setCoverFile(null);
    setCoverPreview(null);
  };

  // Open modal for NEW course
  const openCreateModal = () => {
    setEditingCourse(null);
    const initialExam = exams[0];
    const defaultCover = initialExam?.logo_url || "";

    setFormData({
      exam_id: initialExam?.id || "",
      title: initialExam ? `${initialExam.name} - Complete Selection Kit` : "",
      slug: initialExam ? `exam-${initialExam.id}` : "",
      badge: "Complete Selection Kit",
      short_description: "",
      original_price: 0, price: 0, discount_percent: 0, highlights: [], subjects: [],
      syllabus_preview: [],
      pages_count: "",
      format: "Printable PDF",
      language: "हिन्दी (Hindi)",
      cover_image: defaultCover,
      show_in_slider: false,
      slider_tagline: "",
      is_featured: false,
      featured_priority: 1,
      is_new_arrival: false,
      new_arrival_priority: 1,
      sample_pdf_url: "",
      drive_url: "",
      cbt_paper_code: "",
      demo_html_mock_enabled: false,
      demo_html_mock_url: "",
      rating: 0,
      rating_count: "",
      is_active: false,
      priority: courses.length + 1,
    });
    setCoverFile(null);
    setMockHtmlFile(null);
    setCoverPreview(defaultCover || null);
    setActiveTab("basic");
    setMessage(null);
    setShowModal(true);
  };

  // Open modal for EDITING / CUSTOMIZING an existing or auto-synced course
  const openEditModal = (course: Course) => {
    setEditingCourse(course);
    setFormData({
      ...course,
      demo_html_mock_enabled: course.demo_html_mock_enabled ?? false,
      demo_html_mock_url: course.demo_html_mock_url || "",
      highlights: course.highlights ?? [],
      subjects: course.subjects ?? [],
    });
    setCoverFile(null);
    setMockHtmlFile(null);
    setCoverPreview(course.cover_image || null);
    setActiveTab("basic");
    setMessage(null);
    setShowModal(true);
  };

  // Open modal with a DUPLICATE of an existing course (create mode).
  // id is stripped so the API generates a fresh one; drive/sample links are
  // cleared because they point to the ORIGINAL kit's content — delivering the
  // wrong notes would be worse than re-pasting the right link.
  const openCloneModal = (course: Course) => {
    const rest: Partial<Course> = { ...course };
    delete rest.id;
    delete rest.verified_demo_html_mock_url;
    // unique slug — avoid colliding with an earlier clone
    let slug = `${course.slug}-copy`;
    let n = 2;
    const taken = new Set(courses.map((c) => c.slug));
    while (taken.has(slug)) slug = `${course.slug}-copy-${n++}`;
    setEditingCourse(null);
    setFormData({
      ...rest,
      title: `${course.title} (Copy)`,
      slug,
      drive_url: "",
      sample_pdf_url: "",
      demo_html_mock_url: "",
      cbt_paper_code: "",
      demo_html_mock_enabled: false,
      is_active: false,
      is_featured: false,
      is_new_arrival: false,
      is_auto_synced: false,
      highlights: course.highlights?.length ? course.highlights : [],
      subjects: course.subjects?.length ? course.subjects : [],
    });
    setCoverFile(null);
    setMockHtmlFile(null);
    setCoverPreview(course.cover_image || null);
    setActiveTab("basic");
    setMessage(null);
    setShowModal(true);
  };

  // When exam is changed in dropdown, auto-fill details if appropriate
  const handleExamSelect = (examId: string) => {
    const selected = exams.find((e) => String(e.id) === examId);
    if (!selected) return;

    setFormData((prev) => ({
      ...prev,
      exam_id: examId,
      cbt_paper_code: "",
      title: !editingCourse && (!prev.title || prev.title.endsWith(" - Complete Selection Kit")) ? `${selected.name} - Complete Selection Kit` : prev.title,
      slug: !editingCourse && prev.slug === `exam-${prev.exam_id}` ? `exam-${selected.id}` : prev.slug,
      verified_demo_html_mock_url: "",
    }));
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingCourse(null);
    setCoverFile(null);
    setMockHtmlFile(null);
    setCoverPreview(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const fd = new FormData();
      Object.entries(formData).forEach(([k, v]) => {
        if (editingCourse && typeof v === "object" && !["highlights","subjects","syllabus_preview"].includes(k)) return;
        if (["highlights", "subjects", "syllabus_preview"].includes(k)) {
          fd.append(k, JSON.stringify(v || []));
        } else if (v !== undefined && v !== null) {
          fd.append(k, String(v));
        }
      });
      if (coverFile) fd.append("cover", coverFile);
      if (mockHtmlFile) fd.append("mock_html_file", mockHtmlFile);

      // If editing an existing course or auto-synced exam
      const targetId = editingCourse ? editingCourse.id : (formData.slug || `course-${Date.now()}`);
      const url = editingCourse ? `/api/admin/courses/${encodeURIComponent(targetId)}` : "/api/admin/courses";

      const res = await fetch(url, {
        method: editingCourse ? "PUT" : "POST",
        body: fd,
      });

      if (res.ok) {
        setMessage({
          type: "success",
          text: editingCourse ? "कोर्स सफलतापूर्वक अपडेट हो गया!" : "नया कोर्स सफलतापूर्वक बन गया!",
        });
        fetchData();
        closeModal();
      } else {
        const err = await res.json();
        throw new Error(err.error || "Save failed");
      }
    } catch (err: unknown) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "सेव करने में त्रुटि हुई" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("क्या आप वाकई इस कोर्स को डिलीट करना चाहते हैं?")) return;
    try {
      const res = await fetch(`/api/admin/courses/${encodeURIComponent(id)}`, { method: "DELETE", headers: getAuthHeaders() });
      if (!res.ok) throw new Error("Delete failed");
      fetchData();
      setMessage({ type: "success", text: "कोर्स डिलीट कर दिया गया" });
    } catch {
      setMessage({ type: "error", text: "डिलीट करने में त्रुटि" });
    }
  };

  const handleToggleActive = async (course: Course) => {
    try {
      const res = await fetch(`/api/admin/courses/${course.id}`, {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !course.is_active }),
      });
      if (!res.ok) throw new Error("Visibility update failed");
      fetchData();
    } catch {
      setMessage({ type: "error", text: "कोर्स की दृश्यता अपडेट नहीं हुई। फिर कोशिश करें।" });
    }
  };

  // Dynamic highlight helpers
  const addHighlight = () => setFormData({ ...formData, highlights: [...(formData.highlights || []), ""] });
  const removeHighlight = (idx: number) =>
    setFormData({ ...formData, highlights: (formData.highlights || []).filter((_, i) => i !== idx) });
  const updateHighlight = (idx: number, val: string) =>
    setFormData({
      ...formData,
      highlights: (formData.highlights || []).map((h, i) => (i === idx ? val : h)),
    });

  // Dynamic subject helpers
  const addSubject = () => setFormData({ ...formData, subjects: [...(formData.subjects || []), ""] });
  const removeSubject = (idx: number) =>
    setFormData({ ...formData, subjects: (formData.subjects || []).filter((_, i) => i !== idx) });
  const updateSubject = (idx: number, val: string) =>
    setFormData({
      ...formData,
      subjects: (formData.subjects || []).map((s, i) => (i === idx ? val : s)),
    });

  // Dynamic syllabus helpers
  const addSyllabusSection = () =>
    setFormData({
      ...formData,
      syllabus_preview: [...(formData.syllabus_preview || []), { subject: "", chapters: [""] }],
    });
  const removeSyllabusSection = (idx: number) =>
    setFormData({
      ...formData,
      syllabus_preview: (formData.syllabus_preview || []).filter((_, i) => i !== idx),
    });
  const updateSyllabusSubject = (idx: number, val: string) =>
    setFormData({
      ...formData,
      syllabus_preview: (formData.syllabus_preview || []).map((s, i) => (i === idx ? { ...s, subject: val } : s)),
    });
  const addChapter = (sIdx: number) =>
    setFormData({
      ...formData,
      syllabus_preview: (formData.syllabus_preview || []).map((s, i) =>
        i === sIdx ? { ...s, chapters: [...s.chapters, ""] } : s
      ),
    });
  const removeChapter = (sIdx: number, cIdx: number) =>
    setFormData({
      ...formData,
      syllabus_preview: (formData.syllabus_preview || []).map((s, i) =>
        i === sIdx ? { ...s, chapters: s.chapters.filter((_, ci) => ci !== cIdx) } : s
      ),
    });
  const updateChapter = (sIdx: number, cIdx: number, val: string) =>
    setFormData({
      ...formData,
      syllabus_preview: (formData.syllabus_preview || []).map((s, i) =>
        i === sIdx ? { ...s, chapters: s.chapters.map((c, ci) => (ci === cIdx ? val : c)) } : s
      ),
    });

  const names=useMemo(()=>new Map(exams.map(e=>[String(e.id),[e.name,e.board].filter(Boolean).join(" · ")])),[exams]);
  const getExamName = (id:string) => names.get(String(id)) || names.get(String(id).replace(/^exam-/,"")) || String(id||"");

  // Filtered exams for modal dropdown
  const filteredExamsForModal = useMemo(() => {
    if (!examSearchFilter.trim()) return exams;
    const q = examSearchFilter.toLowerCase();
    return exams.filter(
      (e) =>
        (e.name || "").toLowerCase().includes(q) ||
        (e.short_name || "").toLowerCase().includes(q) ||
        (e.board && e.board.toLowerCase().includes(q)) ||
        (e.category_name && e.category_name.toLowerCase().includes(q))
    );
  }, [exams, examSearchFilter]);

  const filteredCourses = courses
    .filter((c) => {
      if(!hasIssue(c,issue)) return false;
      if (filterType === "custom" && c.is_auto_synced) return false;
      if (filterType === "synced" && !c.is_auto_synced) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (c.title || "").toLowerCase().includes(q) ||
        (c.badge && c.badge.toLowerCase().includes(q)) ||
        (getExamName(c.exam_id) || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (a.priority || 0) - (b.priority || 0));

  const pages=Math.max(1,Math.ceil(filteredCourses.length/30));
  const current=Math.min(page,pages);
  const shown=filteredCourses.slice((current-1)*30,current*30);
  const customCount = courses.filter((c) => !c.is_auto_synced).length;
  const syncedCount = courses.filter((c) => c.is_auto_synced).length;

  if (kitsUnavailable && !(loading)) return (
    <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
      लाइव किट सूची उपलब्ध नहीं है। पुरानी जानकारी से बदलाव रोक दिए गए हैं।
      <button type="button" className="ml-3 rounded-lg bg-amber-900 px-4 py-3 text-white" onClick={fetchData}>फिर कोशिश करें</button>
    </div>
  );

  if (loading)
    return (
      <div className="py-20 text-center text-stone-500 bg-white rounded-2xl border border-stone-200">
        <div className="w-8 h-8 border-3 border-amber-600/30 border-t-amber-600 rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-bold text-stone-700">कोर्सेज़ एवं सिलेक्शन किट्स लोड हो रहे हैं...</p>
      </div>
    );

  return (
    <div className="space-y-5">
      {/* Header & Main Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white border border-stone-200 p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl">📚</span>
            <h2 className="text-lg sm:text-xl font-black text-stone-900">
              कोर्सेज़ एवं सिलेक्शन किट्स (Courses Management)
            </h2>
          </div>
          <p className="text-stone-500 text-xs mt-1">
            यहाँ से आप किसी भी परीक्षा के नोट्स, कीमत, PDF लिंक व सिलेबस को लाइव जोड़ और कस्टमाइज़ कर सकते हैं।
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="self-start sm:self-auto px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-black rounded-xl transition shadow-xs flex items-center gap-2 cursor-pointer active:scale-98"
        >
          <span className="text-base">+</span>
          नया कोर्स / किट जोड़ें (Add Course)
        </button>
      </div>

      {message && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold ${
            message.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-xl">
          <button
            onClick={() => {setFilterType("all");setPage(1)}}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
              filterType === "all" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            सभी ({courses.length})
          </button>
          <button
            onClick={() => {setFilterType("synced");setPage(1)}}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
              filterType === "synced" ? "bg-white text-indigo-700 shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            ⚡ परीक्षा से स्वतः जुड़े ({syncedCount})
          </button>
          <button
            onClick={() => {setFilterType("custom");setPage(1)}}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
              filterType === "custom" ? "bg-white text-amber-800 shadow-xs" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            ⭐ कस्टम बंडल्स ({customCount})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <input
            type="text"
            value={search}
            onChange={(e) => {setSearch(e.target.value);setPage(1)}}
            placeholder="कोर्स या परीक्षा खोजें..."
            className="w-full px-4 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 focus:border-amber-600 focus:outline-none text-xs shadow-2xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select aria-label="किट की स्थिति" className="min-h-11 rounded-xl border bg-white px-3" value={issue} onChange={e=>{setIssue(e.target.value as CourseIssue);setPage(1)}}>
          {Object.entries(issueNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
        <span role="status">{filteredCourses.length} किट · पेज {current}/{pages}</span>
        <button className="min-h-11 underline disabled:opacity-40" disabled={current===1} onClick={()=>setPage(current-1)}>पिछला</button>
        <button className="min-h-11 underline disabled:opacity-40" disabled={current===pages} onClick={()=>setPage(current+1)}>अगला</button>
      </div>
      {/* Desktop table */}
      <div className="hidden lg:block bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs">
        <table className="w-full text-left">
          <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 text-[11px] font-bold uppercase tracking-wider">
            <tr>
              <th className="p-4">कोर्स व किट</th>
              <th className="p-4">संबद्ध परीक्षा (Exam)</th>
              <th className="p-4 text-center">प्रकार</th>
              <th className="p-4 text-right">कीमत</th>
              <th className="p-4 text-center">होमपेज</th>
              <th className="p-4 text-center">स्थिति</th>
              <th className="p-4 text-right">एक्शन</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-xs">
            {shown.map((course) => (
              <tr key={course.id} className="hover:bg-amber-50/20 transition-colors">
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    {course.cover_image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={course.cover_image}
                        alt=""
                        className="w-12 h-14 rounded-lg object-cover border border-stone-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-extrabold text-stone-900 text-xs truncate max-w-xs">{course.title}</p>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span className="text-[10px] text-stone-500 font-medium">{course.badge}</span>
                        {course.is_featured && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-100 text-amber-800">
                            🔥 फीचर्ड #{course.featured_priority || 1}
                          </span>
                        )}
                        {course.is_new_arrival && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800">
                            ✨ न्यू अराइवल #{course.new_arrival_priority || 1}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </td>

                <td className="p-4 text-stone-700 font-bold max-w-xs truncate">{getExamName(course.exam_id)}</td>

                <td className="p-4 text-center">
                  {course.is_auto_synced ? (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      ⚡ परीक्षा से स्वतः
                    </span>
                  ) : (
                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      ⭐ कस्टम
                    </span>
                  )}
                </td>

                <td className="p-4 text-right">
                  <p className="font-black text-stone-900">₹{course.price}</p>
                  <p className="text-[10px] text-stone-400 line-through">₹{course.original_price}</p>
                </td>

                <td className="p-4 text-center">
                  <div className="flex items-center justify-center gap-1 flex-wrap">
                    {course.show_in_slider && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        स्लाइडर
                      </span>
                    )}
                    {course.is_featured && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        फीचर्ड
                      </span>
                    )}
                    {!course.show_in_slider && !course.is_featured && !course.is_new_arrival && (
                      <span className="text-stone-400 text-[11px]">—</span>
                    )}
                  </div>
                </td>

                <td className="p-4 text-center">
                  <button
                    onClick={() => handleToggleActive(course)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                      course.is_active
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-stone-100 text-stone-500 border border-stone-200"
                    }`}
                  >
                    {course.is_active ? "● लाइव (ON)" : "○ बंद (OFF)"}
                  </button>
                </td>

                <td className="p-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      onClick={() => openEditModal(course)}
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold rounded-lg transition cursor-pointer"
                    >
                      कस्टमाइज़ ✏️
                    </button>
                    <button
                      onClick={() => openCloneModal(course)}
                      title="Is course ki copy banao"
                      className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-xs font-bold rounded-lg transition cursor-pointer"
                    >
                      क्लोन ⧉
                    </button>
                    {!course.is_auto_synced && (
                      <button
                        onClick={() => handleDelete(course.id)}
                        className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold rounded-lg transition cursor-pointer"
                      >
                        हटाएं
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredCourses.length === 0 && (
          <div className="p-12 text-center text-stone-400 text-xs bg-white">कोई कोर्स नहीं मिला।</div>
        )}
      </div>

      {/* Mobile Cards */}
      <div className="grid grid-cols-1 gap-3 lg:hidden">
        {shown.map((course) => (
          <div key={course.id} className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="flex items-start gap-3">
              {course.cover_image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={course.cover_image} alt="" className="w-14 h-16 rounded-xl object-cover border border-stone-200" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-black text-stone-900 text-sm line-clamp-2 leading-tight">{course.title}</p>
                <p className="text-xs text-stone-500 mt-0.5 truncate">{getExamName(course.exam_id)}</p>
                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                  {course.is_auto_synced ? (
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700">
                      ⚡ ऑटो-सिंक
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800">
                      ⭐ कस्टम
                    </span>
                  )}
                  <span className="text-xs font-black text-stone-900">₹{course.price}</span>
                  <span className="text-[10px] text-stone-400 line-through">₹{course.original_price}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-stone-100 gap-2">
              <button
                onClick={() => handleToggleActive(course)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  course.is_active ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-500"
                }`}
              >
                {course.is_active ? "● लाइव (ON)" : "○ बंद"}
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => openEditModal(course)}
                  className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-bold"
                >
                  कस्टमाइज़ ✏️
                </button>
                <button
                  onClick={() => openCloneModal(course)}
                  title="Is course ki copy banao"
                  className="px-3 py-1.5 bg-sky-100 text-sky-900 border border-sky-200 rounded-lg text-xs font-bold"
                >
                  क्लोन ⧉
                </button>
                {!course.is_auto_synced && (
                  <button
                    onClick={() => handleDelete(course.id)}
                    className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold"
                  >
                    हटाएं
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* FULL CUSTOMIZER MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-stone-900/60 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={closeModal} />
          <div className="relative bg-white border border-stone-200 rounded-t-3xl sm:rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden z-10 flex flex-col shadow-2xl">
            {message?.type==="error" && <p role="alert" className="p-3 bg-red-50 text-red-900 text-sm">{message.text}</p>}
            {/* Modal Header */}
            <div className="flex justify-between items-center p-4 sm:p-5 border-b border-stone-200 bg-stone-50 flex-wrap gap-2">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-base sm:text-lg font-black text-stone-900">
                  {editingCourse ? `कोर्स कस्टमाइज़ करें: ${editingCourse.title}` : "नया कोर्स / सिलेक्शन किट बनाएं"}
                </h3>
                <div className="flex gap-1 bg-stone-200/70 rounded-xl p-1">
                  {(["basic", "content", "delivery"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setActiveTab(t)}
                      className={`px-3 py-1 text-xs font-bold rounded-lg transition cursor-pointer ${
                        activeTab === t ? "bg-amber-600 text-white shadow-xs" : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      {t === "basic" ? "1. बेसिक व कीमत" : t === "content" ? "2. विषय व सिलेबस" : "3. PDF लिंक्स व फोटो"}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={closeModal}
                className="w-8 h-8 rounded-lg hover:bg-stone-200 text-stone-500 flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {activeTab === "basic" && (
                <div className="space-y-4">
                  {/* Exam Selector with Search */}
                  <div className="bg-amber-50/50 border border-amber-200 p-3.5 rounded-xl space-y-2">
                    <label className="block text-xs font-black text-amber-900">
                      📌 किस परीक्षा के लिए यह कोर्स बना रहे हैं? (Select Exam) *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="परीक्षा का नाम सर्च करें..."
                        value={examSearchFilter}
                        onChange={(e) => setExamSearchFilter(e.target.value)}
                        className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                      />
                      <select
                        value={formData.exam_id || ""}
                        onChange={(e) => handleExamSelect(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs font-bold"
                      >
                        <option value="">-- परीक्षा चुनें ({exams.length} परीक्षाएं उपलब्ध) --</option>
                        {filteredExamsForModal.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name} {e.board ? `(${e.board})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">कोर्स का शीर्षक (Title) *</label>
                    <input
                      type="text"
                      value={formData.title || ""}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      required
                      placeholder="उदा. Rajasthan CET 2026 - Complete Selection Kit"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 focus:border-amber-600 focus:outline-none text-xs font-bold"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">URL Slug</label>
                      <input
                        type="text"
                        value={formData.slug || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 focus:border-amber-600 focus:outline-none text-xs"
                        placeholder="auto-generated"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">बैज (Badge)</label>
                      <input
                        type="text"
                        value={formData.badge || "Complete Selection Kit"}
                        onChange={(e) => setFormData({ ...formData, badge: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 focus:border-amber-600 focus:outline-none text-xs font-semibold"
                      />
                    </div>
                  </div>

                  {/* Pricing */}
                  <div className="grid grid-cols-3 gap-3 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                    <div>
                      <label className="block text-xs font-bold text-stone-700 mb-1">असली कीमत (MRP ₹)</label>
                      <input
                        type="number"
                        value={formData.original_price || ""}
                        onChange={(e) => setFormData({ ...formData, original_price: Number(e.target.value) })}
                        min={0}
                        className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-stone-900 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-amber-800 mb-1">सेल कीमत (Selling ₹)</label>
                      <input
                        type="number"
                        required value={formData.price || ""}
                        onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                        min={0}
                        className="w-full px-3 py-2 rounded-lg border border-amber-400 bg-white text-amber-900 text-xs font-black"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-emerald-800 mb-1">छूट (Discount %)</label>
                      <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-black">
                        {formData.original_price && formData.price
                          ? `${Math.round((1 - formData.price / formData.original_price) * 100)}% OFF`
                          : "0%"}
                      </div>
                    </div>
                  </div>

                  {/* Promotion Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-stone-50 rounded-xl border border-stone-200">
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.is_featured || false}
                          onChange={(e) => setFormData({ ...formData, is_featured: e.target.checked })}
                          className="w-4 h-4 rounded text-amber-600"
                        />
                        <span className="text-xs font-bold text-stone-900">🔥 होमपेज फीचर्ड में दिखाएं</span>
                      </label>
                      {formData.is_featured && (
                        <div className="flex items-center gap-2 pl-6">
                          <span className="text-[11px] text-stone-500">प्राथमिकता क्रम:</span>
                          <input
                            type="number"
                            value={formData.featured_priority || 1}
                            onChange={(e) => setFormData({ ...formData, featured_priority: Number(e.target.value) })}
                            min={1}
                            className="w-16 px-2 py-1 text-xs border border-stone-300 rounded bg-white font-bold"
                          />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.is_new_arrival || false}
                          onChange={(e) => setFormData({ ...formData, is_new_arrival: e.target.checked })}
                          className="w-4 h-4 rounded text-amber-600"
                        />
                        <span className="text-xs font-bold text-stone-900">✨ न्यू अराइवल्स में दिखाएं</span>
                      </label>
                      {formData.is_new_arrival && (
                        <div className="flex items-center gap-2 pl-6">
                          <span className="text-[11px] text-stone-500">प्राथमिकता क्रम:</span>
                          <input
                            type="number"
                            value={formData.new_arrival_priority || 1}
                            onChange={(e) => setFormData({ ...formData, new_arrival_priority: Number(e.target.value) })}
                            min={1}
                            className="w-16 px-2 py-1 text-xs border border-stone-300 rounded bg-white font-bold"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slider toggle */}
                  <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.show_in_slider || false}
                        onChange={(e) => setFormData({ ...formData, show_in_slider: e.target.checked })}
                        className="w-4 h-4 rounded text-amber-600"
                      />
                      <span className="text-xs font-bold text-stone-900">🖼️ होमपेज टॉप हीरो स्लाइडर में शामिल करें</span>
                    </label>
                    {formData.show_in_slider && (
                      <input
                        type="text"
                        value={formData.slider_tagline || ""}
                        onChange={(e) => setFormData({ ...formData, slider_tagline: e.target.value })}
                        placeholder="स्लाइडर टैगलाइन (उदा. सलेक्शन का पक्का साथी — 80% छूट)"
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                    <span className="text-xs font-bold text-stone-800">लाइव स्थिति (Active)</span>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.is_active !== false}
                        onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                        className="w-4 h-4 rounded text-emerald-600"
                      />
                      <span className="text-xs font-bold text-emerald-700">सक्रिय (Live on Website)</span>
                    </label>
                  </div>
                </div>
              )}

              {activeTab === "content" && (
                <div className="space-y-5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">संक्षिप्त विवरण (Short Description)</label>
                    <textarea
                      value={formData.short_description || ""}
                      onChange={(e) => setFormData({ ...formData, short_description: e.target.value })}
                      rows={2}
                      className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs"
                      placeholder="कोर्स के मुख्य लाभ व नोट्स की जानकारी..."
                    />
                  </div>

                  {/* SEO — Meta Title & Description */}
                  <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3.5 space-y-3">
                    <p className="text-xs font-extrabold text-violet-900">
                      🔍 SEO — मेटा टाइटल व डिस्क्रिप्शन
                      <span className="block font-medium text-violet-700 mt-0.5">
                        Google व WhatsApp/Facebook preview में यही दिखेगा। खाली छोड़ने पर सामान्य टाइटल/विवरण इस्तेमाल होगा।
                      </span>
                    </p>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-bold text-stone-700">मेटा टाइटल (Meta Title)</label>
                        <span className={`text-[10px] font-mono ${(formData.meta_title || "").length > 60 ? "text-red-600 font-bold" : "text-stone-400"}`}>
                          {(formData.meta_title || "").length}/60
                        </span>
                      </div>
                      <input
                        type="text"
                        value={formData.meta_title || ""}
                        onChange={(e) => setFormData({ ...formData, meta_title: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs"
                        placeholder="उदा. SSC CGL 2026 Complete Notes PDF — 5000+ MCQs | Arkado"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-bold text-stone-700">मेटा डिस्क्रिप्शन (Meta Description)</label>
                        <span className={`text-[10px] font-mono ${(formData.meta_description || "").length > 155 ? "text-red-600 font-bold" : "text-stone-400"}`}>
                          {(formData.meta_description || "").length}/155
                        </span>
                      </div>
                      <textarea
                        value={formData.meta_description || ""}
                        onChange={(e) => setFormData({ ...formData, meta_description: e.target.value })}
                        rows={2}
                        className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs"
                        placeholder="Google search में दिखने वाला 1-2 लाइन का विवरण..."
                      />
                    </div>
                  </div>

                  {/* Highlights */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-bold text-stone-800">मुख्य विशेषताएं (Key Highlights)</label>
                      <button
                        type="button"
                        onClick={addHighlight}
                        className="px-2.5 py-1 text-xs bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-bold cursor-pointer"
                      >
                        + नया जोड़ें
                      </button>
                    </div>
                    <div className="space-y-2">
                      {(formData.highlights || []).map((h, i) => (
                        <div key={i} className="flex gap-2">
                          <input
                            type="text"
                            value={h}
                            onChange={(e) => updateHighlight(i, e.target.value)}
                            placeholder={`विशेषता #${i + 1}`}
                            className="flex-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => removeHighlight(i)}
                            className="px-2.5 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Subjects */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-bold text-stone-800">शामिल विषय (Covered Subjects)</label>
                      <button
                        type="button"
                        onClick={addSubject}
                        className="px-2.5 py-1 text-xs bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-bold cursor-pointer"
                      >
                        + नया विषय जोड़ें
                      </button>
                    </div>
                    <div className="space-y-2">
                      {(formData.subjects || []).map((s, i) => (
                        <div key={i} className="flex gap-2">
                          <input
                            type="text"
                            value={s}
                            onChange={(e) => updateSubject(i, e.target.value)}
                            placeholder={`विषय #${i + 1}`}
                            className="flex-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => removeSubject(i)}
                            className="px-2.5 py-2 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Syllabus */}
                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-bold text-stone-800">विस्तृत सिलेबस पूर्वावलोकन (Syllabus Preview)</label>
                      <button
                        type="button"
                        onClick={addSyllabusSection}
                        className="px-2.5 py-1 text-xs bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg font-bold cursor-pointer"
                      >
                        + सेक्शन जोड़ें
                      </button>
                    </div>
                    <div className="space-y-3">
                      {(formData.syllabus_preview || []).map((sec, si) => (
                        <div key={si} className="bg-stone-50 border border-stone-200 rounded-xl p-3 space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={sec.subject}
                              onChange={(e) => updateSyllabusSubject(si, e.target.value)}
                              placeholder="विषय का नाम (Subject Name)"
                              className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => removeSyllabusSection(si)}
                              className="px-2.5 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              सेक्शन हटाएं
                            </button>
                          </div>
                          <div className="space-y-1.5 pl-3 border-l-2 border-amber-300">
                            {sec.chapters.map((ch, ci) => (
                              <div key={ci} className="flex gap-2">
                                <input
                                  type="text"
                                  value={ch}
                                  onChange={(e) => updateChapter(si, ci, e.target.value)}
                                  placeholder={`अध्याय / टॉपिक #${ci + 1}`}
                                  className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeChapter(si, ci)}
                                  className="px-2 py-1 text-stone-400 hover:text-red-700 text-xs"
                                >
                                  ✕
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => addChapter(si)}
                              className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                            >
                              + टॉपिक जोड़ें
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "delivery" && (
                <div className="space-y-4">
                  {/* Delivery Links */}
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      📥 पूरे स्टडी मटेरियल का Google Drive Link *
                    </label>
                    <input
                      type="url"
                      value={formData.drive_url || ""}
                      onChange={(e) => setFormData({ ...formData, drive_url: e.target.value })}
                      placeholder="https://drive.google.com/..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs font-mono"
                    />
                    <p className="text-[10px] text-stone-400 mt-1">
                      यह लिंक छात्र को PhonePe पेमेंट के बाद ईमेल पर भेजा जाता है।
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      📄 फ्री सैंपल PDF लिंक (Sample PDF URL)
                    </label>
                    <input
                      type="url"
                      value={formData.sample_pdf_url || ""}
                      onChange={(e) => setFormData({ ...formData, sample_pdf_url: e.target.value })}
                      placeholder="https://drive.google.com/..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs font-mono"
                    />
                    <p className="text-[10px] text-stone-400 mt-1">
                      छात्र खरीदने से पहले इस लिंक से फ्री में 10-15 पेज सैंपल देख सकते हैं।
                    </p>
                  </div>

                  <label className="block space-y-1 text-xs font-semibold text-stone-800">
                    Shared CBT paper code
                    <input
                      value={formData.cbt_paper_code || ""}
                      onChange={(event) => setFormData({ ...formData, cbt_paper_code: event.target.value })}
                      placeholder="e.g. mains"
                      maxLength={64}
                      pattern="[a-z0-9][a-z0-9_-]*"
                      className="block w-full rounded-xl border border-stone-300 bg-white p-2.5"
                    />
                    <span className="block font-normal">एक exam में कई papers हों तभी code डालें। Settings → Paper CBTs में वही code रखें।</span>
                  </label>

                  {/* Interactive HTML Mock Test Demo Toggle & Setup */}
                  <div className="p-4 bg-gradient-to-r from-amber-500/10 via-amber-600/5 to-transparent rounded-2xl border border-amber-300/80 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">⚡</span>
                        <div>
                          <h4 className="text-xs font-black text-stone-900">
                            ऑनलाइन HTML मॉक टेस्ट डेमो (Interactive Mock Test Demo)
                          </h4>
                          <p className="text-[11px] text-stone-600">
                            120-मिनट टाइमर, नेगेटिव मार्किंग और ऑटो-रिजल्ट वाला लाइव टेस्ट इंजन
                          </p>
                        </div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={formData.demo_html_mock_enabled || false}
                          onChange={(e) => setFormData({ ...formData, demo_html_mock_enabled: e.target.checked })}
                          className="w-4 h-4 rounded text-amber-600"
                        />
                        <span className={`text-xs font-black ${formData.demo_html_mock_enabled ? "text-emerald-700" : "text-stone-500"}`}>
                          {formData.demo_html_mock_enabled ? "चालू (ON)" : "बंद (OFF)"}
                        </span>
                      </label>
                    </div>

                    {formData.demo_html_mock_enabled ? (
                      <div className="pt-2 space-y-3 border-t border-amber-200">
                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            🌐 डेमो मॉक टेस्ट लिंक / URL (Direct URL):
                          </label>
                          <input
                            type="text"
                            value={formData.demo_html_mock_url || ""}
                            onChange={(e) => setFormData({ ...formData, verified_demo_html_mock_url:"", demo_html_mock_url: e.target.value.trim() })}
                            placeholder="उदा. /mock-tests/cet-graduation-mock-test.html या https://..."
                            className="w-full px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs font-mono"
                          />
                          {publicMockPath(formData.demo_html_mock_url) && !mockHtmlFile ? <>
                            <a href={publicMockPath(formData.demo_html_mock_url)!} target="_blank" rel="noopener noreferrer" className="block py-3 text-sm underline">डेमो खोलकर जाँचें ↗</a>
                            <label className="flex gap-2 text-sm"><input type="checkbox" checked={formData.verified_demo_html_mock_url===formData.demo_html_mock_url}
                              onChange={e=>setFormData({...formData,verified_demo_html_mock_url:e.target.checked?formData.demo_html_mock_url:""})}/>
                            मैंने इस किट के exam और subject से इस demo का मिलान किया है।</label>
                          </> : <p className="mt-2 text-xs">पहले /mock-tests/ वाला लिंक दें या फाइल अपलोड करके सेव करें। फिर डेमो जाँचकर approve करें।</p>}
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-stone-700 mb-1">
                            📁 या कंप्यूटर से HTML टेस्ट फाइल अपलोड करें (.html):
                          </label>
                          <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-stone-300 hover:border-amber-500 bg-white cursor-pointer text-xs font-bold text-stone-700 hover:text-amber-700 transition">
                            <input
                              type="file"
                              accept=".html,.htm"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  setMockHtmlFile(f);
                                  const safeId = (formData.id || formData.slug || "mock-test").replace(/[^a-zA-Z0-9_-]/g, "_");
                                  setFormData({
                                    ...formData,
                                    verified_demo_html_mock_url:"",
                                    demo_html_mock_url: `/mock-tests/${safeId}.html`,
                                  });
                                }
                              }}
                              className="hidden"
                            />
                            <span>📄 {mockHtmlFile ? `चयनित फाइल: ${mockHtmlFile.name}` : "HTML फाइल चुनें (.html)"}</span>
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-stone-500 italic bg-white/70 p-2 rounded-lg border border-stone-200">
                        ℹ️ यह फीचर वर्तमान में बंद (OFF) है। कोर्स पेज पर मॉक टेस्ट का बॉक्स दिखाई नहीं देगा।
                      </div>
                    )}
                  </div>

                  {/* Cover Image Upload & Customization */}
                  <div className="space-y-3 p-4 bg-stone-50 rounded-2xl border border-stone-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="block text-xs font-bold text-stone-900">कवर फोटो (Cover Image)</label>
                        <p className="text-[11px] text-stone-500">
                          कोर्स कार्ड व डिटेल्स पेज पर दिखने वाली फोटो। खाली रखने पर ऑटो-ग्रेडिएंट कार्ड दिखेगा।
                        </p>
                      </div>
                      {(coverPreview || formData.cover_image) && (
                        <button
                          type="button"
                          onClick={removeCoverImage}
                          className="text-xs font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          🗑️ फोटो हटाएं (Remove Image)
                        </button>
                      )}
                    </div>

                    {/* Active Preview */}
                    {coverPreview ? (
                      <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-stone-200 shadow-xs">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={coverPreview}
                          alt="Cover Preview"
                          className="w-16 h-20 rounded-lg object-cover border border-stone-200 shrink-0"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-stone-800">चयनित कवर फोटो (Active)</p>
                          <p className="text-[10px] text-stone-500 truncate max-w-xs">
                            {formData.cover_image || "डिवाइस से कस्टम फाइल अपलोड की गई"}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <button
                              type="button"
                              onClick={removeCoverImage}
                              className="text-[11px] font-bold text-red-600 hover:text-red-800 cursor-pointer underline"
                            >
                              ✕ इसे हटाएं (No Photo)
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-[11px] text-amber-900 flex items-center gap-2">
                        <span>✨</span>
                        <span>
                          वर्तमान में कोई फोटो नहीं चुनी गई है — वेबसाइट पर आकर्षक <strong>ऑटोमैटिक ग्रेडिएंट कार्ड</strong> दिखेगा (कोई ब्रोकन इमेज नहीं)।
                        </span>
                      </div>
                    )}

                    {/* Custom Upload or Custom URL */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          1. डिवाइस से कस्टम फोटो अपलोड करें:
                        </label>
                        <label className="relative flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-stone-300 hover:border-amber-500 bg-white cursor-pointer text-xs font-bold text-stone-700 hover:text-amber-700 transition">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleCoverChange}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                          />
                          <span>📁 फोटो चुनें (PNG / JPG / WEBP)</span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 mb-1">
                          2. या इमेज URL टाइप / पेस्ट करें:
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={formData.cover_image || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormData({ ...formData, cover_image: val });
                              setCoverFile(null);
                              setCoverPreview(val || null);
                            }}
                            placeholder="https://... या /images/..."
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 text-xs font-mono"
                          />
                          {formData.cover_image && (
                            <button
                              type="button"
                              onClick={removeCoverImage}
                              className="px-2.5 py-1 text-xs text-stone-500 hover:text-red-600 bg-white border border-stone-200 rounded-xl"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Exam Logo shortcut if exam has a logo */}
                    {(() => {
                      const examObj = exams.find((e) => e.id === formData.exam_id);
                      if (examObj?.logo_url && formData.cover_image !== examObj.logo_url) {
                        return (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setFormData({ ...formData, cover_image: examObj.logo_url || "" });
                                setCoverFile(null);
                                setCoverPreview(examObj.logo_url || null);
                              }}
                              className="text-[11px] font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5"
                            >
                              <span>📋</span>
                              <span>परीक्षा का लोगो उपयोग करें ({examObj.name})</span>
                            </button>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>
              )}
            </form>

            {/* Modal Footer */}
            <div className="p-4 border-t border-stone-200 bg-stone-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-xl border border-stone-300 text-stone-700 hover:bg-white font-bold text-xs cursor-pointer"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="submit"
                disabled={saving}
                onClick={(e) => {
                  e.preventDefault();
                  const formEl = (e.currentTarget.closest(".relative") as HTMLElement)?.querySelector("form");
                  formEl?.requestSubmit();
                }}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {saving ? "सेव हो रहा है..." : editingCourse ? "अपडेट करें (Save Changes)" : "कोर्स बनाएं (Create Course)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
