import Image from "next/image";
import { Heart } from "lucide-react";
import { Sparks } from "./sparks";

const shortlist = [
  {
    src: "/images/places/cinema-rialto-1.webp",
    name: "Cinéma Rialto",
    alt: "The white Art Deco tower of Cinéma Rialto with its red lettering",
    sizes: "(min-width: 768px) 440px, 1px",
  },
  {
    src: "/images/places/plage-lalla-meryem-2.webp",
    name: "Aïn Diab",
    alt: "A row of palm trees against the evening sky on the Aïn Diab seafront",
    sizes: "(min-width: 1024px) 290px, 1px",
  },
  {
    src: "/images/places/quartier-habous-3.webp",
    name: "Habous Quarter",
    alt: "A pale blue wall with a carved window and an arched door in Habous",
    sizes: "(min-width: 1024px) 290px, 1px",
  },
];
// The photos only appear on tablets and wider. Phones go straight to the form.
export function AccountIntro() {
  return (
    <div className="account-intro">
      <h1>
        A little more
        <br />
        to <span className="account-forward">look forward to.</span>
        <Sparks />
      </h1>
      <p className="page-intro">
        Save the places you love. <br />
        Share what’s worth knowing.
      </p>
      <div className="shortlist">
        {shortlist.map(({ src, name, alt, sizes }, i) => (
          <figure key={src}>
            <Image
              src={src}
              alt={alt}
              fill
              sizes={sizes}
              loading={i ? "lazy" : "eager"}
            />
            <figcaption>
              <Heart size={15} fill="currentColor" aria-hidden="true" />
              {name}
            </figcaption>
          </figure>
        ))}
        <small>
          Photos: Bertrand Soubeyrand, Patrick Nouhailler and Ahlamine (CC
          BY-SA), via Wikimedia Commons.
        </small>
      </div>
    </div>
  );
}
