import { must, server } from "./data";

// Clears what earlier runs left in the local database, and nothing else.
export default async function setup() {
  const db = server();
  await must(db.from("places").delete().like("slug", "e2e-%"));
  await must(db.from("neighborhoods").delete().like("city", "E2E %"));
  await must(db.from("cities").delete().like("name", "E2E %"));
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  await Promise.all(
    data.users
      .filter((user) => user.email?.endsWith("@e2e.test"))
      .map((user) => db.auth.admin.deleteUser(user.id)),
  );
  await must(db.from("cities").upsert({ name: "Rabat" }));
  await must(
    db.from("neighborhoods").upsert(
      [
        { city: "Rabat", name: "Agdal" },
        { city: "Rabat", name: "City center" },
      ],
      { onConflict: "city,name" },
    ),
  );
}
