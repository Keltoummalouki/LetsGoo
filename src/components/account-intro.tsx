import Image from "next/image";

const visitor = {
  src: "/images/places/hassan-ii-mosque-guided-tour-1.webp",
  alt: "The minaret of the Hassan II Mosque against a golden sun low over the ocean",
  position: "42% 50%",
  lines: ["A little more", "to look forward to."],
  text: "Save the places you love. Share what’s worth knowing.",
  credit: "Milamber’s portfolio (CC BY 2.0)",
};
const owner = {
  src: "/images/places/cinema-rialto-1.webp",
  alt: "The white Art Deco tower of Cinéma Rialto with its red lettering",
  position: "50% 50%",
  lines: ["Run a place?", "Show it off."],
  text: "Your photos, hours and bookings on one page, for people looking for their next outing.",
  credit: "Bertrand Soubeyrand (CC BY-SA 4.0)",
};
// Only on wide screens. Everyone else goes straight to the form.
export function AccountIntro({ business }: { business: boolean }) {
  const { src, alt, position, lines, text, credit } = business ? owner : visitor;
  return (
    <aside className="account-photo">
      <Image
        key={src}
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 1440px) 700px, (min-width: 960px) 50vw, 1px"
        loading="eager"
        style={{ objectPosition: position }}
      />
      <div className="account-photo-text">
        <p className="account-photo-title">
          {lines[0]}
          <br />
          {lines[1]}
        </p>
        <p>{text}</p>
        <small>Photo: {credit}, via Wikimedia Commons.</small>
      </div>
    </aside>
  );
}
