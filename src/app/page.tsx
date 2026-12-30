import { HomeView } from "@/components/home-view";
import { firstHome } from "@/lib/first-paint";

export default async function Home() {
  return <HomeView first={await firstHome()} />;
}
