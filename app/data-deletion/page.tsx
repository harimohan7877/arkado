import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Data Deletion Instructions | Arkado",
  description:
    "How to request deletion of data stored by Arkado's Instagram comment-to-DM system.",
};

export default function DataDeletionPage() {
  return (
    <main className="min-h-screen bg-white font-sans">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="text-3xl sm:text-4xl font-black text-stone-900 tracking-tight">
          Data Deletion Instructions
        </h1>
        <div className="mt-8 bg-stone-50 p-6 sm:p-8 rounded-2xl border border-stone-200 space-y-4 text-stone-800 text-sm leading-relaxed">
          <p>
            Arkado&apos;s Instagram comment-to-DM system (for @arkado2026)
            stores only the minimum data needed to avoid sending duplicate
            messages:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              Your Instagram user ID and comment ID, kept for up to 30 days so
              the same person does not receive the same automated DM again and
              again.
            </li>
            <li>
              A short-lived record linking your comment to the material you
              requested.
            </li>
          </ul>
          <p>
            We never store your Instagram password, payment details, or private
            message contents beyond what is needed to reply to your request.
            These records delete themselves automatically when the periods
            above end.
          </p>
          <p>
            To request deletion sooner, email{" "}
            <a className="font-bold underline" href="mailto:hello@arkado.store">
              hello@arkado.store
            </a>{" "}
            and mention your Instagram username. We will delete the records
            linked to that username and confirm by reply email.
          </p>
          <p>
            You can also stop the automation at any time by not replying to the
            DM, or by removing Arkado from Instagram Settings → Apps and
            websites / Connected tools.
          </p>
        </div>
      </div>
    </main>
  );
}
