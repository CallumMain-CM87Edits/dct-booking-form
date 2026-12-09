import { z } from "zod";

export const CLASSIFICATIONS = ["Editorial", "Commercial"] as const;
export const BRANDS = ["Energy Voice", "E-FWD"] as const;
export const BOOKING_TYPES = ["Record and Edit", "Record Only", "Edit Only"] as const;
export const EFWD_FORMATS = [
  "Big Step FWD",
  "FWD Thinking",
  "Mega Moment",
  "Cinematic Adverts",
  "Show Floor Record",
  "Editorial",
] as const;
export const LOCATION_MODES = ["Online Only", "Physical Location"] as const;
export const ADDITIONAL_STAFF_OPTIONS = ["Photographer"] as const;
export const BOOKING_STATUSES = ["Pending", "Approved", "Rejected", "Amended"] as const;

export type Classification = (typeof CLASSIFICATIONS)[number];
export type Brand = (typeof BRANDS)[number];
export type BookingType = (typeof BOOKING_TYPES)[number];
export type EfwdFormat = (typeof EFWD_FORMATS)[number];
export type LocationMode = (typeof LOCATION_MODES)[number];
export type AdditionalStaff = (typeof ADDITIONAL_STAFF_OPTIONS)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export interface AssignedStaffMember {
  id: string;
  name: string;
  email: string;
}

const timeToMinutes = (timeStr: string): number => {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return hours * 60 + minutes;
};

export const bookingFormSchema = z
  .object({
    classification: z.enum(CLASSIFICATIONS, {
      errorMap: () => ({ message: "Select project classification." }),
    }),
    requesterName: z
      .string()
      .trim()
      .min(2, "Requester name must be at least 2 characters."),
    requesterEmail: z
      .string()
      .trim()
      .email("Enter a valid organizational email address."),
    brand: z.enum(BRANDS, {
      errorMap: () => ({ message: "Select an active brand." }),
    }),
    efwdFormat: z.string().optional(),
    bookingType: z.enum(BOOKING_TYPES, {
      errorMap: () => ({ message: "Select a booking type." }),
    }),
    bookingDetails: z
      .string()
      .trim()
      .min(10, "Provide full details (at least 10 characters)."),
    date: z
      .string()
      .min(1, "Start date is required.")
      .refine((val) => {
        const selected = new Date(val);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return selected >= today;
      }, "Start date cannot be in the past.")
      .refine((val) => {
        const selected = new Date(val);
        const maxDate = new Date();
        maxDate.setMonth(maxDate.getMonth() + 24);
        return selected <= maxDate;
      }, "Date cannot be more than 24 months in the future."),
    endDate: z
      .string()
      .min(1, "End date is required."),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Start time must be HH:MM."),
    endTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "End time must be HH:MM."),
    locationMode: z.enum(LOCATION_MODES, {
      errorMap: () => ({ message: "Select location arrangement." }),
    }),
    locationAddress: z.string().optional(),
    locationLatitude: z.number().optional(),
    locationLongitude: z.number().optional(),
    photographerRequired: z.boolean().default(false),
    additionalStaff: z.array(z.enum(ADDITIONAL_STAFF_OPTIONS)).default([]),
    notes: z.string().trim().optional(),
  })
  .refine(
    (data) => {
      if (data.brand === "E-FWD") {
        return !!data.efwdFormat && (EFWD_FORMATS as readonly string[]).includes(data.efwdFormat);
      }
      return true;
    },
    {
      message: "Select an E-FWD format.",
      path: ["efwdFormat"],
    }
  )
  .refine(
    (data) => {
      if (!data.date || !data.endDate) return true;
      return data.endDate >= data.date;
    },
    {
      message: "End date must be on or after start date.",
      path: ["endDate"],
    }
  )
  .refine(
    (data) => {
      if (!data.startTime || !data.endTime) return true;
      if (data.date === data.endDate) {
        return timeToMinutes(data.endTime) > timeToMinutes(data.startTime);
      }
      return true;
    },
    {
      message: "End time must be later than start time on single-day bookings.",
      path: ["endTime"],
    }
  )
  .refine(
    (data) => {
      if (data.locationMode === "Physical Location") {
        return !!data.locationAddress && data.locationAddress.trim().length > 3;
      }
      return true;
    },
    {
      message: "Physical location address is required.",
      path: ["locationAddress"],
    }
  );

export type BookingFormValues = z.infer<typeof bookingFormSchema>;

export interface BookingSubmissionResult {
  reference: string;
  status: BookingStatus;
  classification: Classification;
  brand: Brand;
  efwdFormat?: string;
  bookingType: BookingType;
  date: string;
  endDate: string;
  timeRange: string;
  bookingDetails: string;
  requesterName: string;
  requesterEmail: string;
  createdByEmail?: string;
  locationMode: LocationMode;
  locationAddress?: string;
  photographerRequired: boolean;
  additionalStaff: AdditionalStaff[];
  assignedStaff: AssignedStaffMember[];
  frameioUrl?: string;
  sharepointUrl?: string;
  notes?: string;
  adminNotes?: string;
  createdAt: string;
}
