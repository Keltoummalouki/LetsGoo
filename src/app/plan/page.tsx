import type { Metadata } from "next";
import { connection } from "next/server";
import { PlanView } from "@/components/plan-view";
import "../choose.css";
export const metadata: Metadata = {
  title: "Plan an outing — LetsGoo",
  description:
    "Say who is going, your budget and what you feel like, and get the three places that fit best.",
};
export default async function PlanPage() {
  // The answers are in the address, so the server needs the request to show them.
  await connection();
  return (
    <main id="main" className="page plan-page">
      <PlanView />
    </main>
  );
}
