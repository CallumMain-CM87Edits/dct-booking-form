"use client";

import React, { useState, useEffect, useRef } from "react";
import styles from "./location-search.module.css";

interface LocationSearchProps {
  initialAddress?: string;
  onSelectLocation: (data: { address: string; lat?: number; lon?: number }) => void;
  error?: string;
}

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function LocationSearch({
  initialAddress = "",
  onSelectLocation,
  error,
}: LocationSearchProps) {
  const [query, setQuery] = useState(initialAddress);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [userTyped, setUserTyped] = useState(false);
  const [coordinates, setCoordinates] = useState<{ lat: number; lon: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync query when initialAddress is populated programmatically (e.g., by AI)
  useEffect(() => {
    if (initialAddress !== query) {
      setQuery(initialAddress);
      setUserTyped(false);
      setIsOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAddress]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!query || query.length < 3) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
            query
          )}&countrycodes=gb&limit=5`
        );
        if (response.ok) {
          const data: SearchResult[] = await response.json();
          setResults(data);

          if (userTyped) {
            setIsOpen(true);
          } else if (data.length > 0) {
            // Silently attach coordinates & map preview for AI-populated addresses
            // while keeping the clean venue label in the input
            const lat = parseFloat(data[0].lat);
            const lon = parseFloat(data[0].lon);
            setCoordinates({ lat, lon });
            onSelectLocation({
              address: query,
              lat,
              lon,
            });
          }
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, userTyped]);

  const handleSelect = (item: SearchResult) => {
    setQuery(item.display_name);
    setUserTyped(false);
    setIsOpen(false);
    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);
    setCoordinates({ lat, lon });
    onSelectLocation({
      address: item.display_name,
      lat,
      lon,
    });
  };

  return (
    <div className={styles.container} ref={containerRef}>
      <div className={styles.searchRow}>
        <input
          type="text"
          className={styles.searchInput}
          placeholder="Search street, postcode or venue name..."
          value={query}
          onChange={(e) => {
            setUserTyped(true);
            setQuery(e.target.value);
            onSelectLocation({ address: e.target.value });
          }}
          style={error ? { borderColor: "var(--color-error)" } : {}}
        />
        {loading && <span className={styles.spinner}>Searching...</span>}
      </div>

      {isOpen && results.length > 0 && (
        <ul className={styles.dropdown}>
          {results.map((item) => (
            <li
              key={item.place_id}
              className={styles.dropdownItem}
              onClick={() => handleSelect(item)}
            >
              {item.display_name}
            </li>
          ))}
        </ul>
      )}

      {coordinates && (
        <iframe
          title="Map Location Preview"
          className={styles.mapPreview}
          src={`https://www.openstreetmap.org/export/embed.html?bbox=${
            coordinates.lon - 0.005
          }%2C${coordinates.lat - 0.003}%2C${coordinates.lon + 0.005}%2C${
            coordinates.lat + 0.003
          }&layer=mapnik&marker=${coordinates.lat}%2C${coordinates.lon}`}
        />
      )}
    </div>
  );
}
