import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Our founder and study kits",
  description: "Meet Harimohan Sharma, founder of Arkado, and learn how we use recent exam papers and the latest syllabus to prepare study kits and mock tests.",
  alternates: { canonical: "/about" },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
