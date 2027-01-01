import {
  Bike,
  Camera,
  Clapperboard,
  Coffee,
  Footprints,
  Gamepad2,
  Landmark,
  Mountain,
  Palette,
  ShoppingBag,
  TreePine,
  Utensils,
  Waves,
  BookOpen,
} from "lucide-react";
import type { ComponentType } from "react";
import { categoryStyle } from "./category-icon";

// Lucide has no bowling pin or billiard ball, so these two are drawn here.
function BowlingPin({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2c-1.7 0-2.8 1.3-2.8 3 0 2.2.9 3 .5 5.2C9.3 12.2 7.5 13.5 7.5 16.5c0 2.2.8 4 1.7 5.5h5.6c.9-1.5 1.7-3.3 1.7-5.5 0-3-1.8-4.3-2.2-6.3-.4-2.2.5-3 .5-5.2 0-1.7-1.1-3-2.8-3Z" />
      <path d="M9.8 7.5h4.4M9.7 10.2h4.6" />
    </svg>
  );
}
function EightBall({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <circle cx="12" cy="10.5" r="5.5" fill="var(--surface)" />
      <g fill="none" stroke="currentColor" strokeWidth={1.3}>
        <circle cx="12" cy="8.9" r="1.45" />
        <circle cx="12" cy="12" r="1.75" />
      </g>
    </svg>
  );
}
const matches: [RegExp, ComponentType<{ size: number }>, string][] = [
  [/bowling/i, BowlingPin, "rose"],
  [/billiard|pool table|snooker/i, EightBall, "ink"],
  [/arcade|game|console|vr\b/i, Gamepad2, "violet"],
  [/photo/i, Camera, "blue"],
  [/\b(walk|jog|run|hik)/i, Footprints, "green"],
  [/\b(climb|boulder)/i, Mountain, "orange"],
  [/bike|cycl/i, Bike, "blue"],
  [/swim|surf|beach|sunset/i, Waves, "blue"],
  [/coffee|café|cafe/i, Coffee, "orange"],
  [/\b(food|eat|restaurant|picnic)/i, Utensils, "orange"],
  [/\b(read|book)/i, BookOpen, "violet"],
  [/film|movie|cinema/i, Clapperboard, "rose"],
  [/\b(craft|art|exhibit|workshop)/i, Palette, "pink"],
  [/tour|architect|museum|histor/i, Landmark, "violet"],
  [/\b(shop|market)/i, ShoppingBag, "orange"],
  [/garden|nature|playground|park/i, TreePine, "green"],
];
export function ActivityIcon({ activity, category }: { activity: string; category: string }) {
  const match = matches.find(([pattern]) => pattern.test(activity));
  const { Icon, tone } = match ? { Icon: match[1], tone: match[2] } : categoryStyle(category);
  return (
    <span className={`activity-icon tone-${tone}`} aria-hidden="true">
      <Icon size={24} />
    </span>
  );
}
