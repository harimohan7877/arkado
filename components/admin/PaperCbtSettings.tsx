"use client";

import { useEffect, useState } from "react";
import { paperCbtKey, parsePaperCbt, type PaperCbtRegistry } from "@/lib/free-mocks/papers";

type Exam = { id: string; name: string; board?: string; category_name?: string; is_active?: boolean };

export default function PaperCbtSettings({
  value, onChange, getAuthHeaders,
}: {
  value: PaperCbtRegistry;
  onChange: (entries: PaperCbtRegistry) => void;
  getAuthHeaders: () => Record<string, string>;
}) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [examId, setExamId] = useState("");
  const [paperCode, setPaperCode] = useState("");
  const [title, setTitle] = useState("");
  const [href, setHref] = useState("");
  const [language, setLanguage] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/exams", { headers: getAuthHeaders(), signal: controller.signal, cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Exam list unavailable");
        return response.json();
      })
      .then((data) => setExams(Array.isArray(data) ? data : []))
      .catch(() => { if (!controller.signal.aborted) setLoadFailed(true); });
    return () => controller.abort();
  }, [getAuthHeaders]);

  const key = paperCbtKey(examId, paperCode);
  const preview = parsePaperCbt({ title, href, language });
  const matchingExams = exams.filter((exam) => paperCbtKey(exam.id) &&
    [exam.name, exam.board, exam.category_name, exam.id].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const visibleExams = matchingExams.slice(0, 60);
  const selectedExam = exams.find((exam) => String(exam.id) === examId);
  const edit = (entryKey: string) => {
    const [, id, code = ""] = entryKey.split(":");
    setExamId(id);
    setPaperCode(code);
    setTitle(value[entryKey].title);
    setHref(value[entryKey].href);
    setLanguage(value[entryKey].language);
    setReviewed(false);
    setNotice("");
  };
  const remove = (entryKey: string) => {
    onChange(Object.fromEntries(Object.entries(value).filter(([key]) => key !== entryKey)));
    setNotice("हटाने का बदलाव तैयार है। ऊपर Save Changes दबाएँ।");
  };
  const queueSave = () => {
    if (!key || !preview || !reviewed || selectedExam?.is_active !== true) return;
    onChange({ ...value, [key]: preview });
    setReviewed(false);
    setNotice("बदलाव तैयार है। लाइव करने के लिए ऊपर Save Changes दबाएँ।");
  };
  const inputClass = "mt-1 block w-full rounded-lg border border-stone-300 bg-white p-2.5";

  return (
    <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
      <h3 className="text-lg font-bold">Verified Paper CBTs</h3>
      <p className="text-sm text-stone-600">
        Public HTML को R2 पर upload करें और हर paper का CBT एक बार verify करें। उसी exam ID और paper code वाली kits इसे अपने-आप दिखाएँगी।
        कई stages वाले exam में Courses &amp; Books पर हर kit का paper code सही रखें।
      </p>
      {loadFailed && <p role="alert" className="text-sm text-red-700">Exam list लोड नहीं हुई। पेज फिर खोलें।</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">Find exam
          <input value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Exam
          <select value={examId} onChange={(e) => { setExamId(e.target.value); setPaperCode(""); setReviewed(false); }} className={inputClass}>
            <option value="">Choose exam</option>
            {selectedExam && !visibleExams.includes(selectedExam) &&
              <option value={examId}>{selectedExam.name} · {examId}</option>}
            {visibleExams.map((exam) => (
              <option key={exam.id} value={String(exam.id)} disabled={exam.is_active !== true}>
                {exam.name} · {exam.board} · {exam.id}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">Paper code <span className="font-normal">(optional)</span>
          <input value={paperCode} maxLength={64} placeholder="mains" onChange={(e) => { setPaperCode(e.target.value); setReviewed(false); }} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Display title
          <input value={title} maxLength={140} onChange={(e) => { setTitle(e.target.value); setReviewed(false); }} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Public CBT path
          <input value={href} maxLength={240} placeholder="/mock-tests/my-paper.html" onChange={(e) => { setHref(e.target.value); setReviewed(false); }} className={inputClass} />
        </label>
        <label className="text-sm font-semibold">Language
          <select value={language} onChange={(e) => { setLanguage(e.target.value); setReviewed(false); }} className={inputClass}>
            <option value="">Unspecified</option><option value="en">English</option>
            <option value="hi">Hindi</option><option value="bilingual">Bilingual</option>
          </select>
        </label>
      </div>
      {preview && <a className="inline-flex min-h-11 items-center font-semibold underline" href={preview.href} target="_blank" rel="noopener noreferrer">Open preview ↗</a>}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
        मैंने file खोलकर सही paper, भाषा और answers जाँचे हैं।
      </label>
      <button type="button" disabled={!key || !preview || !reviewed || selectedExam?.is_active !== true} onClick={queueSave}
        className="min-h-11 rounded-lg bg-amber-800 px-4 font-semibold text-white disabled:opacity-50">
        {key && value[key] ? "Update verified paper" : "Add verified paper"}
      </button>
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {Object.entries(value).length > 0 && (
        <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border border-stone-200">
          {Object.entries(value).sort(([, a], [, b]) => a.title.localeCompare(b.title)).map(([key, entry]) => (
            <li key={key} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <span className="min-w-0 flex-1">{entry.title} <small className="block text-stone-600">{key}</small></span>
              <button type="button" onClick={() => edit(key)} className="min-h-11 px-2 underline">Edit</button>
              <button type="button" onClick={() => remove(key)} className="min-h-11 px-2 text-red-700 underline">Remove</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
