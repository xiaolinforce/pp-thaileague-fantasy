import Image from "next/image";
import { NEUTRAL_TEAM_COLORS } from "@/lib/competition-types";
import { ClubColor } from "./club-colors";

const dimensions = { small: 14, medium: 18, large: 24 };

export function FootballTeamMarker({
  flagCode,
  color,
  secondaryColor,
  label,
  size = "medium",
  className,
}: {
  flagCode?: string | null;
  color?: string | null;
  secondaryColor?: string | null;
  label: string;
  size?: keyof typeof dimensions;
  className?: string;
}) {
  if (flagCode) {
    const dimension = dimensions[size];
    return (
      <Image
        className={`club-color color-${size} object-contain${className ? ` ${className}` : ""}`}
        src={`/flags/${flagCode}.svg`}
        width={dimension}
        height={dimension}
        alt=""
        unoptimized
      />
    );
  }

  return (
    <ClubColor
      color={color ?? NEUTRAL_TEAM_COLORS[0]}
      secondaryColor={
        color ? (secondaryColor ?? undefined) : NEUTRAL_TEAM_COLORS[1]
      }
      label={label}
      size={size}
      className={className}
    />
  );
}
