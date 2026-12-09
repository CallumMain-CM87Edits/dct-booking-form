"use client";

import React, { useState, useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import styles from "./booking-form.module.css";
import {
  bookingFormSchema,
  BookingFormValues,
  BookingSubmissionResult,
  CLASSIFICATIONS,
  BRANDS,
  BOOKING_TYPES,
  EFWD_FORMATS,
  LOCATION_MODES,
} from "@/types/booking";
import { LocationSearch } from "./location-search";
import { BookingSuccess } from "./booking-success";

const TIME_SLOTS = [
  "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00"
];

export function BookingForm() {
  const [submission, setSubmission] = useState<BookingSubmissionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const getTodayISO = () => new Date().toISOString().split("T")[0];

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
      date: getTodayISO(),
      endDate: getTodayISO(),
      startTime: "09:00",
      endTime: "17:00",
      locationMode: "Online Only",
      photographerRequired: false,
      additionalStaff: [],
      notes: "",
    },
  });

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          setValue("requesterName", data.user.name);
          setValue("requesterEmail", data.user.email);
        }
      })
      .catch(() => {});
  }, [setValue]);

  const selectedBrand = watch("brand");
  const selectedLocationMode = watch("locationMode");
  const startDateValue = watch("date");
  const endDateValue = watch("endDate");

  const setRelativeDate = (daysAhead: number) => {
    const target = new Date();
    target.setDate(target.getDate() + daysAhead);
    const iso = target.toISOString().split("T")[0];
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
    };

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Submission failed.");
      }

      const result: BookingSubmissionResult = await response.json();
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
          setSubmission(null);
        }}
      />
    );
  }

  return (
    <form className={styles.formWrapper} onSubmit={handleSubmit(onSubmit)}>
      <div className={styles.header}>
        <h1 className={styles.title}>Energy Video Booking Form</h1>
        <p className={styles.subtitle}>
          Schedule single-day or multi-day filming, podcast recording, and studio sessions for Energy Voice and E-FWD.
        </p>
      </div>

      {apiError && <div className={styles.errorBanner}>{apiError}</div>}

      {/* Classification */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Project Classification</div>
          <div className={styles.cardDescription}>Specify commercial sponsorship or editorial work</div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.fieldGroup}>
            <label className={styles.label}>
              Scope <span className={styles.required}>*</span>
            </label>
            <select
              {...register("classification")}
              className={`${styles.select} ${errors.classification ? styles.inputError : ""}`}
            >
              {CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {errors.classification && (
              <span className={styles.errorMessage}>{errors.classification.message}</span>
            )}
          </div>
        </div>
      </section>

      {/* Requester Information */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Requester Information</div>
          <div className={styles.cardDescription}>Contact identity for schedule confirmations</div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Requester Name <span className={styles.required}>*</span>
              </label>
              <input
                type="text"
                placeholder="Full Name"
                {...register("requesterName")}
                className={`${styles.input} ${errors.requesterName ? styles.inputError : ""}`}
              />
              {errors.requesterName && (
                <span className={styles.errorMessage}>{errors.requesterName.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Requester Email <span className={styles.required}>*</span>
              </label>
              <input
                type="email"
                placeholder="name@dcthomson.co.uk"
                {...register("requesterEmail")}
                className={`${styles.input} ${errors.requesterEmail ? styles.inputError : ""}`}
              />
              {errors.requesterEmail && (
                <span className={styles.errorMessage}>{errors.requesterEmail.message}</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Booking Information */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Booking Information</div>
          <div className={styles.cardDescription}>Publication brand and production scope</div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Brand <span className={styles.required}>*</span>
              </label>
              <select
                {...register("brand")}
                onChange={(e) => {
                  const nextBrand = e.target.value as BookingFormValues["brand"];
                  setValue("brand", nextBrand, { shouldValidate: true });
                  if (nextBrand !== "E-FWD") {
                    setValue("efwdFormat", "", { shouldValidate: true });
                  }
                }}
                className={`${styles.select} ${errors.brand ? styles.inputError : ""}`}
              >
                {BRANDS.map((brand) => (
                  <option key={brand} value={brand}>{brand}</option>
                ))}
              </select>
              {errors.brand && <span className={styles.errorMessage}>{errors.brand.message}</span>}
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Booking Type <span className={styles.required}>*</span>
              </label>
              <select
                {...register("bookingType")}
                className={`${styles.select} ${errors.bookingType ? styles.inputError : ""}`}
              >
                {BOOKING_TYPES.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
              {errors.bookingType && (
                <span className={styles.errorMessage}>{errors.bookingType.message}</span>
              )}
            </div>
          </div>

          {selectedBrand === "E-FWD" && (
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                E-FWD Series / Format <span className={styles.required}>*</span>
              </label>
              <select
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
                <span className={styles.errorMessage}>{errors.efwdFormat.message}</span>
              )}
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label className={styles.label}>
              Booking Details <span className={styles.required}>*</span>
            </label>
            <textarea
              rows={4}
              placeholder="Provide full details of the booking, event, interview, podcast or filming request."
              {...register("bookingDetails")}
              className={`${styles.textarea} ${errors.bookingDetails ? styles.inputError : ""}`}
            />
            {errors.bookingDetails && (
              <span className={styles.errorMessage}>{errors.bookingDetails.message}</span>
            )}
          </div>
        </div>
      </section>

      {/* Schedule (Multi-Day Support) */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Schedule</div>
          <div className={styles.cardDescription}>
            Select start and end dates (set identical dates for single-day shoots) and daily call times
          </div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <label className={styles.label}>
                  Start Date <span className={styles.required}>*</span>
                </label>
                <div style={{ display: "flex", gap: "4px" }}>
                  <button
                    type="button"
                    onClick={() => setRelativeDate(0)}
                    style={{ fontSize: "11px", border: "none", background: "var(--color-primary-light)", color: "var(--color-primary)", padding: "2px 6px", borderRadius: "3px", cursor: "pointer" }}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelativeDate(1)}
                    style={{ fontSize: "11px", border: "none", background: "var(--color-primary-light)", color: "var(--color-primary)", padding: "2px 6px", borderRadius: "3px", cursor: "pointer" }}
                  >
                    Tmrw
                  </button>
                  <button
                    type="button"
                    onClick={() => setRelativeDate(7)}
                    style={{ fontSize: "11px", border: "none", background: "var(--color-primary-light)", color: "var(--color-primary)", padding: "2px 6px", borderRadius: "3px", cursor: "pointer" }}
                  >
                    +1 Wk
                  </button>
                </div>
              </div>
              <input
                type="date"
                {...register("date")}
                onChange={handleStartDateChange}
                className={`${styles.input} ${errors.date ? styles.inputError : ""}`}
              />
              {errors.date && <span className={styles.errorMessage}>{errors.date.message}</span>}
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                End Date <span className={styles.required}>*</span>
              </label>
              <input
                type="date"
                min={startDateValue}
                {...register("endDate")}
                className={`${styles.input} ${errors.endDate ? styles.inputError : ""}`}
              />
              {errors.endDate && <span className={styles.errorMessage}>{errors.endDate.message}</span>}
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Start Time <span className={styles.required}>*</span>
              </label>
              <input
                type="time"
                list="time-options"
                step="900"
                {...register("startTime")}
                className={`${styles.input} ${errors.startTime ? styles.inputError : ""}`}
              />
              {errors.startTime && (
                <span className={styles.errorMessage}>{errors.startTime.message}</span>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                End Time <span className={styles.required}>*</span>
              </label>
              <input
                type="time"
                list="time-options"
                step="900"
                {...register("endTime")}
                className={`${styles.input} ${errors.endTime ? styles.inputError : ""}`}
              />
              {errors.endTime && (
                <span className={styles.errorMessage}>{errors.endTime.message}</span>
              )}
            </div>
          </div>

          <datalist id="time-options">
            {TIME_SLOTS.map((slot) => (
              <option key={slot} value={slot} />
            ))}
          </datalist>
        </div>
      </section>

      {/* Location */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Location</div>
          <div className={styles.cardDescription}>Remote session or physical shoot venue</div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.fieldGroup}>
            <label className={styles.label}>
              Arrangement <span className={styles.required}>*</span>
            </label>
            <select
              {...register("locationMode")}
              className={styles.select}
            >
              {LOCATION_MODES.map((mode) => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
          </div>

          {selectedLocationMode === "Physical Location" && (
            <div className={styles.fieldGroup}>
              <label className={styles.label}>
                Shoot Address / Venue Search <span className={styles.required}>*</span>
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
                <span className={styles.errorMessage}>{errors.locationAddress.message}</span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Resources */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Resources</div>
          <div className={styles.cardDescription}>Photography crew allocation</div>
        </div>
        <div className={styles.cardContent}>
          <label className={styles.checkboxContainer}>
            <input
              type="checkbox"
              className={styles.checkbox}
              {...register("photographerRequired")}
            />
            <div>
              <div className={styles.checkboxLabel}>Photographer Required</div>
              <div className={styles.checkboxHelp}>Request dedicated stills photographer alongside video production</div>
            </div>
          </label>
        </div>
      </section>

      {/* Notes */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardTitle}>Notes</div>
          <div className={styles.cardDescription}>Logistical details or external guest links</div>
        </div>
        <div className={styles.cardContent}>
          <div className={styles.fieldGroup}>
            <label className={styles.label}>Additional Notes (Optional)</label>
            <textarea
              rows={3}
              placeholder="Add speaker names, call-in URLs, security access requirements, or equipment constraints..."
              {...register("notes")}
              className={styles.textarea}
            />
          </div>
        </div>
      </section>

      {/* Submission Actions */}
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
