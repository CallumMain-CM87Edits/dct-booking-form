import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import {
  listBookings,
  insertBookingsBatch,
} from "@/lib/db";
import { generateBookingReference } from "@/lib/utils";
import {
  parseCsvText,
  validateParsedCsv,
} from "@/lib/csv-bulk";
import { BookingSubmissionResult } from "@/types/booking";
import { readJsonBody } from "@/lib/http-json";

export const runtime = "edge";

// NOTE: This endpoint intentionally NEVER imports or invokes lib/email.ts.
// Bulk imports must never trigger Resend notifications or .ics calendar invites.

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden. Only Admin users can perform CSV bulk imports." },
        { status: 403 }
      );
    }

    const body = (await readJsonBody<{ csvText?: unknown; mode?: unknown; skipInvalid?: unknown }>(request)) || {};
    const csvText = typeof body?.csvText === "string" ? body.csvText : "";
    const mode = body?.mode === "import" ? "import" : "validate";
    const skipInvalid = Boolean(body?.skipInvalid);

    if (!csvText.trim()) {
      return NextResponse.json(
        { error: "CSV content is empty." },
        { status: 400 }
      );
    }

    const existingBookings = await listBookings();
    const parsed = parseCsvText(csvText);
    const report = validateParsedCsv(parsed, existingBookings);

    if (mode === "validate") {
      return NextResponse.json({ mode: "validate", report }, { status: 200 });
    }

    // Mode: "import"
    if (report.missingRequiredHeaders.length > 0) {
      return NextResponse.json(
        {
          error: `Missing required CSV column(s): ${report.missingRequiredHeaders.join(", ")}`,
          report,
        },
        { status: 400 }
      );
    }

    if (report.totalRows === 0) {
      return NextResponse.json(
        { error: "No data rows found in CSV.", report },
        { status: 400 }
      );
    }

    if (report.errorCount > 0 && !skipInvalid) {
      return NextResponse.json(
        {
          error: `${report.errorCount} row(s) failed verification. Fix the errors or enable "Import valid rows only".`,
          report,
        },
        { status: 400 }
      );
    }

    const validRows = report.rows.filter((r) => r.valid && r.normalized);
    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "No valid rows available to import.", report },
        { status: 400 }
      );
    }

    const usedReferences = new Set(existingBookings.map((b) => b.reference));
    const submittedAt = new Date().toISOString();
    const recordsToInsert: BookingSubmissionResult[] = [];
    const importedReceipts: {
      lineNumber: number;
      reference: string;
      status: string;
      brand: string;
      bookingType: string;
      requesterName: string;
      requesterEmail: string;
      date: string;
      endDate: string;
      timeRange: string;
    }[] = [];

    for (const row of validRows) {
      const norm = row.normalized!;
      let reference = generateBookingReference(norm.brand, norm.date);
      while (usedReferences.has(reference)) {
        reference = generateBookingReference(norm.brand, norm.date);
      }
      usedReferences.add(reference);

      const record: BookingSubmissionResult = {
        id: crypto.randomUUID(),
        reference,
        status: norm.status,
        classification: norm.classification,
        requesterName: norm.requesterName,
        requesterEmail: norm.requesterEmail,
        brand: norm.brand,
        efwdFormat: norm.brand === "E-FWD" ? norm.efwdFormat : undefined,
        bookingType: norm.bookingType,
        bookingDetails: norm.bookingDetails,
        deliverables: norm.deliverables,
        date: norm.date,
        endDate: norm.endDate,
        timeRange: norm.timeRange,
        locationMode: norm.locationMode,
        locationAddress: norm.locationAddress,
        photographerRequired: norm.photographerRequired,
        additionalStaff: norm.additionalStaff,
        assignedStaff: [],
        staffMasterUrl: norm.staffMasterUrl,
        notes: norm.notes,
        createdByEmail: user.email,
        submittedAt,
      };

      recordsToInsert.push(record);
      importedReceipts.push({
        lineNumber: row.lineNumber,
        reference: record.reference,
        status: record.status,
        brand: record.brand,
        bookingType: record.bookingType,
        requesterName: record.requesterName,
        requesterEmail: record.requesterEmail,
        date: record.date,
        endDate: record.endDate,
        timeRange: record.timeRange,
      });
    }

    await insertBookingsBatch(recordsToInsert);

    return NextResponse.json(
      {
        mode: "import",
        importedCount: recordsToInsert.length,
        skippedCount: report.errorCount,
        emailsSent: 0,
        importedReceipts,
        report,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Bulk import processing error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
