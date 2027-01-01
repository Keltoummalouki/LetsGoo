import { dayText } from "@/lib/booking";
import { isPremium } from "@/lib/business";
import { Status } from "./admin/parts";

// The same words for the business and for our team.
export function PremiumStatus({ until }: { until: string | null }) {
  if (isPremium(until)) return <Status tone="on">Premium until {dayText(until)}</Status>;
  return <Status tone="off">{until ? `Premium ended on ${dayText(until)}` : "Not premium"}</Status>;
}
