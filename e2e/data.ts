import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import pg from "pg";

// Prepares data, and checks what was stored, without going through the site.
const pool = new pg.Pool({
  connectionString: process.env.E2E_DATABASE_URL,
  max: 3,
  allowExitOnIdle: true,
});
type Row = Record<string, unknown>;
const names = (row: Row) => Object.keys(row).map((name) => `"${name}"`);
const matching = (where: Row, from = 1) =>
  names(where)
    .map((name, i) => `${name} = $${i + from}`)
    .join(" and ");
export async function insert(table: string, ...rows: Row[]) {
  for (const row of rows)
    await pool.query(
      `insert into ${table} (${names(row)}) values (${names(row).map((_, i) => `$${i + 1}`)})`,
      Object.values(row),
    );
}
export const select = async (table: string, where: Row) =>
  (await pool.query(`select * from ${table} where ${matching(where)}`, Object.values(where))).rows;
export const remove = (table: string, where: Row) =>
  pool.query(`delete from ${table} where ${matching(where)}`, Object.values(where));
export const update = (table: string, values: Row, where: Row) =>
  pool.query(
    `update ${table} set ${names(values).map((name, i) => `${name} = $${i + 1}`)}
     where ${matching(where, names(values).length + 1)}`,
    [...Object.values(values), ...Object.values(where)],
  );

export const password = "a-long-test-password";
const hashed = hashPassword(password);
export type Member = { id: string; email: string };
export async function member({ admin = false } = {}): Promise<Member> {
  const id = randomUUID();
  const email = `${id}@e2e.test`;
  await insert("users", { id, email, email_verified: true, role: admin ? "admin" : "member" });
  await insert("accounts", {
    user_id: id,
    account_id: id,
    provider_id: "credential",
    password: await hashed,
  });
  return { id, email };
}
export async function newPlace(fields: Row = {}) {
  const id = randomUUID();
  const place = {
    id,
    slug: `e2e-${id}`,
    name: `E2E place ${id.slice(0, 8)}`,
    category: "Culture",
    city: "Casablanca",
    neighborhood: "Anfa",
    description: "A place made by the tests.",
    published: true,
    price: 40,
    audience: ["Friends"],
    ...fields,
  };
  await insert("places", place);
  return place;
}
// An owner with an account, and their place.
export async function newVenue(fields: Row = {}) {
  const owner = await member();
  const id = randomUUID();
  await insert("owners", { id, user_id: owner.id, name: "Bowling SARL", email: owner.email });
  return { owner, place: await newPlace({ owner_id: id, ...fields }) };
}
export const reviewText = () => `A calm afternoon, worth the trip ${randomUUID()}`;
