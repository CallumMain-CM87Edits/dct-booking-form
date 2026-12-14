"use client";

import React, { useRef, useState } from "react";
import {
  BULK_CSV_HEADERS,
  BulkValidationReport,
  generateSampleBulkCsv,
} from "@/lib/csv-bulk";
import { readJsonResponse } from "@/lib/http-json";

interface ImportedReceiptItem {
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
}

interface BulkImportResponse {
  mode: "import";
  importedCount: number;
  skippedCount: number;
  emailsSent: number;
  importedReceipts: ImportedReceiptItem[];
  report: BulkValidationReport;
}

interface BulkBookingUploadProps {
  onImportSuccess?: () => void;
}

export default function BulkBookingUpload({
  onImportSuccess,
}: BulkBookingUploadProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [csvText, setCsvText] = useState<string>("");
  const [report, setReport] = useState<BulkValidationReport | null>(null);
  const [importResult, setImportResult] = useState<BulkImportResponse | null>(
    null
  );
  const [skipInvalid, setSkipInvalid] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleDownloadTemplate = () => {
    const content = generateSampleBulkCsv();
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "dct-booking-bulk-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const runValidation = async (rawCsv: string) => {
    setLoading(true);
    setError(null);
    setReport(null);
    setImportResult(null);

    try {
      const res = await fetch("/api/bookings/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: rawCsv, mode: "validate" }),
      });
      const data = await readJsonResponse<{ error?: string; report?: BulkValidationReport }>(res);
      setLoading(false);

      if (!res.ok) {
        setError(data?.error || "Failed to verify CSV file.");
        return;
      }

      setReport(data?.report || null);
    } catch {
      setLoading(false);
      setError("Network error while verifying CSV file.");
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setCsvText(text);
    await runValidation(text);
  };

  const handleCommitImport = async () => {
    if (!csvText.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/bookings/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
          mode: "import",
          skipInvalid,
        }),
      });
      const data = await readJsonResponse<{ error?: string; report?: BulkValidationReport } & BulkImportResponse>(res);
      setLoading(false);

      if (!res.ok) {
        setError(data?.error || "Bulk import failed.");
        if (data?.report) setReport(data.report);
        return;
      }

      if (data) {
        setImportResult(data);
        setReport(data.report || null);
      }
      if (onImportSuccess) onImportSuccess();
    } catch {
      setLoading(false);
      setError("Network error during bulk import.");
    }
  };

  const handleDownloadReceipt = () => {
    if (!importResult) return;
    const headers = [
      "csv_line",
      "reference",
      "status",
      "brand",
      "booking_type",
      "requester_name",
      "requester_email",
      "date",
      "end_date",
      "time_range",
    ];
    const lines = importResult.importedReceipts.map((r) =>
      [
        r.lineNumber,
        r.reference,
        r.status,
        `"${r.brand.replace(/"/g, '""')}"`,
        `"${r.bookingType.replace(/"/g, '""')}"`,
        `"${r.requesterName.replace(/"/g, '""')}"`,
        r.requesterEmail,
        r.date,
        r.endDate,
        `"${r.timeRange}"`,
      ].join(",")
    );
    const csv = `${headers.join(",")}\n${lines.join("\n")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `bulk-import-receipt-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadErrorReport = () => {
    if (!report) return;
    const errorRows = report.rows.filter((r) => !r.valid || r.warnings.length > 0);
    const headers = ["csv_line", "status", "requester_email", "date", "errors", "warnings"];
    const lines = errorRows.map((r) =>
      [
        r.lineNumber,
        r.valid ? "WARNING" : "ERROR",
        r.preview.requesterEmail,
        r.preview.date,
        `"${r.errors.join("; ").replace(/"/g, '""')}"`,
        `"${r.warnings.join("; ").replace(/"/g, '""')}"`,
      ].join(",")
    );
    const csv = `${headers.join(",")}\n${lines.join("\n")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "csv-verification-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      style={{
        backgroundColor: "var(--color-bg-card)",
        border: "1px solid var(--color-border)",
        borderRadius: "8px",
        padding: "20px",
        marginBottom: "24px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
          marginBottom: "14px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h2 style={{ fontSize: "17px", fontWeight: 700, margin: 0 }}>
              Admin CSV Bulk Upload
            </h2>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: "999px",
                backgroundColor: "var(--status-approved-bg)",
                border: "1px solid var(--status-approved-border)",
                color: "var(--status-approved-text)",
              }}
            >
              Silent Import — 0 Emails Sent
            </span>
          </div>
          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: "4px 0 0",
            }}
          >
            Upload a pre-processed CSV matching the standard 19-column schema. Every row is verified before writing to D1, and no notifications or calendar invites are sent.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          style={{
            padding: "8px 14px",
            borderRadius: "4px",
            border: "1px solid var(--color-border)",
            backgroundColor: "var(--color-bg-canvas)",
            color: "var(--color-text-main)",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Download CSV Template
        </button>
      </div>

      {/* Expected Columns Reference */}
      <details style={{ marginBottom: "14px", fontSize: "12px" }}>
        <summary
          style={{
            cursor: "pointer",
            fontWeight: 600,
            color: "var(--color-primary)",
          }}
        >
          View Expected CSV Column Headers ({BULK_CSV_HEADERS.length} columns)
        </summary>
        <div
          style={{
            marginTop: "8px",
            padding: "10px",
            borderRadius: "4px",
            backgroundColor: "var(--color-bg-canvas)",
            border: "1px solid var(--color-border)",
            fontFamily: "monospace",
            fontSize: "11px",
            wordBreak: "break-all",
          }}
        >
          {BULK_CSV_HEADERS.join(", ")}
        </div>
      </details>

      {/* File Picker */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "12px",
          padding: "14px",
          borderRadius: "6px",
          border: "1px dashed var(--color-border)",
          backgroundColor: "var(--color-bg-canvas)",
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          style={{ fontSize: "13px" }}
        />
        {fileName && (
          <span style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
            Loaded: <strong>{fileName}</strong>
          </span>
        )}
        {csvText && (
          <button
            type="button"
            disabled={loading}
            onClick={() => runValidation(csvText)}
            style={{
              marginLeft: "auto",
              padding: "6px 12px",
              borderRadius: "4px",
              border: "1px solid var(--color-border)",
              backgroundColor: "var(--color-bg-card)",
              color: "var(--color-text-main)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Re-Verify CSV
          </button>
        )}
      </div>

      {loading && (
        <p style={{ fontSize: "13px", marginTop: "12px", fontWeight: 600 }}>
          Verifying CSV lines against D1 schema...
        </p>
      )}

      {error && (
        <div
          role="alert"
          style={{
            marginTop: "14px",
            padding: "10px 12px",
            borderRadius: "4px",
            backgroundColor: "var(--status-rejected-bg)",
            border: "1px solid var(--status-rejected-border)",
            color: "var(--status-rejected-text)",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {/* Step 1: Line-by-Line Verification Report */}
      {report && !importResult && (
        <div style={{ marginTop: "18px" }}>
          <h3 style={{ fontSize: "15px", fontWeight: 700, marginBottom: "10px" }}>
            Line-by-Line Verification Report
          </h3>

          {/* Summary KPI Badges */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: "10px",
              marginBottom: "14px",
            }}
          >
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "6px",
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-bg-canvas)",
              }}
            >
              <div style={{ fontSize: "11px", color: "var(--color-text-subtle)" }}>
                Total Data Rows
              </div>
              <div style={{ fontSize: "20px", fontWeight: 700 }}>
                {report.totalRows}
              </div>
            </div>

            <div
              style={{
                padding: "10px 12px",
                borderRadius: "6px",
                border: "1px solid var(--status-approved-border)",
                backgroundColor: "var(--status-approved-bg)",
                color: "var(--status-approved-text)",
              }}
            >
              <div style={{ fontSize: "11px" }}>Verified Valid Rows</div>
              <div style={{ fontSize: "20px", fontWeight: 700 }}>
                {report.validCount}
              </div>
            </div>

            <div
              style={{
                padding: "10px 12px",
                borderRadius: "6px",
                border:
                  report.errorCount > 0
                    ? "1px solid var(--status-rejected-border)"
                    : "1px solid var(--color-border)",
                backgroundColor:
                  report.errorCount > 0
                    ? "var(--status-rejected-bg)"
                    : "var(--color-bg-canvas)",
                color:
                  report.errorCount > 0
                    ? "var(--status-rejected-text)"
                    : "var(--color-text-main)",
              }}
            >
              <div style={{ fontSize: "11px" }}>Rows with Errors</div>
              <div style={{ fontSize: "20px", fontWeight: 700 }}>
                {report.errorCount}
              </div>
            </div>

            <div
              style={{
                padding: "10px 12px",
                borderRadius: "6px",
                border:
                  report.warningCount > 0
                    ? "1px solid var(--status-amended-border)"
                    : "1px solid var(--color-border)",
                backgroundColor:
                  report.warningCount > 0
                    ? "var(--status-amended-bg)"
                    : "var(--color-bg-canvas)",
                color:
                  report.warningCount > 0
                    ? "var(--status-amended-text)"
                    : "var(--color-text-main)",
              }}
            >
              <div style={{ fontSize: "11px" }}>Warnings / Duplicates</div>
              <div style={{ fontSize: "20px", fontWeight: 700 }}>
                {report.warningCount}
              </div>
            </div>
          </div>

          {/* Header Errors / Warnings */}
          {report.missingRequiredHeaders.length > 0 && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "4px",
                backgroundColor: "var(--status-rejected-bg)",
                border: "1px solid var(--status-rejected-border)",
                color: "var(--status-rejected-text)",
                fontSize: "13px",
                marginBottom: "10px",
              }}
            >
              <strong>Missing Required Headers:</strong>{" "}
              {report.missingRequiredHeaders.join(", ")}
            </div>
          )}

          {report.unknownHeaders.length > 0 && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "4px",
                backgroundColor: "var(--status-amended-bg)",
                border: "1px solid var(--status-amended-border)",
                color: "var(--status-amended-text)",
                fontSize: "13px",
                marginBottom: "10px",
              }}
            >
              <strong>Unrecognized Columns (will be ignored):</strong>{" "}
              {report.unknownHeaders.join(", ")}
            </div>
          )}

          {/* Row-by-Row Verification Table */}
          <div
            style={{
              overflowX: "auto",
              border: "1px solid var(--color-border)",
              borderRadius: "6px",
              maxHeight: "360px",
              overflowY: "auto",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "12px",
                textAlign: "left",
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--color-bg-canvas)",
                    borderBottom: "1px solid var(--color-border)",
                  }}
                >
                  <th style={{ padding: "8px 10px" }}>Line</th>
                  <th style={{ padding: "8px 10px" }}>Check</th>
                  <th style={{ padding: "8px 10px" }}>Brand</th>
                  <th style={{ padding: "8px 10px" }}>Type</th>
                  <th style={{ padding: "8px 10px" }}>Requester</th>
                  <th style={{ padding: "8px 10px" }}>Date &amp; Time</th>
                  <th style={{ padding: "8px 10px" }}>Status</th>
                  <th style={{ padding: "8px 10px" }}>Verification Notes</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => (
                  <tr
                    key={row.lineNumber}
                    style={{
                      borderBottom: "1px solid var(--color-border)",
                      backgroundColor: row.valid
                        ? "transparent"
                        : "var(--status-rejected-bg)",
                    }}
                  >
                    <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>
                      #{row.lineNumber}
                    </td>
                    <td style={{ padding: "8px 10px", fontWeight: 700 }}>
                      {row.valid ? (
                        <span style={{ color: "var(--status-approved-text)" }}>
                          ✓ Valid
                        </span>
                      ) : (
                        <span style={{ color: "var(--status-rejected-text)" }}>
                          ✕ Error
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "8px 10px" }}>{row.preview.brand}</td>
                    <td style={{ padding: "8px 10px" }}>
                      {row.preview.bookingType}
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      <div>{row.preview.requesterName}</div>
                      <div style={{ color: "var(--color-text-subtle)" }}>
                        {row.preview.requesterEmail}
                      </div>
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      <div>
                        {row.preview.date}
                        {row.preview.endDate !== row.preview.date
                          ? ` → ${row.preview.endDate}`
                          : ""}
                      </div>
                      <div style={{ color: "var(--color-text-subtle)" }}>
                        {row.preview.timeRange}
                      </div>
                    </td>
                    <td style={{ padding: "8px 10px" }}>{row.preview.status}</td>
                    <td style={{ padding: "8px 10px" }}>
                      {row.errors.length > 0 && (
                        <ul style={{ margin: 0, paddingLeft: "16px", color: "var(--status-rejected-text)" }}>
                          {row.errors.map((err, idx) => (
                            <li key={idx}>{err}</li>
                          ))}
                        </ul>
                      )}
                      {row.warnings.length > 0 && (
                        <ul style={{ margin: 0, paddingLeft: "16px", color: "var(--status-amended-text)" }}>
                          {row.warnings.map((w, idx) => (
                            <li key={idx}>{w}</li>
                          ))}
                        </ul>
                      )}
                      {row.errors.length === 0 && row.warnings.length === 0 && (
                        <span style={{ color: "var(--color-text-subtle)" }}>
                          Ready to import
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Commit Controls */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginTop: "14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
              {report.errorCount > 0 && report.validCount > 0 && (
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={skipInvalid}
                    onChange={(e) => setSkipInvalid(e.target.checked)}
                  />
                  Skip {report.errorCount} invalid row(s) and import{" "}
                  {report.validCount} valid row(s)
                </label>
              )}

              {(report.errorCount > 0 || report.warningCount > 0) && (
                <button
                  type="button"
                  onClick={handleDownloadErrorReport}
                  style={{
                    padding: "7px 12px",
                    borderRadius: "4px",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-canvas)",
                    color: "var(--color-text-main)",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Download Verification Report (CSV)
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={
                loading ||
                report.missingRequiredHeaders.length > 0 ||
                report.validCount === 0 ||
                (report.errorCount > 0 && !skipInvalid)
              }
              onClick={handleCommitImport}
              style={{
                padding: "10px 18px",
                borderRadius: "4px",
                border: "none",
                backgroundColor:
                  report.missingRequiredHeaders.length > 0 ||
                  report.validCount === 0 ||
                  (report.errorCount > 0 && !skipInvalid)
                    ? "var(--color-border)"
                    : "var(--color-primary)",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor:
                  report.missingRequiredHeaders.length > 0 ||
                  report.validCount === 0 ||
                  (report.errorCount > 0 && !skipInvalid)
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              {loading
                ? "Importing..."
                : `Confirm & Import ${report.validCount} Booking(s) (No Emails)`}
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Final Import Confirmation Report */}
      {importResult && (
        <div
          style={{
            marginTop: "18px",
            padding: "16px",
            borderRadius: "6px",
            backgroundColor: "var(--status-approved-bg)",
            border: "1px solid var(--status-approved-border)",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <div>
              <h3
                style={{
                  fontSize: "16px",
                  fontWeight: 700,
                  margin: 0,
                  color: "var(--status-approved-text)",
                }}
              >
                ✓ Bulk Import Complete — {importResult.importedCount} Booking(s) Created
              </h3>
              <p
                style={{
                  fontSize: "13px",
                  margin: "4px 0 0",
                  color: "var(--status-approved-text)",
                }}
              >
                Skipped rows: {importResult.skippedCount} • Emails sent:{" "}
                <strong>0</strong> (silent database import confirmed)
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadReceipt}
              style={{
                padding: "8px 14px",
                borderRadius: "4px",
                border: "1px solid var(--status-approved-border)",
                backgroundColor: "#ffffff",
                color: "#1b1f24",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Download Import Receipt (CSV)
            </button>
          </div>

          <div
            style={{
              overflowX: "auto",
              backgroundColor: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
              borderRadius: "6px",
              maxHeight: "300px",
              overflowY: "auto",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "12px",
                textAlign: "left",
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--color-bg-canvas)",
                    borderBottom: "1px solid var(--color-border)",
                  }}
                >
                  <th style={{ padding: "8px 10px" }}>CSV Line</th>
                  <th style={{ padding: "8px 10px" }}>Booking Reference</th>
                  <th style={{ padding: "8px 10px" }}>Status</th>
                  <th style={{ padding: "8px 10px" }}>Brand</th>
                  <th style={{ padding: "8px 10px" }}>Type</th>
                  <th style={{ padding: "8px 10px" }}>Requester</th>
                  <th style={{ padding: "8px 10px" }}>Schedule</th>
                </tr>
              </thead>
              <tbody>
                {importResult.importedReceipts.map((item) => (
                  <tr
                    key={item.reference}
                    style={{ borderBottom: "1px solid var(--color-border)" }}
                  >
                    <td style={{ padding: "8px 10px", fontFamily: "monospace" }}>
                      #{item.lineNumber}
                    </td>
                    <td
                      style={{
                        padding: "8px 10px",
                        fontFamily: "monospace",
                        fontWeight: 700,
                      }}
                    >
                      <a
                        href={`/bookings/${encodeURIComponent(item.reference)}`}
                        style={{
                          color: "var(--color-primary)",
                          textDecoration: "underline",
                        }}
                      >
                        {item.reference}
                      </a>
                    </td>
                    <td style={{ padding: "8px 10px" }}>{item.status}</td>
                    <td style={{ padding: "8px 10px" }}>{item.brand}</td>
                    <td style={{ padding: "8px 10px" }}>{item.bookingType}</td>
                    <td style={{ padding: "8px 10px" }}>
                      {item.requesterName} ({item.requesterEmail})
                    </td>
                    <td style={{ padding: "8px 10px" }}>
                      {item.date}
                      {item.endDate !== item.date ? ` → ${item.endDate}` : ""} (
                      {item.timeRange})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
