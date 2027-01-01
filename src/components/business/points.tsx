import { CalendarCheck, Camera, Clock } from "lucide-react";
import "./points.css";

const points = [
  {
    Icon: Camera,
    tone: "tone-orange",
    text: "Show your best photos and describe your activities.",
  },
  { Icon: Clock, tone: "tone-blue", text: "Keep your hours, prices and contact details right." },
  {
    Icon: CalendarCheck,
    tone: "tone-green",
    text: "Take bookings online. People pay at your place.",
  },
];
// What a business gets.
export function BusinessPoints() {
  return (
    <ul className="business-points">
      {points.map(({ Icon, tone, text }) => (
        <li key={text} className={tone}>
          <Icon size={24} aria-hidden="true" /> {text}
        </li>
      ))}
    </ul>
  );
}
