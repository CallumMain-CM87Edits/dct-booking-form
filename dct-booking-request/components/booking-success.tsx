"use client";

import React from "react";
import styles from "./booking-success.module.css";
import { BookingSubmissionResult } from "@/types/booking";
import { Check } from "lucide-react";

interface BookingSuccessProps {
  data: BookingSubmissionResult;
  onReset: () => void;
}

export function BookingSuccess({ data, onReset }: BookingSuccessProps) {
  const isMultiDay = data.endDate && data.endDate !== data.date;

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <div className={styles.successBadge}>
          <Check size={28} />
        </div>
        <h2 className={styles.title}>Booking submitted successfully.</h2>
        <p className={styles.subtitle}>
          The request has been routed to the production queue.
        </p>
      </div>

      <div className={styles.referenceBox}>
        <div>
          <div className={styles.referenceLabel}>Booking Reference</div>
          <div className={styles.referenceValue}>{data.reference}</div>
        </div>
        <div style={{ fontSize: "12px", color: "var(--color-text-subtle)" }}>
          {data.classification}
        </div>
      </div>

      <div className={styles.detailsGrid}>
        <div className={styles.detailItem}>
          <span className={styles.detailLabel}>Brand</span>
          <span className={styles.detailText}>{data.brand}</span>
        </div>

        <div className={styles.detailItem}>
          <span className={styles.detailLabel}>Booking Type</span>
          <span className={styles.detailText}>{data.bookingType}</span>
        </div>

        <div className={styles.detailItem}>
          <span className={styles.detailLabel}>{isMultiDay ? "Date Range" : "Date"}</span>
          <span className={styles.detailText}>
            {isMultiDay ? `${data.date} to ${data.endDate}` : data.date}
          </span>
        </div>

        <div className={styles.detailItem}>
          <span className={styles.detailLabel}>Time Window</span>
          <span className={styles.detailText}>{data.timeRange}</span>
        </div>

        <div className={styles.detailItem} style={{ gridColumn: "span 2" }}>
          <span className={styles.detailLabel}>Arrangement / Location</span>
          <span className={styles.detailText}>
            {data.locationMode === "Online Only"
              ? "Online Only"
              : data.locationAddress || "Physical Shoot"}
          </span>
        </div>
      </div>

      <div className={styles.detailsBlock}>
        <span className={styles.detailLabel}>Booking Details</span>
        <div className={styles.detailsContent}>{data.bookingDetails}</div>
      </div>

      <div className={styles.buttonContainer}>
        <button className={styles.buttonSecondary} onClick={onReset}>
          Create Another Booking
        </button>
      </div>
    </div>
  );
}
