import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import * as profiles from "@/app/api/admin/users/route";
import * as clients from "@/lib/supabase";
import { NextRequest } from "next/server";

it("keeps retired provider writers and chat readers out of the admin API", () => {
  for (const route of ["ai", "test-key", "chats"]) {
    expect(existsSync(join(process.cwd(), "app/api/admin", route, "route.ts")), route).toBe(false);
  }
  expect(clients).not.toHaveProperty("saveAdminAiSettings");
});

it("keeps user lookup admin-only and removes membership writes", async () => {
  expect(profiles).not.toHaveProperty("POST");
  const response = await profiles.GET(new NextRequest("https://example.test/api/admin/users"));
  expect(response.status).toBe(401);
});
