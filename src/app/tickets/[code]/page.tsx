import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TicketView } from "@/components/ticket-view";
import { readCode } from "@/lib/ticket";

export const metadata: Metadata = {
  title: "Your ticket — LetsGoo",
  robots: { index: false, follow: false },
};

export default async function TicketPage({ params }: { params: Promise<{ code: string }> }) {
  const code = readCode((await params).code);
  if (!code) notFound();
  return <TicketView code={code} />;
}
