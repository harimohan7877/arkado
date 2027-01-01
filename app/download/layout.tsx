import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Downloads",
  robots: { index: false, follow: false },
};

export default function DownloadLayout({ children }: { children: ReactNode }) {
  return children;
}
