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

  useEffect(() => {
    if (!userTyped && initialAddress !== query) {
      setQuery(initialAddress);
      setIsOpen(false);
      if (!initialAddress) {
        setCoordinates(null);
        setResults([]);
      }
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
    if (!query || query.trim().length < 2) {
      setResults([]);
      if (!query.trim()) setIsOpen(false);
      return;
    }

    if (userTyped) {
      setIsOpen(true);
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const gbResponse = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(
            query.trim()
          )}&countrycodes=gb&limit=6`
        );
        let data: SearchResult[] = [];
        if (gbResponse.ok) {
          data = (await gbResponse.json()) as SearchResult[];
        }
        if (!Array.isArray(data) || data.length === 0) {
          const fallbackRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(
              query.trim()
            )}&limit=6`
          );
          if (fallbackRes.ok) {
            data = (await fallbackRes.json()) as SearchResult[];
          }
        }

        const safeList = Array.isArray(data) ? data : [];
        setResults(safeList);

        if (userTyped) {
          setIsOpen(true);
        } else if (safeList.length > 0) {
          const lat = parseFloat(safeList[0].lat);
          const lon = parseFloat(safeList[0].lon);
          if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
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
        if (userTyped) setIsOpen(true);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, userTyped]);

  const handleSelect = (item: SearchResult) => {
    setQuery(item.display_name);
    setUserTyped(false);
    setIsOpen(false);
    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);
    if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
      setCoordinates({ lat, lon });
      onSelectLocation({
        address: item.display_name,
        lat,
        lon,
      });
    } else {
      onSelectLocation({ address: item.display_name });
    }
  };

  return (
    <div className={styles.container} ref={containerRef}>
      <div className={styles.searchRow}>
        <input
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          className={styles.searchInput}
          placeholder="Search street, postcode or venue name..."
          value={query}
          onFocus={() => {
            if (query.trim().length >= 2) {
              setIsOpen(true);
            }
          }}
          onChange={(e) => {
            const val = e.target.value;
            setUserTyped(true);
            setQuery(val);
            if (val.trim().length >= 2) {
              setIsOpen(true);
            }
            onSelectLocation({ address: val });
          }}
          style={error ? { borderColor: "var(--color-error)" } : {}}
        />
        {loading && <span className={styles.spinner}>Searching...</span>}
      </div>

      {isOpen && query.trim().length >= 2 && (
        <ul role="listbox" className={styles.dropdown}>
          {results.length > 0 ? (
            results.map((item) => (
              <li
                key={item.place_id}
                role="option"
                aria-selected={false}
                className={styles.dropdownItem}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
              >
                {item.display_name}
              </li>
            ))
          ) : (
            <li
              className={styles.dropdownItem}
              style={{ color: "var(--color-text-subtle)", cursor: "default" }}
            >
              {loading
                ? "Searching locations..."
                : `No matching places found — keep typing or use "${query.trim()}" directly.`}
            </li>
          )}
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
