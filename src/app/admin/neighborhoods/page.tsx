import { redirect } from "next/navigation";
// Neighborhoods now live with cities under Locations.
export default function Neighborhoods() {
  redirect("/admin?section=locations");
}
