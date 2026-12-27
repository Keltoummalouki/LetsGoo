import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, MapPin, Wallet } from "lucide-react";
export const metadata: Metadata = {
  title: "About — LetsGoo",
  description:
    "LetsGoo helps you discover places, find experiences and make plans in Casablanca.",
};
const points = [
  {
    Icon: MapPin,
    tone: "green",
    title: "Find somewhere good",
    text: "Search by neighborhood, category, budget and who’s coming along.",
  },
  {
    Icon: Wallet,
    tone: "orange",
    title: "Know before you go",
    text: "Prices, opening hours, transport and parking sit on every place page.",
  },
  {
    Icon: BadgeCheck,
    tone: "violet",
    title: "See what’s confirmed",
    text: "Each place shows when its details were last reviewed, or that they haven’t been yet.",
  },
];
export default function AboutPage() {
  return (
    <main id="main" className="page about-page">
      <h1>Discover places. Make plans.</h1>
      <p className="page-intro">
        LetsGoo brings Casablanca’s places, activities and deals together, so
        choosing an outing takes less searching and leaves more time for
        exploring.
      </p>
      <ul className="about-points">
        {points.map(({ Icon, tone, title, text }) => (
          <li key={title} className={`tone-${tone}`}>
            <Icon size={28} aria-hidden="true" />
            <h2>{title}</h2>
            <p>{text}</p>
          </li>
        ))}
      </ul>
      <Link className="button button-primary" href="/explore">
        Explore places <ArrowRight size={18} aria-hidden="true" />
      </Link>
    </main>
  );
}
