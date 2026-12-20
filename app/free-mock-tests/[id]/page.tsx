import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FREE_MOCKS } from "@/lib/free-mocks";
import { savedKits } from "@/lib/catalog-snapshot";
import { recommendedKit } from "@/lib/practice-links";
import FreeMockAttempt from "./FreeMockAttempt";

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return FREE_MOCKS.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const mock = FREE_MOCKS.find((entry) => entry.id === id);
  if (!mock) notFound();
  const title = `${mock.name} Free Mock Test`;
  const description = `Practice ${mock.questions.length} English questions in ${mock.minutes} minutes for ${mock.name}. Get your score and review explanations without signing in.`;
  const url = `/free-mock-tests/${mock.id}`;
  return { title, description, alternates: { canonical: url },
    openGraph: { title, description, url, type: "website" },
    twitter: { card: "summary", title, description } };
}

export default async function FreeMockPage({ params }: Props) {
  const { id } = await params;
  const mock = FREE_MOCKS.find((entry) => entry.id === id);
  if (!mock) notFound();
  const kit = recommendedKit(mock, await savedKits().catch(() => []));
  return <FreeMockAttempt key={id} mock={mock} kit={kit} />;
}
