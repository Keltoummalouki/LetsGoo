import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminLogin } from "@/components/admin/admin-login";
import { adminPath, homeOf } from "@/lib/roles";
import { currentRole } from "@/server/page-access";
import "../../account.css";
import "./login.css";

export const metadata: Metadata = {
  title: "Administrator sign-in — LetsGoo",
  robots: { index: false },
};

type Props = { searchParams: Promise<{ next?: string | string[] }> };
export default async function AdminLoginPage({ searchParams }: Props) {
  const next = adminPath((await searchParams).next);
  const role = await currentRole({ headers: await headers() });
  if (role) redirect(role === "admin" ? next : homeOf[role]);
  return <AdminLogin next={next} />;
}
