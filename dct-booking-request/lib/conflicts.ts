import { BookingSubmissionResult } from "@/types/booking";

export interface ConflictItem {
  reference: string;
  brand: string;
  bookingType: string;
  status: string;
  isApproved: boolean;
  date: string;
  endDate: string;
  timeRange: string;
  requesterName: string;
  locationLabel: string;
  matchedCrewNames: string[];
  photographerConflict: boolean;
}

export interface ConflictReport {
  hasConflicts: boolean;
  scheduleOverlaps: ConflictItem[];
  photographerConflicts: ConflictItem[];
  crewConflictsByUserId: Record<string, ConflictItem[]>;
}

function parseTimeToMinutes(rawTime?: string | null): number | null {
  if (!rawTime) return null;
  const match = rawTime.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 24 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function parseTimeRange(
  timeRange?: string | null,
  fallbackStart?: string | null,
  fallbackEnd?: string | null
): { startMin: number; endMin: number } {
  if (fallbackStart && fallbackEnd) {
    const s = parseTimeToMinutes(fallbackStart);
    const e = parseTimeToMinutes(fallbackEnd);
    if (s !== null && e !== null && e > s) {
      return { startMin: s, endMin: e };
    }
  }

  if (timeRange && timeRange.includes("-")) {
    const [left, right] = timeRange.split("-").map((part) => part.trim());
    const s = parseTimeToMinutes(left);
    const e = parseTimeToMinutes(right);
    if (s !== null && e !== null && e > s) {
      return { startMin: s, endMin: e };
    }
  }

  return { startMin: 0, endMin: 24 * 60 };
}

function normalizeIsoDate(raw?: string | null): string {
  if (!raw) return "";
  return raw.split("T")[0].trim();
}

export function detectBookingConflicts(params: {
  allBookings: BookingSubmissionResult[];
  date: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  timeRange?: string;
  photographerRequired?: boolean;
  assignedStaffIds?: string[];
  excludeReference?: string;
}): ConflictReport {
  const reqStart = normalizeIsoDate(params.date);
  const reqEnd = normalizeIsoDate(params.endDate) || reqStart;

  if (!reqStart) {
    return {
      hasConflicts: false,
      scheduleOverlaps: [],
      photographerConflicts: [],
      crewConflictsByUserId: {},
    };
  }

  const reqWindow = parseTimeRange(
    params.timeRange,
    params.startTime,
    params.endTime
  );
  const excludeLower = (params.excludeReference || "").trim().toLowerCase();
  const targetStaffIds = new Set(params.assignedStaffIds || []);

  const scheduleOverlaps: ConflictItem[] = [];
  const photographerConflicts: ConflictItem[] = [];
  const crewConflictsByUserId: Record<string, ConflictItem[]> = {};

  for (const existing of params.allBookings) {
    if (existing.status === "Rejected" || existing.status === "Postponed") {
      continue;
    }

    if (
      excludeLower &&
      (existing.reference.trim().toLowerCase() === excludeLower ||
        existing.id.trim().toLowerCase() === excludeLower)
    ) {
      continue;
    }

    const existStart = normalizeIsoDate(existing.date);
    const existEnd = normalizeIsoDate(existing.endDate) || existStart;
    if (!existStart) continue;

    const datesOverlap = reqStart <= existEnd && reqEnd >= existStart;
    if (!datesOverlap) continue;

    const existWindow = parseTimeRange(existing.timeRange);
    const timesOverlap =
      reqWindow.startMin < existWindow.endMin &&
      reqWindow.endMin > existWindow.startMin;
    if (!timesOverlap) continue;

    const matchedCrew = (existing.assignedStaff || []).filter((member) =>
      targetStaffIds.has(member.id)
    );

    const photoOverlap = Boolean(
      params.photographerRequired && existing.photographerRequired
    );

    const item: ConflictItem = {
      reference: existing.reference,
      brand: existing.brand,
      bookingType: existing.bookingType,
      status: existing.status,
      isApproved: existing.status === "Approved",
      date: existStart,
      endDate: existEnd,
      timeRange: existing.timeRange || "TBC",
      requesterName: existing.requesterName,
      locationLabel:
        existing.locationMode === "Riverside/Zencastr" || existing.locationMode === "Online Only"
          ? "Riverside/Zencastr"
          : existing.locationAddress || "Physical Location",
      matchedCrewNames: matchedCrew.map((m) => m.name),
      photographerConflict: photoOverlap,
    };

    scheduleOverlaps.push(item);

    if (photoOverlap) {
      photographerConflicts.push(item);
    }

    for (const member of existing.assignedStaff || []) {
      if (!crewConflictsByUserId[member.id]) {
        crewConflictsByUserId[member.id] = [];
      }
      crewConflictsByUserId[member.id].push(item);
    }
  }

  scheduleOverlaps.sort((a, b) => Number(b.isApproved) - Number(a.isApproved));
  photographerConflicts.sort(
    (a, b) => Number(b.isApproved) - Number(a.isApproved)
  );

  const hasCrewConflictForSelected = Array.from(targetStaffIds).some(
    (id) => (crewConflictsByUserId[id] || []).length > 0
  );

  return {
    hasConflicts:
      scheduleOverlaps.length > 0 ||
      photographerConflicts.length > 0 ||
      hasCrewConflictForSelected,
    scheduleOverlaps,
    photographerConflicts,
    crewConflictsByUserId,
  };
}
