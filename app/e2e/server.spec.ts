import { PGlite } from "@electric-sql/pglite";
import { neonConfig } from "@neondatabase/serverless";
import { expect, test } from "@playwright/test";
import * as orders from "../src/server/orders";
import * as profiles from "../src/server/profiles";

/**
 * The server's own code against a real Postgres, in memory (PGlite) in place
 * of Neon: orders, what proves they are yours, and what is forgotten.
 * Nothing here touches the site's database or sends an email.
 */

process.env.DATABASE_URL = "postgresql://test:test@db.test.invalid/test";
process.env.RESEND_API_KEY = "test";

let pg: PGlite;
/** While true, the database cannot be reached. */
let down = false;

type Query = { query: string; params: unknown[] };
/** What Neon's HTTP endpoint answers, from PGlite: every value as text, with its type. */
async function answer(_url: string, init: { body: string }) {
  if (down) throw new Error("connection refused");
  const { query, params } = JSON.parse(init.body) as Query;
  try {
    const text = (v: string) => v;
    const parsers = Object.fromEntries([16, 20, 23, 25, 1184, 3802].map((oid) => [oid, text]));
    const r = await pg.query<unknown[]>(query, params, { rowMode: "array", parsers });
    return Response.json({ fields: r.fields, rows: r.rows, command: "", rowCount: r.rows.length, rowAsArray: true });
  } catch (error) {
    const { message, code } = error as { message: string; code?: string };
    return Response.json({ message, code }, { status: 400 });
  }
}

const server = { orders, profiles };

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  pg = new PGlite();
  neonConfig.fetchFunction = answer;
});
test.afterAll(() => pg.close());

const buy = async (email: string, visitor = "visitor") => {
  const order = server.orders.parseOrder({ name: "Alex", email, consent: true, lines: [{ productId: "sessions-01", qty: 2 }] })!;
  return server.orders.storeOrder(order.input, order.lines, order.items, order.total, visitor);
};
const signIn = async (email: string, claims: string[] = []) => {
  const issued = await server.profiles.issueCode(email, `ip-${email}`, claims);
  if (!issued || issued === "limited") return null;
  return server.profiles.redeem({ email, code: issued.code });
};
const row = async (number: string) => (await pg.query<{ name: string; email: string; profile_id: number | null; total: number }>("SELECT name, email, profile_id, total FROM orders WHERE number = $1", [number])).rows[0];

test("a failed connection does not turn away the orders after it", async () => {
  down = true;
  await expect(server.orders.overLimit("visitor")).rejects.toThrow();
  down = false;
  expect(await server.orders.overLimit("visitor")).toBe(false);
});

test("an order takes its prices from the catalogue", async () => {
  const body = { name: "Alex", email: "a@example.com", consent: true, lines: [{ productId: "sessions-01", qty: 2, price: 1 }] };
  expect(server.orders.parseOrder(body)!.total).toBe(50);
  expect(server.orders.parseOrder({ ...body, consent: false })).toBeNull();
  expect(server.orders.parseOrder({ ...body, lines: [{ productId: "sessions-01", qty: -1 }] })).toBeNull();
  expect(server.orders.parseOrder({ ...body, lines: [{ productId: "nothing", qty: 1 }] })).toBeNull();
});

test("the claim key makes an order yours; its receipt number does not", async () => {
  const { number, claim } = await buy("typed-anything@example.com");
  // What a stranger could guess.
  expect(server.profiles.cleanClaims([number])).toEqual([]);
  expect(await signIn("stranger@example.com", ["x".repeat(32)])).toBeNull();
  const me = await signIn("me@example.com", server.profiles.cleanClaims([claim]));
  expect(me).not.toBeNull();
  expect((await server.profiles.ordersFor("me@example.com")).map((o) => o.number)).toEqual([number]);
  // And only once.
  expect(await signIn("late@example.com", [claim])).toBeNull();
});

test("a sign-in code works once, and stops after too many wrong tries", async () => {
  await buy("codes@example.com");
  const first = await server.profiles.issueCode("codes@example.com", "ip-codes");
  if (!first || first === "limited") throw new Error("no code");
  expect(await server.profiles.redeem({ email: "codes@example.com", code: first.code })).not.toBeNull();
  expect(await server.profiles.redeem({ email: "codes@example.com", code: first.code })).toBeNull();
  const second = await server.profiles.issueCode("codes@example.com", "ip-codes");
  if (!second || second === "limited") throw new Error("no code");
  const wrong = second.code === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++) expect(await server.profiles.redeem({ email: "codes@example.com", code: wrong })).toBeNull();
  expect(await server.profiles.redeem({ email: "codes@example.com", code: second.code })).toBeNull();
});

test("deleting a profile erases its name and email from its orders, and from nobody else's", async () => {
  const mine = await buy("gone@example.com");
  const other = await buy("stays@example.com");
  const me = (await signIn("gone@example.com"))!;
  expect(await server.profiles.deleteProfile(me.session)).toBe(true);
  expect(await row(mine.number)).toMatchObject({ name: "", email: "", profile_id: null, total: 50 });
  expect(await row(other.number)).toMatchObject({ name: "Alex", email: "stays@example.com" });
  expect(await server.profiles.profileFor(me.session)).toBeNull();
});

test("a year on, an order forgets its buyer but stays on their profile", async () => {
  const old = await buy("old@example.com");
  const recent = await buy("recent@example.com");
  await signIn("old@example.com");
  await pg.query("UPDATE orders SET created_at = now() - interval '13 months' WHERE number = $1", [old.number]);
  await server.orders.forgetOldBuyers();
  expect(await row(old.number)).toMatchObject({ name: "", email: "" });
  expect(await row(recent.number)).toMatchObject({ name: "Alex", email: "recent@example.com" });
  expect((await server.profiles.ordersFor("old@example.com")).map((o) => o.number)).toEqual([old.number]);
});

test("one visitor can only place so many orders an hour", async () => {
  for (let i = 0; i < 5; i++) await buy("many@example.com", "keen");
  expect(await server.orders.overLimit("keen")).toBe(true);
  expect(await server.orders.overLimit("someone-else")).toBe(false);
});
