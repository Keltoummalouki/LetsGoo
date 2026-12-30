import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const password = "a-long-test-password";
export const visitor = () =>
  createClient(process.env.E2E_URL!, process.env.E2E_KEY!, options);
// Skips the row policies, to prepare data and to check what was stored.
export const server = () =>
  createClient(process.env.E2E_URL!, process.env.E2E_SECRET!, options);

export type Member = { id: string; email: string; client: SupabaseClient };
export async function member({ admin = false } = {}): Promise<Member> {
  const email = `${crypto.randomUUID()}@e2e.test`;
  const db = server();
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  if (admin) await must(db.from("admins").insert({ user_id: data.user.id }));
  const client = visitor();
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, email, client };
}
export async function must<T>(
  reply: PromiseLike<{ data: T; error: { message: string } | null }>,
) {
  const { data, error } = await reply;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}
export async function newPlace(fields: Record<string, unknown> = {}) {
  const id = crypto.randomUUID();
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
  await must(server().from("places").insert(place));
  return place;
}
export const reviewText = () => `A calm afternoon, worth the trip ${crypto.randomUUID()}`;
