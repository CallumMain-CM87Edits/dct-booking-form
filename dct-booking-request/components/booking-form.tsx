"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import styles from "./booking-form.module.css";
import {
  bookingFormSchema,
  BookingFormValues,
  BookingSubmissionResult,
  MemberRecord,
  CLASSIFICATIONS,
  BRANDS,
  BOOKING_TYPES,
  EFWD_FORMATS,
  LOCATION_MODES,
  STUDIO_LOCATION_ADDRESSES,
  getBookingTypesForBrand,
  getDefaultAddressForLocationMode,
  isRemoteLocationMode,
} from "@/types/booking";
import { formatDisplayDate } from "@/lib/utils";
import type { ConflictItem } from "@/lib/conflicts";
import { LocationSearch } from "./location-search";
import { BookingSuccess } from "./booking-success";

interface AuthMeResponse {
  user?: {
    name?: string;
    email?: string;
  } | null;
}

interface ConflictsApiResponse {
  scheduleOverlaps?: ConflictItem[];
  photographerConflicts?: ConflictItem[];
}

interface AiAssistApiResponse {
  error?: string;
  result?: {
    classification?: string;
    brand?: string;
    efwdFormat?: string;
    bookingType?: string;
    bookingDetails?: string;
    deliverables?: string;
    date?: string;
    endDate?: string;
    startTime?: string;
    endTime?: string;
    locationMode?: string;
    locationAddress?: string;
    photographerRequired?: boolean;
    notes?: string;
    missingInfo?: unknown[];
  };
}

const TIME_SLOTS: string[] = Array.from({ length: 24 * 4 }, (_, idx) => {
  const hours = String(Math.floor(idx / 4)).padStart(2, "0");
  const minutes = String((idx % 4) * 15).padStart(2, "0");
  return `${hours}:${minutes}`;
});

function getUkLocalIsoDate(daysAhead = 0): string {
  const target = new Date();
  target.setDate(target.getDate() + daysAhead);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(target);
}

export function BookingForm() {
  const [submission, setSubmission] = useState<BookingSubmissionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMissingInfo, setAiMissingInfo] = useState<string[]>([]);
  const [aiAppliedSummary, setAiAppliedSummary] = useState<string | null>(null);
  const [pendingAddress, setPendingAddress] = useState<string | null>(null);
  const [membersList, setMembersList] = useState<MemberRecord[]>([]);

  const [scheduleOverlaps, setScheduleOverlaps] = useState<ConflictItem[]>([]);
  const [photographerConflicts, setPhotographerConflicts] = useState<ConflictItem[]>([]);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<BookingFormValues>({
    resolver: zodResolver(bookingFormSchema),
    defaultValues: {
      classification: "Editorial",
      brand: "Energy Voice",
      efwdFormat: "",
      bookingType: "Record and Edit",
      deliverables: "",
      date: getUkLocalIsoDate(0),
      endDate: getUkLocalIsoDate(0),
      startTime: "09:00",
      endTime: "17:00",
      locationMode: "Riverside/Zencastr",
      locationAddress: "",
      photographerRequired: false,
      additionalStaff: [],
      staffMasterUrl: "",
      meetingTranscriptUrl: "",
      meetingNotes: "",
      notes: "",
    },
  });

  const selectedBrand = watch("brand");
  const selectedCompanyName = watch("companyName" as never) as unknown as string | undefined;
  const matchedMember = selectedCompanyName && selectedCompanyName.trim()
    ? membersList.find(
        (m: MemberRecord) =>
          m.companyName.trim().toLowerCase() === selectedCompanyName.trim().toLowerCase()
      ) || null
    : null;
  const selectedBookingType = watch("bookingType");
  const selectedLocationMode = watch("locationMode");
  const startDateValue = watch("date");
  const endDateValue = watch("endDate");
  const startTimeValue = watch("startTime");
  const endTimeValue = watch("endTime");
  const photographerRequiredValue = watch("photographerRequired");

  useEffect(() => {
    if (!isRemoteLocationMode(selectedLocationMode) && pendingAddress) {
      setValue("locationAddress", pendingAddress, {
        shouldValidate: true,
        shouldDirty: true,
      });
      setPendingAddress(null);
    }
  }, [selectedLocationMode, pendingAddress, setValue]);

  useEffect(() => {
    if (!startDateValue) {
      setScheduleOverlaps([]);
      setPhotographerConflicts([]);
      return;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          date: startDateValue,
          endDate: endDateValue || startDateValue,
          startTime: startTimeValue || "",
          endTime: endTimeValue || "",
          photographerRequired: String(Boolean(photographerRequiredValue)),
        });

        const res = await fetch(`/api/bookings/conflicts?${params.toString()}`);
        if (!active || !res.ok) return;
        const data = (await res.json()) as ConflictsApiResponse;
        setScheduleOverlaps(
          Array.isArray(data.scheduleOverlaps) ? data.scheduleOverlaps : []
        );
        setPhotographerConflicts(
          Array.isArray(data.photographerConflicts)
            ? data.photographerConflicts
            : []
        );
      } catch {
        // Ignore transient network errors for background conflict hints
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    startDateValue,
    endDateValue,
    startTimeValue,
    endTimeValue,
    photographerRequiredValue,
  ]);

  const runAiBookingParser = useCallback(
    async (promptText: string) => {
      const cleaned = promptText.trim();
      if (cleaned.length < 6) return;

      setAiBusy(true);
      setAiError(null);
      setAiMissingInfo([]);
      setAiAppliedSummary(null);

      try {
        const res = await fetch("/api/ai/booking-assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleaned }),
        });
        const data = (await res.json()) as AiAssistApiResponse;
        setAiBusy(false);

        if (!res.ok) {
          setAiError(data.error || "Unable to draft booking from brief.");
          return;
        }

        const r = data.result || {};
        const populatedParts: string[] = [];

        if (r.classification === "Editorial" || r.classification === "Commercial") {
          setValue("classification", r.classification, {
            shouldValidate: true,
            shouldDirty: true,
          });
          populatedParts.push(r.classification);
        }

        if (
          typeof r.brand === "string" &&
          (BRANDS as readonly string[]).includes(r.brand)
        ) {
          const validBrand = r.brand as BookingFormValues["brand"];
          setValue("brand", validBrand, {
            shouldValidate: true,
            shouldDirty: true,
          });
          populatedParts.push(r.brand);

          if (
            r.brand === "E-FWD" &&
            typeof r.efwdFormat === "string" &&
            r.efwdFormat.trim()
          ) {
            const matchedFmt = EFWD_FORMATS.find(
              (f) => f.toLowerCase() === r.efwdFormat!.trim().toLowerCase()
            );
            if (matchedFmt) {
              setValue("efwdFormat", matchedFmt, {
                shouldValidate: true,
                shouldDirty: true,
              });
              populatedParts.push(matchedFmt);
            }
          } else {
            setValue("efwdFormat", "", { shouldValidate: true });
          }
        }

        if (typeof r.bookingType === "string" && r.bookingType.trim()) {
          const matchedType = BOOKING_TYPES.find(
            (t) => t.toLowerCase() === r.bookingType!.trim().toLowerCase()
          );
          if (matchedType) {
            setValue("bookingType", matchedType, {
              shouldValidate: true,
              shouldDirty: true,
            });
          }
        }

        if (typeof r.bookingDetails === "string" && r.bookingDetails.trim()) {
          setValue("bookingDetails", r.bookingDetails.trim(), {
            shouldValidate: true,
            shouldDirty: true,
          });
        }

        if (typeof r.deliverables === "string" && r.deliverables.trim()) {
          setValue("deliverables", r.deliverables.trim(), {
            shouldValidate: true,
            shouldDirty: true,
          });
        }

        if (
          typeof r.date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(r.date.trim())
        ) {
          const startIso = r.date.trim();
          setValue("date", startIso, {
            shouldValidate: true,
            shouldDirty: true,
          });
          const endIso =
            typeof r.endDate === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(r.endDate.trim()) &&
            r.endDate.trim() >= startIso
              ? r.endDate.trim()
              : startIso;
          setValue("endDate", endIso, {
            shouldValidate: true,
            shouldDirty: true,
          });
          populatedParts.push(startIso);
        }

        if (
          typeof r.startTime === "string" &&
          /^\d{2}:\d{2}$/.test(r.startTime.trim())
        ) {
          setValue("startTime", r.startTime.trim(), {
            shouldValidate: true,
            shouldDirty: true,
          });
        }

        if (
          typeof r.endTime === "string" &&
          /^\d{2}:\d{2}$/.test(r.endTime.trim())
        ) {
          setValue("endTime", r.endTime.trim(), {
            shouldValidate: true,
            shouldDirty: true,
          });
        }

        if (
          typeof r.locationMode === "string" &&
          (LOCATION_MODES as readonly string[]).includes(r.locationMode)
        ) {
          const nextMode = r.locationMode as BookingFormValues["locationMode"];
          setValue("locationMode", nextMode, {
            shouldValidate: true,
            shouldDirty: true,
          });

          const presetAddr = getDefaultAddressForLocationMode(nextMode);
          if (presetAddr) {
            setValue("locationAddress", presetAddr, {
              shouldValidate: true,
              shouldDirty: true,
            });
            populatedParts.push(`${nextMode} (${presetAddr})`);
          } else if (
            nextMode === "Physical Location" &&
            typeof r.locationAddress === "string" &&
            r.locationAddress.trim()
          ) {
            const addr = r.locationAddress.trim();
            setPendingAddress(addr);
            setValue("locationAddress", addr, {
              shouldValidate: true,
              shouldDirty: true,
            });
            populatedParts.push(addr);
          } else if (isRemoteLocationMode(nextMode)) {
            setValue("locationAddress", "", { shouldValidate: true });
            populatedParts.push(nextMode);
          }
        }

        if (typeof r.photographerRequired === "boolean") {
          setValue("photographerRequired", r.photographerRequired, {
            shouldValidate: true,
            shouldDirty: true,
          });
          populatedParts.push(
            r.photographerRequired ? "Photographer: Yes" : "Photographer: No"
          );
        }

        if (typeof r.notes === "string" && r.notes.trim()) {
          setValue("notes", r.notes.trim(), {
            shouldValidate: true,
            shouldDirty: true,
          });
        }

        if (Array.isArray(r.missingInfo)) {
          setAiMissingInfo(
            r.missingInfo.map((w: unknown) => String(w).trim()).filter(Boolean)
          );
        }

        setAiAppliedSummary(
          populatedParts.length > 0
            ? `Draft populated (${populatedParts.join(" · ")}) — review below and submit.`
            : "Draft populated — review the fields below and submit."
        );
      } catch {
        setAiBusy(false);
        setAiError("Network error while drafting booking from brief.");
      }
    },
    [setValue]
  );

  useEffect(() => {
    fetch("/api/members")
      .then(async (r) => (r.ok ? ((await r.json()) as { members?: MemberRecord[] }) : null))
      .then((d) => { if (Array.isArray(d?.members)) setMembersList(d.members); })
      .catch(() => {});

    fetch("/api/auth/me")
      .then((res) =>
        res.ok ? (res.json() as Promise<AuthMeResponse>) : Promise.resolve(null)
      )
      .then((data) => {
        if (data?.user?.name) {
          setValue("requesterName", data.user.name);
        }
        if (data?.user?.email) {
          setValue("requesterEmail", data.user.email);
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const initialPrompt = params.get("aiPrompt");
      if (initialPrompt && initialPrompt.trim().length >= 6) {
        setAiPrompt(initialPrompt);
        runAiBookingParser(initialPrompt);
      }
    }
  }, [setValue, runAiBookingParser]);

  const setRelativeDate = (daysAhead: number) => {
    const iso = getUkLocalIsoDate(daysAhead);
    setValue("date", iso, { shouldValidate: true });
    if (!endDateValue || endDateValue < iso) {
      setValue("endDate", iso, { shouldValidate: true });
    }
  };

  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newStart = e.target.value;
    setValue("date", newStart, { shouldValidate: true });
    if (!endDateValue || endDateValue < newStart) {
      setValue("endDate", newStart, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: BookingFormValues) => {
    setLoading(true);
    setApiError(null);

    const payload = {
      ...values,
      efwdFormat: values.brand === "E-FWD" ? values.efwdFormat : undefined,
      deliverables: values.deliverables?.trim() || undefined,
      staffMasterUrl: values.staffMasterUrl?.trim() || undefined,
      meetingTranscriptUrl: values.meetingTranscriptUrl?.trim() || undefined,
      meetingNotes: values.meetingNotes?.trim() || undefined,
    };

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errorData?.error || "Submission failed.");
      }

      const result = (await response.json()) as BookingSubmissionResult;
      setSubmission(result);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setApiError(err.message);
      } else {
        setApiError("Transmission failure.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (submission) {
    return (
      <BookingSuccess
        data={submission}
        onReset={() => {
          reset();
          setAiPrompt("");
          setAiAppliedSummary(null);
          setAiMissingInfo([]);
          setSubmission(null);
        }}
      />
    );
  }

  return (
    <form className={styles.formWrapper} onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className={styles.header}>
        <span className={styles.kicker}>Energy Voice &amp; E-FWD Production Desk</span>
        <h1 className={styles.title}>New Video &amp; Event Booking</h1>
        <p className={styles.subtitle}>
          Auto-fill from an email or shoot summary below, or complete the desk sections directly.
        </p>
      </div>

      <section className={styles.intakeBar}>
        <div className={styles.intakeHeader}>
          <h2 className={styles.intakeTitle}>Auto-Fill from Brief</h2>
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor="ai-booking-prompt" className={styles.label}>
            Paste Shoot Summary, Email Snippet, or Plain-English Request
          </label>
          <textarea
            id="ai-booking-prompt"
            rows={2}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder='e.g. "New Big Step FWD on December 15 with OSSO, no photographer needed, at 3T base in Aberdeen"'
            className={styles.textarea}
          />
        </div>

        {aiError && (
          <div role="alert" className="desk-banner desk-banner-danger">
            {aiError}
          </div>
        )}

        {aiAppliedSummary && (
          <div role="status" className="desk-banner desk-banner-success" style={{ fontWeight: 600 }}>
            {aiAppliedSummary}
          </div>
        )}

        {aiMissingInfo.length > 0 && (
          <div className="desk-banner desk-banner-warning">
            <strong>Verify Before Submitting:</strong>
            <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
              {aiMissingInfo.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <button
            type="button"
            disabled={aiBusy || aiPrompt.trim().length < 6}
            onClick={() => runAiBookingParser(aiPrompt)}
            className={styles.buttonPrimary}
          >
            {aiBusy ? "Drafting Booking..." : "Populate Form Fields"}
          </button>
        </div>
      </section>

      {apiError && (
        <div role="alert" className={styles.errorBanner}>
          {apiError}
        </div>
      )}

      <section className={styles.deskSection}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>1. Production Brief &amp; Series</h2>
          <span className={styles.sectionDescription}>
            Brand, commercial/editorial scope, format, and requester details
          </span>
        </div>

        <div className={styles.sectionBody}>
          <div className={styles.fieldGroup}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <label htmlFor="field-companyName" className={styles.label}>
                Company
              </label>
              {matchedMember && (
                <a
                  href={`/members/${encodeURIComponent(matchedMember.slug)}`}
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "var(--color-primary)",
                    textDecoration: "underline",
                  }}
                >
                  Open {matchedMember.companyName} Hub &rarr;
                </a>
              )}
            </div>
            <select
              id="field-companyName"
              {...register("companyName" as never)}
              className={styles.select}
            >
              <option value="">Select a listed company...</option>
              {membersList.map((m: MemberRecord) => (
                <option key={m.id} value={m.companyName}>
                  {m.companyName}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.grid3}>
            <div className={styles.fieldGroup}>
              <label htmlFor="field-classification" className={styles.label}>
                Scope <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <select
                id="field-classification"
                aria-required="true"
                aria-invalid={!!errors.classification}
                {...register("classification")}
                className={`${styles.select} ${errors.classification ? styles.inputError : ""}`}
              >
                {CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {errors.classification && (
                <span role="alert" className={styles.errorMessage}>{errors.classification.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="field-brand" className={styles.label}>
                Brand <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <select
                id="field-brand"
                aria-required="true"
                aria-invalid={!!errors.brand}
                {...register("brand")}
                onChange={(e) => {
                  const nextBrand = e.target.value as BookingFormValues["brand"];
                  setValue("brand", nextBrand, { shouldValidate: true });
                  if (nextBrand !== "E-FWD") {
                    setValue("efwdFormat", "", { shouldValidate: true });
                  }
                  const allowedTypes = getBookingTypesForBrand(nextBrand);
                  const nextType = allowedTypes.includes(selectedBookingType)
                    ? selectedBookingType
                    : allowedTypes[0];
                  setValue("bookingType", nextType, { shouldValidate: true });

                  if (nextBrand === "Bunkered" && nextType === "Podcast") {
                    setValue("locationMode", "Riverside/Zencastr", { shouldValidate: true });
                    setValue("locationAddress", "", { shouldValidate: true });
                  } else if (nextBrand === "Scots Mag" && nextType === "Podcast") {
                    setValue("locationMode", "Dundee Studio", { shouldValidate: true });
                    setValue(
                      "locationAddress",
                      getDefaultAddressForLocationMode("Dundee Studio"),
                      { shouldValidate: true }
                    );
                  }
                }}
                className={`${styles.select} ${errors.brand ? styles.inputError : ""}`}
              >
                {BRANDS.map((brand) => (
                  <option key={brand} value={brand}>{brand}</option>
                ))}
              </select>
              {errors.brand && (
                <span role="alert" className={styles.errorMessage}>{errors.brand.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="field-bookingType" className={styles.label}>
                Booking Type <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <select
                id="field-bookingType"
                aria-required="true"
                aria-invalid={!!errors.bookingType}
                {...register("bookingType")}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setValue("bookingType", nextType, { shouldValidate: true });
                  if (selectedBrand === "Bunkered" && nextType === "Podcast") {
                    setValue("locationMode", "Riverside/Zencastr", { shouldValidate: true });
                    setValue("locationAddress", "", { shouldValidate: true });
                  } else if (selectedBrand === "Scots Mag" && nextType === "Podcast") {
                    setValue("locationMode", "Dundee Studio", { shouldValidate: true });
                    setValue(
                      "locationAddress",
                      getDefaultAddressForLocationMode("Dundee Studio"),
                      { shouldValidate: true }
                    );
                  }
                }}
                className={`${styles.select} ${errors.bookingType ? styles.inputError : ""}`}
              >
                {getBookingTypesForBrand(selectedBrand).map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              {errors.bookingType && (
                <span role="alert" className={styles.errorMessage}>{errors.bookingType.message}</span>
              )}
            </div>
          </div>

          {selectedBrand === "E-FWD" && (
            <div className={styles.fieldGroup}>
              <label htmlFor="field-efwdFormat" className={styles.label}>
                E-FWD Series / Format <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <select
                id="field-efwdFormat"
                aria-required="true"
                aria-invalid={!!errors.efwdFormat}
                {...register("efwdFormat")}
                className={`${styles.select} ${errors.efwdFormat ? styles.inputError : ""}`}
              >
                <option value="">Select an E-FWD format...</option>
                {EFWD_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
              {errors.efwdFormat && (
                <span role="alert" className={styles.errorMessage}>{errors.efwdFormat.message}</span>
              )}
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="field-bookingDetails" className={styles.label}>
              Booking Details &amp; Editorial Brief <span className={styles.required} aria-hidden="true">*</span>
            </label>
            <textarea
              id="field-bookingDetails"
              rows={4}
              aria-required="true"
              aria-invalid={!!errors.bookingDetails}
              placeholder="Provide full details of the booking, event, interview, podcast or filming request."
              {...register("bookingDetails")}
              className={`${styles.textarea} ${errors.bookingDetails ? styles.inputError : ""}`}
            />
            {errors.bookingDetails && (
              <span role="alert" className={styles.errorMessage}>{errors.bookingDetails.message}</span>
            )}
          </div>

          <hr className={styles.divider} />

          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label htmlFor="field-requesterName" className={styles.label}>
                Requester Name <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <input
                id="field-requesterName"
                type="text"
                placeholder="Full Name"
                aria-required="true"
                aria-invalid={!!errors.requesterName}
                {...register("requesterName")}
                className={`${styles.input} ${errors.requesterName ? styles.inputError : ""}`}
              />
              {errors.requesterName && (
                <span role="alert" className={styles.errorMessage}>{errors.requesterName.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="field-requesterEmail" className={styles.label}>
                Requester Email <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <input
                id="field-requesterEmail"
                type="email"
                placeholder="name@dcthomson.co.uk"
                aria-required="true"
                aria-invalid={!!errors.requesterEmail}
                {...register("requesterEmail")}
                className={`${styles.input} ${errors.requesterEmail ? styles.inputError : ""}`}
              />
              {errors.requesterEmail && (
                <span role="alert" className={styles.errorMessage}>{errors.requesterEmail.message}</span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className={styles.deskSection}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>2. Schedule &amp; Location</h2>
          <span className={styles.sectionDescription}>
            Single or multi-day dates, 24-hour call times, and shoot venue
          </span>
        </div>

        <div className={styles.sectionBody}>
          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <div className={styles.labelRow}>
                <label htmlFor="field-startDate" className={styles.label}>
                  Start Date <span className={styles.required} aria-hidden="true">*</span>
                </label>
                <div className={styles.quickDateGroup}>
                  <button
                    type="button"
                    onClick={() => setRelativeDate(0)}
                    className={styles.quickDateBtn}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelativeDate(1)}
                    className={styles.quickDateBtn}
                  >
                    Tmrw
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelativeDate(7)}
                    className={styles.quickDateBtn}
                  >
                    +1 Wk
                  </button>
                </div>
              </div>
              <input
                id="field-startDate"
                type="date"
                aria-required="true"
                aria-invalid={!!errors.date}
                {...register("date")}
                onChange={handleStartDateChange}
                className={`${styles.input} tabular-nums ${errors.date ? styles.inputError : ""}`}
              />
              {errors.date && (
                <span role="alert" className={styles.errorMessage}>{errors.date.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="field-endDate" className={styles.label}>
                End Date <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <input
                id="field-endDate"
                type="date"
                min={startDateValue}
                aria-required="true"
                aria-invalid={!!errors.endDate}
                {...register("endDate")}
                className={`${styles.input} tabular-nums ${errors.endDate ? styles.inputError : ""}`}
              />
              {errors.endDate && (
                <span role="alert" className={styles.errorMessage}>{errors.endDate.message}</span>
              )}
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label htmlFor="field-startTime" className={styles.label}>
                Start Time (24h) <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <input
                id="field-startTime"
                type="time"
                list="time-options-24h"
                step="900"
                min="00:00"
                max="23:59"
                aria-required="true"
                aria-invalid={!!errors.startTime}
                {...register("startTime")}
                className={`${styles.input} tabular-nums ${errors.startTime ? styles.inputError : ""}`}
              />
              {errors.startTime && (
                <span role="alert" className={styles.errorMessage}>{errors.startTime.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="field-endTime" className={styles.label}>
                End Time (24h) <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <input
                id="field-endTime"
                type="time"
                list="time-options-24h"
                step="900"
                min="00:00"
                max="23:59"
                aria-required="true"
                aria-invalid={!!errors.endTime}
                {...register("endTime")}
                className={`${styles.input} tabular-nums ${errors.endTime ? styles.inputError : ""}`}
              />
              {errors.endTime && (
                <span role="alert" className={styles.errorMessage}>{errors.endTime.message}</span>
              )}
            </div>
          </div>

          <datalist id="time-options-24h">
            {TIME_SLOTS.map((slot) => (
              <option key={slot} value={slot} />
            ))}
          </datalist>

          {scheduleOverlaps.length > 0 && (
            <div role="status" className="desk-banner desk-banner-warning">
              <strong>
                Schedule Overlap Notice ({scheduleOverlaps.length} existing{" "}
                {scheduleOverlaps.length === 1 ? "booking" : "bookings"} during this window):
              </strong>
              <ul style={{ margin: "4px 0 0 18px", padding: 0 }}>
                {scheduleOverlaps.map((item) => (
                  <li key={item.reference}>
                    <strong>{item.reference}</strong> ({item.status}) — {item.brand} ·{" "}
                    {item.bookingType} on {formatDisplayDate(item.date)} ({item.timeRange},{" "}
                    {item.locationLabel})
                  </li>
                ))}
              </ul>
            </div>
          )}

          <hr className={styles.divider} />

          <div className={styles.fieldGroup}>
            <label htmlFor="field-locationMode" className={styles.label}>
              Location Arrangement <span className={styles.required} aria-hidden="true">*</span>
            </label>
            <select
              id="field-locationMode"
              aria-required="true"
              {...register("locationMode")}
              onChange={(e) => {
                const nextMode = e.target.value as BookingFormValues["locationMode"];
                setValue("locationMode", nextMode, { shouldValidate: true });
                const presetAddress = getDefaultAddressForLocationMode(nextMode);
                if (presetAddress) {
                  setValue("locationAddress", presetAddress, { shouldValidate: true });
                } else if (isRemoteLocationMode(nextMode)) {
                  setValue("locationAddress", "", { shouldValidate: true });
                }
              }}
              className={styles.select}
            >
              {LOCATION_MODES.map((mode) => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
          </div>

          {STUDIO_LOCATION_ADDRESSES[selectedLocationMode] && (
            <div className={styles.fieldGroup}>
              <label htmlFor="field-studioAddress" className={styles.label}>
                Office / Studio Address
              </label>
              <input
                id="field-studioAddress"
                type="text"
                {...register("locationAddress")}
                className={styles.input}
              />
            </div>
          )}

          {selectedLocationMode === "Physical Location" && (
            <div className={styles.fieldGroup}>
              <label htmlFor="field-locationAddress" className={styles.label}>
                Shoot Address / Venue Search <span className={styles.required} aria-hidden="true">*</span>
              </label>
              <Controller
                name="locationAddress"
                control={control}
                render={({ field }) => (
                  <LocationSearch
                    initialAddress={field.value}
                    onSelectLocation={({ address, lat, lon }) => {
                      setValue("locationAddress", address, { shouldValidate: true });
                      if (lat !== undefined) setValue("locationLatitude", lat);
                      if (lon !== undefined) setValue("locationLongitude", lon);
                    }}
                    error={errors.locationAddress?.message}
                  />
                )}
              />
              {errors.locationAddress && (
                <span role="alert" className={styles.errorMessage}>{errors.locationAddress.message}</span>
              )}
            </div>
          )}
        </div>
      </section>

      <section className={styles.deskSection}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>3. Crew &amp; Deliverables</h2>
          <span className={styles.sectionDescription}>
            Stills photography coverage, expected video deliverables, and access notes
          </span>
        </div>

        <div className={styles.sectionBody}>
          <label htmlFor="field-photographerRequired" className={styles.checkboxContainer}>
            <input
              id="field-photographerRequired"
              type="checkbox"
              className={styles.checkbox}
              {...register("photographerRequired")}
            />
            <div>
              <div className={styles.checkboxLabel}>Photographer Required (Eve Conroy)</div>
              <div className={styles.checkboxHelp}>
                Request dedicated stills photographer alongside video production
              </div>
            </div>
          </label>

          {photographerConflicts.length > 0 && (
            <div role="alert" className="desk-banner desk-banner-danger" style={{ fontWeight: 600 }}>
              Photographer Conflict: Eve Conroy is already requested on{" "}
              {photographerConflicts
                .map(
                  (c) =>
                    `${c.reference} [${c.status}] (${formatDisplayDate(c.date)}, ${c.timeRange})`
                )
                .join("; ")}
              .
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="field-deliverables" className={styles.label}>
              Expected Deliverables (Optional)
            </label>
            <textarea
              id="field-deliverables"
              rows={2}
              aria-invalid={!!errors.deliverables}
              placeholder="e.g. 1x 3-min main interview cut (16:9), 3x 30s social reels (9:16), full podcast audio + video master..."
              {...register("deliverables")}
              className={`${styles.textarea} ${errors.deliverables ? styles.inputError : ""}`}
            />
            {errors.deliverables && (
              <span role="alert" className={styles.errorMessage}>{errors.deliverables.message}</span>
            )}
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="field-notes" className={styles.label}>
              Logistical &amp; Access Notes (Optional)
            </label>
            <textarea
              id="field-notes"
              rows={2}
              placeholder="Speaker names, call-in URLs, security access requirements, or equipment constraints..."
              {...register("notes")}
              className={styles.textarea}
            />
          </div>
        </div>
      </section>

      <details className={styles.optionalDetails}>
        <summary className={styles.optionalSummary}>
          <span>4. Reference Links &amp; Meeting Transcripts</span>
          <span className={styles.optionalHint}>Optional — SharePoint, Teams recap, or call notes</span>
        </summary>

        <div className={styles.sectionBody}>
          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label htmlFor="field-staffMasterUrl" className={styles.label}>
                Staff Master SharePoint Link
              </label>
              <input
                id="field-staffMasterUrl"
                type="url"
                placeholder="https://dcthomson.sharepoint.com/..."
                aria-invalid={!!errors.staffMasterUrl}
                {...register("staffMasterUrl")}
                className={`${styles.input} ${errors.staffMasterUrl ? styles.inputError : ""}`}
              />
              {errors.staffMasterUrl && (
                <span role="alert" className={styles.errorMessage}>{errors.staffMasterUrl.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor="field-meetingTranscriptUrl" className={styles.label}>
                Meeting Transcript / Teams Recap Link
              </label>
              <input
                id="field-meetingTranscriptUrl"
                type="url"
                placeholder="https://dcthomson.sharepoint.com/..."
                aria-invalid={!!errors.meetingTranscriptUrl}
                {...register("meetingTranscriptUrl")}
                className={`${styles.input} ${errors.meetingTranscriptUrl ? styles.inputError : ""}`}
              />
              {errors.meetingTranscriptUrl && (
                <span role="alert" className={styles.errorMessage}>{errors.meetingTranscriptUrl.message}</span>
              )}
            </div>
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="field-meetingNotes" className={styles.label}>
              Pasted Meeting Notes / Transcript Excerpts
            </label>
            <textarea
              id="field-meetingNotes"
              rows={3}
              aria-invalid={!!errors.meetingNotes}
              placeholder="Paste Teams meeting summary or key decisions from planning calls..."
              {...register("meetingNotes")}
              className={`${styles.textarea} ${errors.meetingNotes ? styles.inputError : ""}`}
            />
            {errors.meetingNotes && (
              <span role="alert" className={styles.errorMessage}>{errors.meetingNotes.message}</span>
            )}
          </div>
        </div>
      </details>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.buttonSecondary}
          disabled={loading}
          onClick={() => reset()}
        >
          Reset Form
        </button>
        <button type="submit" className={styles.buttonPrimary} disabled={loading}>
          {loading ? "Submitting..." : "Submit Booking Request"}
        </button>
      </div>
    </form>
  );
}
