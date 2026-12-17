const badges: Record<string, [string, string]> = {
  SSC: ["bg-indigo-50 text-indigo-800", "M2 9h20L12 3 2 9ZM5 12v6m5-6v6m4-6v6m5-6v6M3 21h18"],
  Railways: [
    "bg-teal-50 text-teal-800",
    "M8 3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3V6q0-3 3-3ZM5 11h14M12 4v7M8 14h.1m7.9 0h.1M9 18l-3 3m9-3 3 3",
  ],
  Banking: ["bg-amber-50 text-amber-800", "M2 8l10-5 10 5M4 10h16M6 13v4m6-4v4m6-4v4M3 20h18"],
  "State Exams": [
    "bg-rose-50 text-rose-800",
    "M4 21V4l4 3 4-4 4 4 4-3v17H4Zm6 0v-6a2 2 0 0 1 4 0v6M7 10h.1m9.9 0h.1",
  ],
};
export function Glyph({ path, size = 16 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}
export default function PracticeBadge({ group }: { group: string }) {
  const [tone, path] = badges[group] ?? [
    "bg-orange-50 text-orange-800",
    "M5 3h14v18H5ZM9 8h6m-6 4h6m-6 4h3",
  ];
  const train = group === "Railways";
  const bank = group === "Banking";
  return (
    <span
      aria-hidden="true"
      className={
        "grid size-16 shrink-0 place-items-center rounded-full bg-linear-to-br from-white/45 via-transparent to-black/5 sm:size-16 lg:size-20 " +
        tone
      }
    >
      {train || bank || group === "SSC" ? (
        <svg viewBox="0 0 56 56" className="size-[74%]" fill="currentColor">
          <ellipse cx="28" cy="50" rx="22" ry="2" opacity=".15" />
          {train ? (
            <>
              <rect x="12" y="6" width="32" height="36" rx="9" />
              <path d="M19 40 11 51h5l7-11m14 0 8 11h-5l-7-11M17 46h22v2H17z" />
              <g fill="white">
                <rect x="23" y="9" width="10" height="3" rx="1.5" />
                <rect x="16" y="15" width="11" height="12" rx="2" />
                <rect x="29" y="15" width="11" height="12" rx="2" />
                <circle cx="20" cy="34" r="2.7" />
                <circle cx="36" cy="34" r="2.7" />
              </g>
            </>
          ) : (
            <>
              {bank ? (
                <>
                  <path d="M3 20 28 5l25 15z" />
                  <text
                    x="28"
                    y="17"
                    fill="white"
                    textAnchor="middle"
                    fontSize="7"
                    fontWeight="bold"
                  >
                    BANK
                  </text>
                </>
              ) : (
                <>
                  <path d="M11 20a17 15 0 0 1 34 0ZM26 3h4v4h-4z" />
                  <path fill="white" opacity=".5" d="M17 18Q18 9 25 8q-5 4-5 10Z" />
                </>
              )}
              <path d="M5 21h46v3H5zM6 44h44v3H6zM3 48h50v3H3z" />
              {[9, 19, 32, 42].map((x) => (
                <g key={x}>
                  <path d={`M${x} 27h5v14h-5Z`} />
                  <path d={`M${x - 1} 25h7v2h-7Zm0 16h7v2h-7Z`} />
                </g>
              ))}
            </>
          )}
        </svg>
      ) : (
        <Glyph size={34} path={path} />
      )}
    </span>
  );
}
