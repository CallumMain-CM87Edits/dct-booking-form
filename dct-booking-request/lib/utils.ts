import { BookingBrand, BookingStatus } from "@/types/booking";

export function generateBookingReference(
  brand: BookingBrand | string,
  isoDate?: string
): string {
  const prefix = brand === "E-FWD" ? "EFWD" : "EV";
  const cleanDate = (isoDate || new Date().toISOString().split("T")[0])
    .split("T")[0]
    .replace(/-/g, "");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join("");
  return `${prefix}-${cleanDate}-${suffix}`;
}

export function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const parts = isoDate.split("T")[0].split("-");
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function addSixMonthsIsoDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const clean = isoDate.split("T")[0];
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return clean;
  }

  const [year, month, day] = parts;
  const targetZeroMonth = month - 1 + 6;
  const targetYear = year + Math.floor(targetZeroMonth / 12);
  const targetMonth = (targetZeroMonth % 12) + 1;

  const maxDaysInTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, maxDaysInTargetMonth);

  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(
    2,
    "0"
  )}-${String(clampedDay).padStart(2, "0")}`;
}

export function getStatusMeta(status: BookingStatus | string) {
  switch (status) {
    case "Approved":
      return {
        label: "Approved",
        symbol: "✓",
        bgVar: "var(--status-approved-bg)",
        borderVar: "var(--status-approved-border)",
        textVar: "var(--status-approved-text)",
      };
    case "Amended":
      return {
        label: "Amended",
        symbol: "✎",
        bgVar: "var(--status-amended-bg, #eff6ff)",
        borderVar: "var(--status-amended-border, #93c5fd)",
        textVar: "var(--status-amended-text, #1d4ed8)",
      };
    case "Postponed":
      return {
        label: "Postponed",
        symbol: "⏸",
        bgVar: "#f3e8ff",
        borderVar: "#d8b4fe",
        textVar: "#6b21a8",
      };
    case "Rejected":
      return {
        label: "Cancelled / Rejected",
        symbol: "✕",
        bgVar: "var(--status-rejected-bg)",
        borderVar: "var(--status-rejected-border)",
        textVar: "var(--status-rejected-text)",
      };
    case "Pending":
    default:
      return {
        label: "Pending",
        symbol: "●",
        bgVar: "var(--status-pending-bg, #fef3c7)",
        borderVar: "var(--status-pending-border, #fcd34d)",
        textVar: "var(--status-pending-text, #b45309)",
      };
  }
}
