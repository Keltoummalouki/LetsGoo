import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function SectionHeading({
  id,
  title,
  href,
}: {
  id: string;
  title: string;
  href: string;
}) {
  return (
    <div className="section-heading">
      <h2 id={id}>{title}</h2>
      <Link href={href} aria-label={`See all: ${title}`}>
        See all <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
