export const BOOKING_STATUSES = [
  "Pending",
  "Approved",
  "Amended",
  "Postponed",
  "Rejected",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
