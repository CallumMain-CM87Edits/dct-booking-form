import { BookingBrand, BookingStatus } from "@/types/booking";

export function generateBookingReference(
  brand: BookingBrand | string,
  isoDate?: string
): string {
  const prefix =
    brand === "E-FWD"
      ? "EFWD"
      : brand === "Bunkered"
      ? "BUNK"
      : brand === "Scots Mag"
      ? "SM"
      : "EV";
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
    case "Awaiting Assets":
      return {
        label: "Awaiting Assets",
        symbol: "",
        bgVar: "#fff7ed",
        borderVar: "#fb923c",
        textVar: "#9a3412",
      };
    case "Assets in Review":
      return {
        label: "Assets in Review",
        symbol: "",
        bgVar: "#eff6ff",
        borderVar: "#60a5fa",
        textVar: "#1e40af",
      };
    case "Event Complete":
      return {
        label: "Event Complete",
        symbol: "",
        bgVar: "var(--status-approved-bg)",
        borderVar: "var(--status-approved-border)",
        textVar: "var(--status-approved-text)",
      };
    case "Approved":
      return {
        label: "Approved",
        symbol: "",
        bgVar: "var(--status-approved-bg)",
        borderVar: "var(--status-approved-border)",
        textVar: "var(--status-approved-text)",
      };
    case "Amended":
      return {
        label: "Amended",
        symbol: "",
        bgVar: "var(--status-amended-bg, #eff6ff)",
        borderVar: "var(--status-amended-border, #93c5fd)",
        textVar: "var(--status-amended-text, #1d4ed8)",
      };
    case "Postponed":
      return {
        label: "Postponed",
        symbol: "",
        bgVar: "#f3e8ff",
        borderVar: "#d8b4fe",
        textVar: "#6b21a8",
      };
    case "Rejected":
      return {
        label: "Cancelled / Rejected",
        symbol: "",
        bgVar: "var(--status-rejected-bg)",
        borderVar: "var(--status-rejected-border)",
        textVar: "var(--status-rejected-text)",
      };
    case "Pending":
    default:
      return {
        label: "Pending",
        symbol: "",
        bgVar: "var(--status-pending-bg, #fef3c7)",
        borderVar: "var(--status-pending-border, #fcd34d)",
        textVar: "var(--status-pending-text, #b45309)",
      };
  }
}

export type BookingLifecycleCategory =
  | "Upcoming"
  | "Awaiting Assets"
  | "Assets in Review"
  | "Event Complete"
  | "Pending"
  | "Amended"
  | "Postponed"
  | "Rejected";

function getUkOffsetMinutesAtUtc(utcCandidateMs: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(utcCandidateMs));
  const tzPart = parts.find((p) => p.type === "timeZoneName")?.value || "GMT";
  const match = tzPart.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/i);
  if (!match) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  const hrs = Number(match[2] || 0);
  const mins = Number(match[3] || 0);
  return sign * (hrs * 60 + mins);
}

function getEventReferenceEndMs(dateStr?: string | null, endDateStr?: string | null, timeRange?: string | null): number | null {
  const isoDay = (endDateStr || dateStr || "").split("T")[0].trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay)) return null;
  const [y, m, d] = isoDay.split("-").map(Number);

  let endHour = 17;
  let endMin = 0;
  if (timeRange) {
    const normalizedRange = timeRange.replace(/[–—]/g, "-");
    const parts = normalizedRange.split("-");
    const right = (parts.length > 1 ? parts[1] : parts[0])?.trim() || "";
    const tm = right.match(/^(\d{1,2}):(\d{2})$/);
    if (tm) {
      endHour = Math.min(23, Math.max(0, Number(tm[1])));
      endMin = Math.min(59, Math.max(0, Number(tm[2])));
    }
  }

  // Interpret event date & time in UK local time (Europe/London)
  const naiveUtcMs = Date.UTC(y, m - 1, d, endHour, endMin, 0, 0);
  const offsetMin = getUkOffsetMinutesAtUtc(naiveUtcMs);
  return naiveUtcMs - offsetMin * 60 * 1000;
}

export function isPastEventBy24Hours(
  params: { date?: string | null; endDate?: string | null; timeRange?: string | null },
  nowMs: number = Date.now()
): boolean {
  const effectiveEndDay = (params.endDate || params.date || "").split("T")[0].trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(effectiveEndDay)) {
    const todayUk = getUkTodayIsoDate(nowMs);
    if (effectiveEndDay >= todayUk) {
      return false;
    }
  }

  const endMs = getEventReferenceEndMs(params.date, params.endDate, params.timeRange);
  if (endMs === null) return false;
  const twentyFourHoursMs = 24 * 60 * 60 * 1000;
  return nowMs >= endMs + twentyFourHoursMs;
}

export function getEffectiveBookingCategory(
  booking: {
    status: string;
    date?: string | null;
    endDate?: string | null;
    timeRange?: string | null;
    frameioUrl?: string | null;
    frameioApproved?: boolean;
  },
  nowMs: number = Date.now()
): BookingLifecycleCategory {
  if (booking.status === "Rejected") return "Rejected";
  if (booking.status === "Postponed") return "Postponed";

  const hasFrameio = Boolean((booking.frameioUrl || "").trim());
  const isApprovedComplete =
    Boolean(booking.frameioApproved) || booking.status === "Event Complete";

  if (isApprovedComplete) {
    return "Event Complete";
  }

  if (hasFrameio) {
    return "Assets in Review";
  }

  if (isPastEventBy24Hours(booking, nowMs)) {
    return "Awaiting Assets";
  }

  if (booking.status === "Pending" || booking.status === "Amended") {
    return booking.status;
  }

  return "Upcoming";
}

export function getFirstMondayOfNextMonthIsoDate(isoDate?: string | null): string {
  if (!isoDate) return "";
  const clean = isoDate.split("T")[0].trim();
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return clean;
  }

  const [year, month] = parts;
  // Next month (0-indexed month + 1)
  const nextMonthZeroIdx = month; // since `month` is 1..12, `month` in 0-indexed Date.UTC is next month
  const firstOfNextMonth = new Date(Date.UTC(year, nextMonthZeroIdx, 1));
  const utcDayOfWeek = firstOfNextMonth.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysUntilMonday = (1 - utcDayOfWeek + 7) % 7;
  const firstMonday = new Date(
    Date.UTC(
      firstOfNextMonth.getUTCFullYear(),
      firstOfNextMonth.getUTCMonth(),
      1 + daysUntilMonday
    )
  );

  return `${String(firstMonday.getUTCFullYear()).padStart(4, "0")}-${String(
    firstMonday.getUTCMonth() + 1
  ).padStart(2, "0")}-${String(firstMonday.getUTCDate()).padStart(2, "0")}`;
}

export function getUkTodayIsoDate(nowMs: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(nowMs));
}

export function isUpcomingOrTodayEvent(
  booking: {
    status: string;
    date?: string | null;
    endDate?: string | null;
    timeRange?: string | null;
    frameioUrl?: string | null;
    frameioApproved?: boolean;
  },
  nowMs: number = Date.now()
): boolean {
  if (booking.status === "Rejected" || booking.status === "Postponed") {
    return false;
  }
  if (booking.frameioApproved || booking.status === "Event Complete") {
    return false;
  }
  if ((booking.frameioUrl || "").trim()) {
    return false;
  }

  const todayUkIso = getUkTodayIsoDate(nowMs);
  const effectiveEndDay = (booking.endDate || booking.date || "").split("T")[0].trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(effectiveEndDay)) {
    // Include any event whose end day is today or in the future, as long as it hasn't passed 24h post-event
    if (effectiveEndDay >= todayUkIso) {
      return !isPastEventBy24Hours(booking, nowMs);
    }
  }

  return !isPastEventBy24Hours(booking, nowMs);
}
