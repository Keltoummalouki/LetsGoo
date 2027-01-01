import type { Proposal } from "@/lib/business";
import { PlaceContact } from "@/components/place-contact";
import { PlaceImage } from "@/components/place-card";

// Everything a new business told us, to check before its page goes online.
export function RequestProfile({ proposal, open }: { proposal: Proposal; open: boolean }) {
  const { visit, price } = proposal;
  const photos = [proposal.image, ...(visit?.photos ?? [])].filter((src) => !!src) as string[];
  const facts = [
    ["Business phone", proposal.phone],
    ["Price", price === 0 ? "Free entry" : price ? `From ${price} MAD per person` : ""],
    ["To get in", visit?.entry?.join(", ")],
    ["Parking", proposal.parking],
    ["Opening hours", proposal.hours],
    ["Kid-friendly", proposal.kid_friendly ? "Yes" : "No"],
    ["Setting", proposal.outdoor ? "Outdoor" : "Indoor"],
    ["Facilities", visit?.facilities?.join(", ")],
  ];
  return (
    <details className="request-profile" open={open}>
      <summary>Business profile</summary>
      {photos.length > 0 && (
        <ul className="request-photos">
          {photos.map((src, i) => (
            <li key={src}>
              <a href={src} target="_blank" rel="noreferrer" aria-label={`Open photo ${i + 1}`}>
                <PlaceImage src={src} sizes="120px" />
              </a>
            </li>
          ))}
        </ul>
      )}
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "Not given"}</dd>
          </div>
        ))}
      </dl>
      {visit && <PlaceContact visit={visit} />}
    </details>
  );
}
