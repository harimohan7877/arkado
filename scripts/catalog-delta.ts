import { createHash } from "node:crypto";

// Canonicalise object keys recursively, preserving syllabus and chapter order.
function fingerprint(row: unknown) {
  const json = JSON.stringify(row, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]])
        )
      : value
  );
  return createHash("sha256").update(json).digest("hex");
}

function index(rows: readonly { id?: unknown }[]) {
  const hashes = new Map<string, string | null>();
  for (const row of rows) {
    const id = String(row.id ?? "");
    if (!id.trim()) continue;
    hashes.set(id, hashes.has(id) ? null : fingerprint(row));
  }
  return hashes;
}

export function catalogDelta(
  before: readonly { id?: unknown }[],
  after: readonly { id?: unknown }[]
) {
  if (!before.length || before.some((row) => !String(row.id ?? "").trim()))
    throw Error("Baseline must contain kits with stable IDs");
  const previous = index(before);
  const current = index(after);
  const added: string[] = [],
    changed: string[] = [],
    removed: string[] = [],
    ambiguous: string[] = [];
  const unchanged = new Set<string>();
  for (const id of [...new Set([...previous.keys(), ...current.keys()])].sort()) {
    if (previous.get(id) === null || current.get(id) === null) ambiguous.push(id);
    else if (!previous.has(id)) added.push(id);
    else if (!current.has(id)) removed.push(id);
    else if (current.get(id) !== previous.get(id)) changed.push(id);
    else unchanged.add(id);
  }
  return { unchanged, summary: { added, changed, removed, ambiguous, unchanged: unchanged.size } };
}
