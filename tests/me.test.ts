import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { GET, PATCH, PUT } from "@/app/api/me/route";
import type { Db } from "@/server/db";
import { accountDeletions, profiles } from "@/server/schema";
import { testDb } from "./db";

const ASHA = "11111111-1111-4111-8111-111111111111";
const BEN = "22222222-2222-4222-8222-222222222222";
const asha = { displayName: "Asha", timezone: "Asia/Kolkata", weekStart: 1 };

const state = vi.hoisted(() => ({ db: undefined as unknown, signedInAs: null as string | null }));
vi.mock("@/server/db", () => ({ db: () => state.db }));
vi.mock("@/server/supabase", () => ({
  supabaseServer: async () => ({
    auth: { getClaims: async () => ({ data: state.signedInAs && { claims: { sub: state.signedInAs } } }) },
  }),
}));

let db: Db;
beforeAll(async () => {
  state.db = db = await testDb();
});
beforeEach(async () => {
  await db.delete(profiles);
  await db.delete(accountDeletions);
  state.signedInAs = ASHA;
});

async function send(handler: typeof GET, method: string, body?: unknown, origin = "https://daylo.test") {
  const request = new Request("https://daylo.test/api/me", {
    method,
    headers: { host: "daylo.test", origin },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve({}) });
  return { status: response.status, body: await response.json(), cache: response.headers.get("cache-control") };
}

test("a new user has no profile until setup creates it", async () => {
  expect(await send(GET, "GET")).toMatchObject({ status: 409, body: { error: { code: "profile_missing" } } });
  expect(await send(PUT, "PUT", { ...asha, displayName: "  Asha " })).toMatchObject({ status: 200, body: asha });
  expect(await send(GET, "GET")).toEqual({ status: 200, body: asha, cache: "private, no-store" });
});

test("sending setup twice keeps the first profile", async () => {
  await send(PUT, "PUT", asha);
  expect(await send(PUT, "PUT", { ...asha, displayName: "Other" })).toMatchObject({ status: 200, body: asha });
});

test("changes only the fields that are sent, and only for this user", async () => {
  await send(PUT, "PUT", asha);
  state.signedInAs = BEN;
  await send(PUT, "PUT", { ...asha, displayName: "Ben" });
  expect((await send(PATCH, "PATCH", { weekStart: 0 })).body).toEqual({ ...asha, displayName: "Ben", weekStart: 0 });
  state.signedInAs = ASHA;
  expect((await send(GET, "GET")).body).toEqual(asha);
});

test("changing a profile that does not exist is refused", async () => {
  expect((await send(PATCH, "PATCH", { weekStart: 0 })).body.error.code).toBe("profile_missing");
});

test.each([
  [{ ...asha, displayName: "   " }, "displayName", "Enter a name."],
  [{ ...asha, displayName: "a".repeat(51) }, "displayName", "Use 50 characters or fewer."],
  [{ timezone: asha.timezone, weekStart: 1 }, "displayName", "Enter a name."],
  [{ ...asha, timezone: "Mars/Olympus" }, "timezone", "Choose a time zone."],
  [{ ...asha, timezone: "+05:30" }, "timezone", "Choose a time zone."],
  [{ ...asha, weekStart: 2 }, "weekStart", "Choose Monday or Sunday."],
])("refuses %o", async (body, field, message) => {
  expect(await send(PUT, "PUT", body)).toMatchObject({
    status: 422,
    body: { error: { code: "invalid_field", field, message } },
  });
});

test("refuses unknown fields, empty changes and broken JSON", async () => {
  await send(PUT, "PUT", asha);
  for (const body of [{ id: BEN }, {}, "{"]) {
    expect(await send(PATCH, "PATCH", body)).toMatchObject({ status: 422, body: { error: { code: "invalid_field" } } });
  }
});

test("without a session every request is refused", async () => {
  state.signedInAs = null;
  for (const [handler, method, body] of [[GET, "GET"], [PUT, "PUT", asha], [PATCH, "PATCH", asha]] as const) {
    expect(await send(handler, method, body)).toMatchObject({ status: 401, body: { error: { code: "not_signed_in" } } });
  }
});

test("writes from another site are refused", async () => {
  for (const origin of ["https://evil.test", "null", ""]) {
    expect(await send(PUT, "PUT", asha, origin)).toMatchObject({ status: 403, body: { error: { code: "wrong_origin" } } });
  }
  expect(await db.select().from(profiles)).toEqual([]);
});

test("an account being deleted is refused and cannot make a new profile (test 74)", async () => {
  await db.insert(accountDeletions).values({ userId: ASHA });
  expect((await send(GET, "GET")).body.error.code).toBe("account_closing");
  expect((await send(PUT, "PUT", asha)).body.error.code).toBe("account_closing");
  expect(await db.select().from(profiles)).toEqual([]);
});

test("an unexpected error hides its details", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  state.db = { select: () => { throw new Error("secret title"); } };
  const { status, body } = await send(GET, "GET");
  state.db = db;
  expect(status).toBe(500);
  expect(JSON.stringify([body, log.mock.calls])).not.toContain("secret title");
  expect(log.mock.calls[0][0].requestId).toBe(body.error.requestId);
  log.mockRestore();
});

test("every table has row-level security", async () => {
  const result = await db.execute(sql`select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and not relrowsecurity`);
  expect((result as unknown as { rows: unknown[] }).rows).toEqual([]);
});
