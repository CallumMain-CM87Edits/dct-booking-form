import { z } from "zod";

export const BOOKING_BRANDS = ["Energy Voice", "E-FWD"] as const;
export const BRANDS = BOOKING_BRANDS;
export type BookingBrand = (typeof BOOKING_BRANDS)[number];

export const EFWD_FORMATS = [
  "Podcast",
  "Editorial Video",
  "Event Coverage",
  "Social / Short-Form",
  "Interview / Talking Head",
  "Commercial / Sponsored",
] as const;
export type EfwdFormat = (typeof EFWD_FORMATS)[number];

export const BOOKING_CLASSIFICATIONS = ["Editorial", "Commercial"] as const;
export const CLASSIFICATIONS = BOOKING_CLASSIFICATIONS;
export type BookingClassification = (typeof BOOKING_CLASSIFICATIONS)[number];

export const BOOKING_TYPES = [
  "Record and Edit",
  "Studio Shoot",
  "Location Shoot",
  "Remote / Teams Interview",
  "Podcast Recording",
  "Event Filming",
  "Editing / Post-Production Only",
] as const;
export type BookingType = (typeof BOOKING_TYPES)[number];

export const LOCATION_MODES = ["Physical Location", "Online Only"] as const;
export type LocationMode = (typeof LOCATION_MODES)[number];

export const BOOKING_STATUSES = [
  "Pending",
  "Approved",
  "Amended",
  "Rejected",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface AssignedStaffMember {
  id: string;
  name: string;
  email: string;
}

const optionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .refine((val) => !val || /^https?:\/\/.+/i.test(val), {
    message: "Please enter a valid URL starting with http:// or https://",
  });

export const bookingFormSchema = z
  .object({
    classification: z.enum(BOOKING_CLASSIFICATIONS, {
      required_error: "Please select Editorial or Commercial.",
    }),
    requesterName: z.string().trim().min(2, "Requester name is required."),
    requesterEmail: z
      .string()
      .trim()
      .email("Please enter a valid email address."),
    brand: z.enum(BOOKING_BRANDS, {
      required_error: "Please select a brand.",
    }),
    efwdFormat: z.union([z.enum(EFWD_FORMATS), z.literal("")]).optional(),
    bookingType: z.string().trim().min(2, "Please select a booking type."),
    bookingDetails: z
      .string()
      .trim()
      .min(10, "Please provide at least 10 characters of booking details."),
    deliverables: z.string().trim().optional(),
    date: z.string().min(1, "Start date is required."),
    endDate: z.string().optional(),
    startTime: z.string().min(1, "Start time is required."),
    endTime: z.string().min(1, "End time is required."),
    locationMode: z.enum(LOCATION_MODES),
    locationAddress: z.string().trim().optional(),
    locationLatitude: z.number().optional(),
    locationLongitude: z.number().optional(),
    photographerRequired: z.boolean().default(false),
    additionalStaff: z
      .union([z.array(z.string()), z.string().trim()])
      .optional(),
    staffMasterUrl: optionalUrlSchema,
    meetingTranscriptUrl: optionalUrlSchema,
    meetingNotes: z.string().trim().optional(),
    notes: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.locationMode === "Physical Location" &&
      (!data.locationAddress || data.locationAddress.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["locationAddress"],
        message: "Please enter the physical shoot location.",
      });
    }
    if (data.endDate && data.endDate < data.date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "End date cannot be earlier than start date.",
      });
    }
  });

export type BookingFormValues = z.infer<typeof bookingFormSchema>;

export interface BookingSubmissionResult {
  id: string;
  reference: string;
  status: BookingStatus;
  classification: BookingClassification;
  requesterName: string;
  requesterEmail: string;
  brand: BookingBrand;
  efwdFormat?: EfwdFormat | "";
  bookingType: string;
  bookingDetails: string;
  deliverables?: string;
  date: string;
  endDate: string;
  timeRange: string;
  locationMode: LocationMode;
  locationAddress?: string;
  locationLatitude?: number;
  locationLongitude?: number;
  photographerRequired: boolean;
  additionalStaff?: string[] | string;
  assignedStaff: AssignedStaffMember[];
  staffMasterUrl?: string;
  frameioUrl?: string;
  sharepointUrl?: string;
  meetingTranscriptUrl?: string;
  meetingNotes?: string;
  notes?: string;
  adminNotes?: string;
  createdByEmail?: string;
  submittedAt: string;
}
