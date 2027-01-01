import { Crown } from "lucide-react";

// Sits on a photo. Visitors can tell from it that the business pays.
export function PremiumTag() {
  return (
    <span className="sample-tag premium-tag">
      <Crown size={13} aria-hidden="true" /> Premium
    </span>
  );
}
