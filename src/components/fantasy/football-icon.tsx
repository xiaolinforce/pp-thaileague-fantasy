import { createLucideIcon } from "lucide-react";

/**
 * Association-football ball in Lucide's 24px stroke style. Lucide ships no
 * football glyph, so this keeps the same sizing, stroke, and className props
 * as the library icons it sits beside.
 */
export const FootballIcon = createLucideIcon("football", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "football-outline" }],
  [
    "path",
    {
      d: "M12 8l3.8 2.76-1.45 4.48h-4.7L8.2 10.76Z",
      fill: "currentColor",
      key: "football-patch",
    },
  ],
  [
    "path",
    {
      d: "M12 8V2M15.8 10.76l5.7-1.85M14.35 15.24l3.53 4.85M9.65 15.24l-3.53 4.85M8.2 10.76 2.5 8.91",
      key: "football-seams",
    },
  ],
]);
