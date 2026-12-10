import { BookingBrand, BookingStatus } from "@/types/booking";

export function generateBookingReference(
  brand: BookingBrand,
  isoDate: string
): string {
  const prefix = brand === "Energy Voice" ? "EV" : "EFWD";
  const compactDate = isoDate.replace(/-/g, "");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  const randomBytes = crypto.getRandomValues(new Uint8Array(4));
  for (let i = 0; i < 4; i++) {
    suffix += chars[randomBytes[i] % chars.length];
  }
  return `${prefix}-${compactDate}-${suffix}`;
}

export function getStatusMeta(status: BookingStatus): {
  label: string;
  symbol: string;
  bgVar: string;
  borderVar: string;
  textVar: string;
} {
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
        bgVar: "var(--status-amended-bg)",
        borderVar: "var(--status-amended-border)",
        textVar: "var(--status-amended-text)",
      };
    case "Rejected":
      return {
        label: "Rejected",
        symbol: "✕",
        bgVar: "var(--status-rejected-bg)",
        borderVar: "var(--status-rejected-border)",
        textVar: "var(--status-rejected-text)",
      };
    case "Pending":
    default:
      return {
        label: "Pending",
        symbol: "◷",
        bgVar: "var(--status-pending-bg)",
        borderVar: "var(--status-pending-border)",
        textVar: "var(--status-pending-text)",
      };
  }
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
