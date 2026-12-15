import { it, expect, vi } from "vitest";
import { prefixCache } from "@/lib/search-prefix";
const r2 = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), enabled: vi.fn(() => true) }));
vi.mock("@/lib/r2", () => ({ isR2Configured: r2.enabled, r2Get: r2.read, r2Upload: r2.write }));
vi.mock("next/server", () => ({ after: (fn: () => void) => fn() }));
vi.mock("next/cache", () => ({ unstable_cache: () => async () => "current" }));
it("only publishes fixed public letter shards and rejects stale versions", async () => {
  expect(await prefixCache("student query")).toBeUndefined();
  expect(r2.read).not.toHaveBeenCalled();
  r2.read.mockResolvedValueOnce(null);
  const miss = await prefixCache("s");
  miss?.publish?.({ prefixes: { ss: { total: 21 } } });
  expect(r2.write.mock.calls[0][0]).toBe("search/v1/s.json");
  const payload = r2.write.mock.calls[0][1];
  r2.read.mockResolvedValueOnce(payload);
  expect((await prefixCache("s"))?.hit.prefixes.ss.total).toBe(21);
  r2.read.mockResolvedValueOnce(
    Buffer.from(JSON.stringify({ ...JSON.parse(payload.toString()), version: "older" }))
  );
  expect((await prefixCache("s"))?.hit).toBeUndefined();
  r2.read.mockRejectedValueOnce(new Error("offline"));
  expect(await prefixCache("s")).toBeUndefined();
});
