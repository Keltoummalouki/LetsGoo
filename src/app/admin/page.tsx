import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminHome } from "@/components/admin/admin-home";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { requireAdminPage } from "@/server/page-access";
import "./dashboard.css";

export const metadata: Metadata = { title: "Dashboard — LetsGoo", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default async function AdminPage({ searchParams }: Props) {
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([name, value]) =>
      [value ?? []].flat().map((one) => [name, one]),
    ),
  ).toString();
  await requireAdminPage(`/admin${query && `?${query}`}`);
  return (
    <Suspense fallback={<LoadingSkeleton label="Loading dashboard" />}>
      <AdminHome />
    </Suspense>
  );
}
