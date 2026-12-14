import { z } from "zod";

export const BOOKING_STATUSES = [
  "Pending",
  "Approved",
  "Amended",
  "Postponed",
  "Awaiting Assets",
  "Assets in Review",
  "Event Complete",
  "Rejected",
] as const;

export const POST_EVENT_STAGES = [
  "Awaiting Assets",
  "Assets in Review",
  "Event Complete",
] as const;

export type PostEventStage = (typeof POST_EVENT_STAGES)[number];

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const CLASSIFICATIONS = ["Editorial", "Commercial"] as const;
export const BOOKING_CLASSIFICATIONS = CLASSIFICATIONS;
export type BookingClassification = (typeof CLASSIFICATIONS)[number];

export const BRANDS = [
  "Energy Voice",
  "E-FWD",
  "Bunkered",
  "Scots Mag",
] as const;
export const BOOKING_BRANDS = BRANDS;
export type BookingBrand = (typeof BRANDS)[number];

export const BOOKING_TYPES = [
  "Event Coverage",
  "Commercial / Sponsored",
  "Record and Edit",
  "Interview",
  "Editing / Post-Production Only",
  "Podcast Recording",
  "Photography Only",
  "Other",
] as const;

export type BookingType = (typeof BOOKING_TYPES)[number];

export const BUNKERED_BOOKING_TYPES = ["Podcast", "Other"] as const;
export type BunkeredBookingType = (typeof BUNKERED_BOOKING_TYPES)[number];

export const SCOTS_MAG_BOOKING_TYPES = ["Podcast", "Other"] as const;
export type ScotsMagBookingType = (typeof SCOTS_MAG_BOOKING_TYPES)[number];

export const EFWD_FORMATS = [
  "BIG STEP FWD",
  "FWD THINKING",
  "LINKEDIN CINEMATIC SHOWCASE",
  "FWD BUSINESS FILM",
  "ENERGY VOICE EVENT & TRADE SHOW VIDEO",
] as const;

export type EfwdFormat = (typeof EFWD_FORMATS)[number];

export const LOCATION_MODES = [
  "Physical Location",
  "Aberdeen Studio",
  "Dundee Studio",
  "Fleet Street",
  "Riverside/Zencastr",
] as const;
export type LocationMode = (typeof LOCATION_MODES)[number];

export const STUDIO_LOCATION_ADDRESSES: Partial<Record<LocationMode, string>> = {
  "Aberdeen Studio": "Aberdeen Journals Office, Broad Street, Aberdeen",
  "Dundee Studio": "Meadowside Office, DC Thomson, Dundee",
  "Fleet Street": "DC Thomson Fleet Street Office, London",
};

export function isRemoteLocationMode(mode?: string | null): boolean {
  return mode === "Riverside/Zencastr" || mode === "Online Only";
}

export function getDefaultAddressForLocationMode(mode?: string | null): string {
  if (!mode) return "";
  return STUDIO_LOCATION_ADDRESSES[mode as LocationMode] || "";
}

export function getBookingTypesForBrand(brand?: string | null): readonly string[] {
  if (brand === "Bunkered") return BUNKERED_BOOKING_TYPES;
  if (brand === "Scots Mag") return SCOTS_MAG_BOOKING_TYPES;
  return BOOKING_TYPES;
}

export interface AssignedStaffMember {
  id: string;
  name: string;
  email: string;
}

export const bookingFormSchema = z.object({
  companyName: z.string().optional(),
  classification: z.enum(CLASSIFICATIONS),
  requesterName: z.string().min(1, "Requester name is required"),
  requesterEmail: z.string().email("Valid email address is required"),
  brand: z.enum(BRANDS),
  efwdFormat: z.string().optional(),
  bookingType: z.string().min(1, "Booking type is required"),
  bookingDetails: z.string().min(1, "Booking details are required"),
  deliverables: z.string().optional(),
  date: z.string().min(1, "Date is required"),
  endDate: z.string().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  timeRange: z.string().optional(),
  locationMode: z.enum(LOCATION_MODES),
  locationAddress: z.string().optional(),
  locationLatitude: z.union([z.number(), z.string()]).optional(),
  locationLongitude: z.union([z.number(), z.string()]).optional(),
  photographerRequired: z.boolean().default(false),
  additionalStaff: z.union([z.string(), z.array(z.string())]).optional(),
  staffMasterUrl: z.string().optional(),
  meetingTranscriptUrl: z.string().optional(),
  meetingNotes: z.string().optional(),
  notes: z.string().optional(),
});

export type BookingFormValues = z.infer<typeof bookingFormSchema>;

export interface BookingSubmissionResult {
  id: string;
  reference: string;
  status: BookingStatus;
  companyName?: string;
  classification: BookingClassification;
  requesterName: string;
  requesterEmail: string;
  brand: BookingBrand;
  efwdFormat?: EfwdFormat | string;
  bookingType: string;
  bookingDetails: string;
  deliverables?: string;
  date: string;
  endDate: string;
  timeRange: string;
  locationMode: LocationMode | string;
  locationAddress?: string;
  locationLatitude?: number | string;
  locationLongitude?: number | string;
  photographerRequired: boolean;
  additionalStaff?: string;
  assignedStaff: AssignedStaffMember[];
  staffMasterUrl?: string;
  frameioUrl?: string;
  frameioApproved?: boolean;
  sharepointUrl?: string;
  meetingTranscriptUrl?: string;
  meetingNotes?: string;
  notes?: string;
  adminNotes?: string;
  createdByEmail?: string;
  submittedAt: string;
}

export const DIARY_EVENT_TYPES = ["Holiday", "Travel"] as const;
export type DiaryEventType = (typeof DIARY_EVENT_TYPES)[number];

export interface DiaryEventItem {
  id: string;
  title: string;
  eventType: DiaryEventType;
  startDate: string;
  endDate: string;
  notes?: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
}

export interface MemberRecord {
  id: string;
  slug: string;
  companyName: string;
  logoUrl?: string;
  websiteUrl?: string;
  sharepointUrl?: string;
  aiBlurb?: string;
  createdAt: string;
  updatedAt: string;
}
