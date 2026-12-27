import {
  Dumbbell,
  Gamepad2,
  Landmark,
  Shapes,
  ShoppingBag,
  Sparkle,
  TreePine,
  type LucideIcon,
} from "lucide-react";

type Style = { Icon: LucideIcon; tone: string; short?: string };
const styles: Record<string, Style> = {
  Entertainment: { Icon: Gamepad2, tone: "pink", short: "Fun" },
  Outdoors: { Icon: TreePine, tone: "green" },
  "Sports & activities": { Icon: Dumbbell, tone: "blue", short: "Sports" },
  Culture: { Icon: Landmark, tone: "violet" },
  "Shopping & leisure": {
    Icon: ShoppingBag,
    tone: "orange",
    short: "Shopping",
  },
  "Hidden gems": { Icon: Sparkle, tone: "yellow" },
};
// Categories added later in the admin still get a presentable tile.
export const categoryStyle = (name: string): Style =>
  styles[name] ?? { Icon: Shapes, tone: "blue" };
export const categoryOrder = Object.keys(styles);
