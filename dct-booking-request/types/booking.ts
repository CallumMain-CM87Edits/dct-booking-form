import { z } from "zod";

export const CLASSIFICATIONS = ["Editorial", "Commercial"] as const;
export const BRANDS = ["Energy Voice", "E-FWD"] as const;
export const BOOKING_TYPES = [
  "Record and Edit",
  "Record Only",
  "Edit Only",
] as const;

export const EFWD_FORMATS = [
  "Big Step FWD",
  "FWD Thinking",
  "Mega Moment",
  "Cinematic Adverts",
  "Show Floor Record",
  "Editorial",
] as const;

export const LOCATION_MODES = ["Online Only", "Physical Location"] as const;
export const BOOKING_STATUSES = [
  "Pending",
  "Approved",
  "Rejected",
  "Amended",
] as const;

export type Classification = (typeof CLASSIFICATIONS)[number];
export type Brand = (typeof BRANDS)[number];
export type BookingType = (typeof BOOKING_TYPES)[number];
export type EfwdFormat = (typeof EFWD_FORMATS)[number];
export type LocationMode = (typeof LOCATION_MODES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface AssignedStaffMember {
  id: string;
  name: string;
  email: string;
}

const optionalUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    "Please enter a valid URL starting with http:// or https://"
  )
  .optional()
  .or(z.literal(""));

export const bookingFormSchema = z
  .object({
    classification: z.enum(CLASSIFICATIONS, {
      required_error: "Please select Editorial or Commercial.",
    }),
    requesterName: z
      .string()
      .min(2, "Requester name must be at least 2 characters.")
      .max(100, "Requester name cannot exceed 100 characters."),
    requesterEmail: z
      .string()
      .email("Please enter a valid company email address."),
    brand: z.enum(BRANDS, {
      required_error: "Please select Energy Voice or E-FWD.",
    }),
    efwdFormat: z.string().optional(),
    bookingType: z.enum(BOOKING_TYPES, {
      required_error: "Please select a booking type.",
    }),
    bookingDetails: z
      .string()
      .min(10, "Please provide full booking details (at least 10 characters).")
      .max(2000, "Booking details cannot exceed 2000 characters."),
    deliverables: z
      .string()
      .max(3000, "Deliverables cannot exceed 3000 characters.")
      .optional(),
    date: z.string().min(1, "Please select a start date."),
    endDate: z.string().min(1, "Please select an end date."),
    startTime: z.string().min(1, "Please select a start time."),
    endTime: z.string().min(1, "Please select an end time."),
    locationMode: z.enum(LOCATION_MODES, {
      required_error: "Please select a location arrangement.",
    }),
    locationAddress: z.string().optional(),
    locationLatitude: z.number().optional(),
    locationLongitude: z.number().optional(),
    photographerRequired: z.boolean().default(false),
    additionalStaff: z.array(z.string()).default([]),
    staffMasterUrl: optionalUrlSchema,
    meetingTranscriptUrl: optionalUrlSchema,
    meetingNotes: z
      .string()
      .max(15000, "Meeting notes/transcript cannot exceed 15,000 characters.")
      .optional(),
    notes: z.string().max(1500, "Notes cannot exceed 1500 characters.").optional(),
  })
  .superRefine((data, ctx) => {
    if (data.brand === "E-FWD") {
      if (
        !data.efwdFormat ||
        !(EFWD_FORMATS as readonly string[]).includes(data.efwdFormat)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please select an E-FWD format.",
          path: ["efwdFormat"],
        });
      }
    }

    if (data.endDate < data.date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date cannot be earlier than start date.",
        path: ["endDate"],
      });
    }

    if (data.startTime && data.endTime && data.startTime >= data.endTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End time must be after start time.",
        path: ["endTime"],
      });
    }

    if (data.locationMode === "Physical Location") {
      if (!data.locationAddress || data.locationAddress.trim().length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Please enter or select a physical shoot address.",
          path: ["locationAddress"],
        });
      }
    }
  });

export type BookingFormValues = z.infer<typeof bookingFormSchema>;

export interface BookingSubmissionResult {
  id: string;
  reference: string;
  status: BookingStatus;
  classification: Classification;
  requesterName: string;
  requesterEmail: string;
  brand: Brand;
  efwdFormat?: string;
  bookingType: string;
  bookingDetails: string;
  deliverables?: string;
  date: string;
  endDate: string;
  timeRange: string;
  locationMode: LocationMode;
  locationAddress?: string;
  photographerRequired: boolean;
  additionalStaff: string[];
  assignedStaff: AssignedStaffMember[];
  staffMasterUrl?: string;
  meetingTranscriptUrl?: string;
  meetingNotes?: string;
  frameioUrl?: string;
  sharepointUrl?: string;
  notes?: string;
  adminNotes?: string;
  createdByEmail?: string;
  submittedAt: string;
}
