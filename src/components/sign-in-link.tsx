"use client";
import { Suspense, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { accountHref } from "@/lib/return-path";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { section?: string };

function ReturningLink({ section, ...props }: Props) {
  const query = useSearchParams().toString();
  const from = usePathname() + (query && `?${query}`) + (section ? `#${section}` : "");
  return <Link {...props} href={accountHref(from)} />;
}
// Brings people back to the page they were on once they have signed in.
export function SignInLink({ section, ...props }: Props) {
  return (
    <Suspense fallback={<Link {...props} href="/account" />}>
      <ReturningLink {...props} section={section} />
    </Suspense>
  );
}
