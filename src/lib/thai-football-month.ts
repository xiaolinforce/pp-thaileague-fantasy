const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const BANGKOK_TIME_ZONE = "Asia/Bangkok";

export function isThaiFootballMonth(value: unknown): value is string {
  return (
    typeof value === "string" &&
    MONTH_PATTERN.test(value) &&
    !value.startsWith("0000")
  );
}

export function currentBangkokMonth() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: BANGKOK_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
}

export function toThaiFootballMonth(year: number, month: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function adjacentThaiFootballMonth(value: string, direction: -1 | 1) {
  const [year, month] = value.split("-").map(Number);
  const index = year * 12 + month - 1 + direction;
  const candidate = toThaiFootballMonth(
    Math.floor(index / 12),
    (index % 12) + 1,
  );
  return isThaiFootballMonth(candidate) ? candidate : null;
}
