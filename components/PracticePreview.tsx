"use client";
import { useState } from "react";
import Link from "next/link";
import { studentCopy } from "@/lib/student-ui";
import type { Settings } from "@/lib/store-types";
import { FileTextIcon } from "./icons";

const questions = {
  maths: [
    "What is 25% of 240?",
    ["48", "60", "72", "80"],
    1,
    "25% is one quarter. Divide 240 by 4 to get 60.",
  ],
  series: [
    "Find the next number: 7, 11, 19, 35, 67, …",
    ["115", "99", "135", "131"],
    3,
    "The gaps double each time. Add 64 to 67 to get 131.",
  ],
  speed: [
    "A 180 m train passes a pole in 12 seconds. Find its speed.",
    ["60 km/h", "54 km/h", "50 km/h", "45 km/h"],
    1,
    "180 ÷ 12 = 15 m/s. Multiply by 3.6 to get 54 km/h.",
  ],
} as const;
export default function PracticePreview({
  settings,
  preview = false,
}: {
  settings: Settings | null;
  preview?: boolean;
}) {
  const [selected, setSelected] = useState<number>();
  const id = settings?.homepage?.discovery_hero?.preview_id;
  const [question, options, correct, solution] =
    questions[id === "series" || id === "speed" ? id : "maths"];
  const copy = studentCopy(settings);
  return (
    <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_8px_32px_#3b230609] sm:p-6">
      <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
        <span className="h-2 w-2 rounded-full bg-amber-700" />
        {copy.preview_title}
      </h2>
      <fieldset className="mt-3 grid grid-cols-2 gap-2">
        <legend className="mb-3 text-base font-bold text-stone-950 sm:text-xl">{question}</legend>
        {options.map((option, i) => (
          <button
            type="button"
            key={option}
            aria-pressed={selected === i}
            onClick={() => setSelected(i)}
            className={`flex min-h-11 items-center gap-3 rounded-lg border px-3 text-sm font-bold active:scale-[.98] ${selected !== undefined && correct === i ? "border-emerald-700 bg-emerald-50 text-emerald-900" : selected === i ? "border-red-700 bg-red-50 text-red-900" : "border-stone-200 hover:border-amber-700"}`}
          >
            <span className="text-xs opacity-75">{String.fromCharCode(65 + i)}</span>
            {option}
          </button>
        ))}
      </fieldset>
      <div role="status" className="mt-3 text-sm text-stone-700">
        {selected === undefined ? (
          copy.hint
        ) : (
          <>
            <b>{selected === correct ? copy.correct : copy.incorrect}</b> {solution}
            {preview ? (
              <span className="block py-2 font-bold">{copy.mock_label} →</span>
            ) : (
              <Link
                href="/free-mock-tests"
                className="flex min-h-11 items-center font-bold text-amber-900"
              >
                {copy.mock_label} →
              </Link>
            )}
          </>
        )}
      </div>
      <p className="mt-4 flex gap-2 border-t border-stone-100 pt-3 text-sm leading-5 text-stone-700">
        <FileTextIcon size={17} className="mt-0.5 shrink-0 text-amber-800" />
        {copy.html_note}
      </p>
    </section>
  );
}
