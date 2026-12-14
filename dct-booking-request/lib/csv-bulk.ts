import {
  BOOKING_BRANDS,
  BOOKING_CLASSIFICATIONS,
  BOOKING_STATUSES,
  BookingBrand,
  BookingClassification,
  BookingStatus,
  BookingSubmissionResult,
  EFWD_FORMATS,
  EfwdFormat,
  LOCATION_MODES,
  LocationMode,
  getDefaultAddressForLocationMode,
  isRemoteLocationMode,
} from "@/types/booking";

export const BULK_CSV_HEADERS = [
  "status",
  "classification",
  "requester_name",
  "requester_email",
  "brand",
  "efwd_format",
  "booking_type",
  "booking_details",
  "deliverables",
  "date",
  "end_date",
  "start_time",
  "end_time",
  "location_mode",
  "location_address",
  "photographer_required",
  "additional_staff",
  "staff_master_url",
  "notes",
] as const;

export const REQUIRED_CSV_HEADERS = [
  "classification",
  "requester_name",
  "requester_email",
  "brand",
  "booking_type",
  "booking_details",
  "date",
  "start_time",
  "end_time",
  "location_mode",
] as const;

export interface ParsedCsvResult {
  headers: string[];
  rows: { lineNumber: number; raw: Record<string, string> }[];
  missingRequiredHeaders: string[];
  unknownHeaders: string[];
}

export interface ValidatedBulkRow {
  lineNumber: number;
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalized?: {
    status: BookingStatus;
    classification: BookingClassification;
    requesterName: string;
    requesterEmail: string;
    brand: BookingBrand;
    efwdFormat?: EfwdFormat;
    bookingType: string;
    bookingDetails: string;
    deliverables?: string;
    date: string;
    endDate: string;
    timeRange: string;
    locationMode: LocationMode;
    locationAddress?: string;
    photographerRequired: boolean;
    additionalStaff?: string;
    staffMasterUrl?: string;
    notes?: string;
  };
  preview: {
    status: string;
    brand: string;
    classification: string;
    bookingType: string;
    requesterName: string;
    requesterEmail: string;
    date: string;
    endDate: string;
    timeRange: string;
    locationMode: string;
  };
}

export interface BulkValidationReport {
  totalRows: number;
  validCount: number;
  errorCount: number;
  warningCount: number;
  missingRequiredHeaders: string[];
  unknownHeaders: string[];
  rows: ValidatedBulkRow[];
}

export function parseCsvText(csvText: string): ParsedCsvResult {
  const cleanText = csvText.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let currentField = "";
  let currentRow: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(currentField);
        currentField = "";
      } else if (ch === "\r" && next === "\n") {
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = "";
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  // Filter completely empty trailing lines
  const nonEmptyRecords = records.filter((r) =>
    r.some((cell) => cell.trim().length > 0)
  );

  if (nonEmptyRecords.length === 0) {
    return {
      headers: [],
      rows: [],
      missingRequiredHeaders: [...REQUIRED_CSV_HEADERS],
      unknownHeaders: [],
    };
  }

  const headers = nonEmptyRecords[0].map((h) => h.trim().toLowerCase());
  const allowedSet = new Set<string>(BULK_CSV_HEADERS);
  const missingRequiredHeaders = REQUIRED_CSV_HEADERS.filter(
    (req) => !headers.includes(req)
  );
  const unknownHeaders = headers.filter((h) => h.length > 0 && !allowedSet.has(h));

  const rows: { lineNumber: number; raw: Record<string, string> }[] = [];
  for (let r = 1; r < nonEmptyRecords.length; r++) {
    const rowArr = nonEmptyRecords[r];
    const raw: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      raw[key] = (rowArr[c] ?? "").trim();
    }
    rows.push({ lineNumber: r + 1, raw });
  }

  return {
    headers,
    rows,
    missingRequiredHeaders,
    unknownHeaders,
  };
}

function isValidIsoDate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function normalizeTime(val: string): string | null {
  const m = val.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function parseBooleanCell(val: string): boolean | null {
  const clean = val.trim().toLowerCase();
  if (!clean || clean === "false" || clean === "no" || clean === "0" || clean === "n") {
    return false;
  }
  if (clean === "true" || clean === "yes" || clean === "1" || clean === "y") {
    return true;
  }
  return null;
}

export function validateParsedCsv(
  parsed: ParsedCsvResult,
  existingBookings: BookingSubmissionResult[]
): BulkValidationReport {
  const existingKeys = new Set(
    existingBookings.map(
      (b) =>
        `${b.requesterEmail.trim().toLowerCase()}|${b.date}|${b.bookingType.trim().toLowerCase()}`
    )
  );
  const batchSeenKeys = new Set<string>();

  const validatedRows: ValidatedBulkRow[] = parsed.rows.map(
    ({ lineNumber, raw }) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      // Status (defaults to Approved for bulk import)
      let status: BookingStatus = "Approved";
      if (raw.status) {
        const matchedStatus = BOOKING_STATUSES.find(
          (s) => s.toLowerCase() === raw.status.toLowerCase()
        );
        if (!matchedStatus) {
          errors.push(
            `status "${raw.status}" must be one of: ${BOOKING_STATUSES.join(", ")}.`
          );
        } else {
          status = matchedStatus;
        }
      }

      // Classification
      const matchedClass = BOOKING_CLASSIFICATIONS.find(
        (c) => c.toLowerCase() === (raw.classification || "").toLowerCase()
      );
      if (!matchedClass) {
        errors.push(
          `classification "${raw.classification || ""}" must be Editorial or Commercial.`
        );
      }

      // Requester Name & Email
      const requesterName = (raw.requester_name || "").trim();
      if (requesterName.length < 2) {
        errors.push("requester_name is required (minimum 2 characters).");
      }

      const requesterEmail = (raw.requester_email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requesterEmail)) {
        errors.push(`requester_email "${raw.requester_email || ""}" is not a valid email.`);
      }

      // Brand
      const matchedBrand = BOOKING_BRANDS.find(
        (b) => b.toLowerCase() === (raw.brand || "").toLowerCase()
      );
      if (!matchedBrand) {
        errors.push(
          `brand "${raw.brand || ""}" must be one of: ${BOOKING_BRANDS.join(", ")}.`
        );
      }

      // E-FWD Format
      let efwdFormat: EfwdFormat | undefined;
      if (raw.efwd_format) {
        const matchedFormat = EFWD_FORMATS.find(
          (f) => f.toLowerCase() === raw.efwd_format.toLowerCase()
        );
        if (!matchedFormat) {
          errors.push(
            `efwd_format "${raw.efwd_format}" must be one of: ${EFWD_FORMATS.join(", ")}.`
          );
        } else if (matchedBrand === "E-FWD") {
          efwdFormat = matchedFormat;
        } else if (matchedBrand === "Energy Voice") {
          warnings.push("efwd_format ignored because brand is Energy Voice.");
        }
      }

      // Booking Type & Details
      const rawBookingType = (raw.booking_type || "").trim();
      if (rawBookingType.length < 2) {
        errors.push("booking_type is required.");
      }

      const bookingDetails = (raw.booking_details || "").trim();
      if (bookingDetails.length < 10) {
        errors.push("booking_details must be at least 10 characters.");
      }

      // Dates
      const startDate = (raw.date || "").trim();
      if (!isValidIsoDate(startDate)) {
        errors.push(`date "${startDate}" must be a valid YYYY-MM-DD date.`);
      }

      const endDate = (raw.end_date || "").trim() || startDate;
      if (raw.end_date && !isValidIsoDate(endDate)) {
        errors.push(`end_date "${endDate}" must be a valid YYYY-MM-DD date.`);
      } else if (isValidIsoDate(startDate) && isValidIsoDate(endDate) && endDate < startDate) {
        errors.push(`end_date (${endDate}) cannot be earlier than date (${startDate}).`);
      }

      // Times
      const startTime = normalizeTime(raw.start_time || "");
      if (!startTime) {
        errors.push(`start_time "${raw.start_time || ""}" must be HH:MM (24-hour).`);
      }

      const endTime = normalizeTime(raw.end_time || "");
      if (!endTime) {
        errors.push(`end_time "${raw.end_time || ""}" must be HH:MM (24-hour).`);
      }

      if (startTime && endTime && startDate === endDate && endTime <= startTime) {
        warnings.push(`end_time (${endTime}) is not after start_time (${startTime}) on a single-day booking.`);
      }

      // Location Mode & Address
      const matchedLocMode = LOCATION_MODES.find(
        (m) => m.toLowerCase() === (raw.location_mode || "").toLowerCase()
      );
      if (!matchedLocMode) {
        errors.push(
          `location_mode "${raw.location_mode || ""}" must be one of: ${LOCATION_MODES.join(", ")}.`
        );
      }

      const locationAddress = (raw.location_address || "").trim();
      if (matchedLocMode === "Physical Location" && locationAddress.length < 3) {
        errors.push(
          "location_address is required (min 3 chars) when location_mode is Physical Location."
        );
      }

      // Photographer Required
      const parsedPhoto = parseBooleanCell(raw.photographer_required || "");
      if (parsedPhoto === null) {
        errors.push(
          `photographer_required "${raw.photographer_required}" must be true/false or yes/no.`
        );
      }

      // Staff Master URL
      const staffMasterUrl = (raw.staff_master_url || "").trim();
      if (staffMasterUrl && !/^https?:\/\/.+/i.test(staffMasterUrl)) {
        errors.push("staff_master_url must start with http:// or https://.");
      }

      const formattedBookingType =
        matchedBrand === "E-FWD" && efwdFormat && !rawBookingType.startsWith(efwdFormat)
          ? `${efwdFormat} — ${rawBookingType}`
          : rawBookingType;

      const timeRange =
        startTime && endTime
          ? `${startTime} - ${endTime}`
          : `${raw.start_time || ""} - ${raw.end_time || ""}`;

      // Duplicate check against existing D1 records & earlier rows in this CSV
      if (requesterEmail && isValidIsoDate(startDate) && formattedBookingType) {
        const dupKey = `${requesterEmail}|${startDate}|${formattedBookingType.toLowerCase()}`;
        if (existingKeys.has(dupKey)) {
          warnings.push(
            "Potential duplicate: a booking with the same requester, date, and booking type already exists in D1."
          );
        } else if (batchSeenKeys.has(dupKey)) {
          warnings.push(
            "Duplicate row inside this CSV (same requester, date, and booking type)."
          );
        }
        batchSeenKeys.add(dupKey);
      }

      const valid =
        errors.length === 0 &&
        parsed.missingRequiredHeaders.length === 0 &&
        Boolean(matchedClass) &&
        Boolean(matchedBrand) &&
        Boolean(matchedLocMode) &&
        Boolean(startTime) &&
        Boolean(endTime);

      return {
        lineNumber,
        valid,
        errors,
        warnings,
        normalized: valid
          ? {
              status,
              classification: matchedClass!,
              requesterName,
              requesterEmail,
              brand: matchedBrand!,
              efwdFormat,
              bookingType: formattedBookingType,
              bookingDetails,
              deliverables: (raw.deliverables || "").trim() || undefined,
              date: startDate,
              endDate,
              timeRange,
              locationMode: matchedLocMode!,
              locationAddress: isRemoteLocationMode(matchedLocMode)
                ? undefined
                : locationAddress || getDefaultAddressForLocationMode(matchedLocMode) || undefined,
              photographerRequired: Boolean(parsedPhoto),
              additionalStaff: (raw.additional_staff || "").trim() || undefined,
              staffMasterUrl: staffMasterUrl || undefined,
              notes: (raw.notes || "").trim() || undefined,
            }
          : undefined,
        preview: {
          status,
          brand: matchedBrand || raw.brand || "—",
          classification: matchedClass || raw.classification || "—",
          bookingType: formattedBookingType || "—",
          requesterName: requesterName || "—",
          requesterEmail: requesterEmail || "—",
          date: startDate || "—",
          endDate: endDate || "—",
          timeRange,
          locationMode: matchedLocMode || raw.location_mode || "—",
        },
      };
    }
  );

  const validCount = validatedRows.filter((r) => r.valid).length;
  const errorCount = validatedRows.filter((r) => !r.valid).length;
  const warningCount = validatedRows.filter((r) => r.warnings.length > 0).length;

  return {
    totalRows: validatedRows.length,
    validCount,
    errorCount,
    warningCount,
    missingRequiredHeaders: parsed.missingRequiredHeaders,
    unknownHeaders: parsed.unknownHeaders,
    rows: validatedRows,
  };
}

export function generateSampleBulkCsv(): string {
  const headerLine = BULK_CSV_HEADERS.join(",");
  const sampleRow1 = [
    "Approved",
    "Editorial",
    "Jane Doe",
    "jdoe@dcthomson.co.uk",
    "Energy Voice",
    "",
    "Podcast Recording",
    '"Energy Voice Out Loud weekly studio episode with guest interview"',
    '"Full 45-min video + audio master + 3 vertical social clips"',
    "2026-12-15",
    "2026-12-15",
    "10:00",
    "12:00",
    "Physical Location",
    '"Aberdeen Studio 2, Marischal Square"',
    "false",
    '"Callum Main"',
    "",
    '"Standard studio two-camera setup"',
  ].join(",");

  const sampleRow2 = [
    "Pending",
    "Commercial",
    "Alex Smith",
    "asmith@dcthomson.co.uk",
    "E-FWD",
    "Interview / Talking Head",
    "Remote / Teams Interview",
    '"Sponsored executive Q&A discussing offshore wind supply chain"',
    '"Edited 6-minute feature video for E-FWD hub"',
    "2026-12-18",
    "2026-12-18",
    "14:00",
    "15:00",
    "Online Only",
    "",
    "false",
    "",
    "",
    "",
  ].join(",");

  return `${headerLine}\n${sampleRow1}\n${sampleRow2}\n`;
}
