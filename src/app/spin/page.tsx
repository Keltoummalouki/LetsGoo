import type { Metadata } from "next";
import { SpinView } from "@/components/spin-view";
import "../choose.css";
import "../spin.css";
export const metadata: Metadata = {
  title: "Spin the wheel — LetsGoo",
  description: "Can’t decide where to go? Spin the wheel and get a random place.",
};
export default function SpinPage() {
  return (
    <main id="main" className="page spin-page">
      <SpinView />
    </main>
  );
}
