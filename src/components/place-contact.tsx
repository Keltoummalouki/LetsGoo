import { ExternalLink, Mail } from "lucide-react";
import { networks, socialLink, type Network, type Visit } from "@/lib/visit";
import "./place-contact.css";

// The email address and social pages of a place, as links.
export function PlaceContact({ visit }: { visit: Visit }) {
  const pages = (Object.keys(networks) as Network[]).flatMap((network) => {
    const href = socialLink(network, visit.social?.[network] ?? "");
    return href ? [{ label: networks[network].label, href }] : [];
  });
  if (!visit.email && !pages.length) return null;
  return (
    <ul className="place-contact">
      {visit.email && (
        <li>
          <a href={`mailto:${visit.email}`}>
            <Mail size={17} aria-hidden="true" /> {visit.email}
          </a>
        </li>
      )}
      {pages.map(({ label, href }) => (
        <li key={label}>
          <a href={href} target="_blank" rel="noreferrer">
            {label} <ExternalLink size={15} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}
