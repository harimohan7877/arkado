export default function CourseLoading() {
  return (
    <div role="status" className="mx-auto grid max-w-5xl gap-8 px-5 py-10 sm:grid-cols-2">
      <span className="sr-only">Loading study kit…</span>
      <div className="mx-auto aspect-[4/5] w-2/3 rounded-xl bg-stone-100 motion-safe:animate-pulse" />
      <div className="space-y-5 motion-safe:animate-pulse">
        <div className="h-8 w-5/6 rounded bg-stone-200" />
        <div className="h-5 w-2/3 rounded bg-stone-100" />
        <div className="h-10 w-1/3 rounded bg-stone-100" />
        <div className="h-12 rounded-xl bg-red-50" />
      </div>
    </div>
  );
}
