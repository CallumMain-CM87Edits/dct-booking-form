"use client";

import React, { useState, useEffect, useRef } from "react";
import styles from "./location-search.module.css";

interface LocationSearchProps {
  initialAddress?: string;
  onSelectLocation: (data: { address: string; lat?: number; lon?: number }) => void;
  error?: string;
}

interface SearchResult {
  place_id: string | number;
  display_name: string;
  lat: string;
  lon: string;
}

async function queryGeocoder(q: string): Promise<SearchResult[]> {
  const encoded = encodeURIComponent(q);

  // 1. Try OpenStreetMap Nominatim (UK biased, then global)
  try {
    const gbRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encoded}&countrycodes=gb&limit=6`,
      { headers: { Accept: "application/json" } }
    );
    if (gbRes.ok) {
      const gbData = (await gbRes.json()) as Array<{
        place_id?: string | number;
        display_name?: string;
        lat?: string;
        lon?: string;
      }>;
      if (Array.isArray(gbData) && gbData.length > 0) {
        return gbData
          .filter((item) => item.display_name && item.lat && item.lon)
          .map((item, i) => ({
            place_id: item.place_id ?? `nom-gb-${i}`,
            display_name: String(item.display_name),
            lat: String(item.lat),
            lon: String(item.lon),
          }));
      }
    }
  } catch {
    // Fall through to secondary geocoder
  }

  // 2. Fallback to Komoot Photon (OpenStreetMap geocoder, very fast & reliable)
  try {
    const photonRes = await fetch(
      `https://photon.komoot.io/api/?q=${encoded}&limit=6&lat=57.1497&lon=-2.0943`
    );
    if (photonRes.ok) {
      const photonJson = (await photonRes.json()) as {
        features?: Array<{
          properties?: {
            osm_id?: number;
            name?: string;
            street?: string;
            housenumber?: string;
            postcode?: string;
            city?: string;
            town?: string;
            county?: string;
            state?: string;
            country?: string;
          };
          geometry?: { coordinates?: [number, number] };
        }>;
      };
      const feats = Array.isArray(photonJson?.features) ? photonJson.features : [];
      if (feats.length > 0) {
        return feats
          .map((f, i) => {
            const p = f.properties || {};
            const coords = f.geometry?.coordinates;
            if (!coords || coords.length < 2) return null;
            const lon = Number(coords[0]);
            const lat = Number(coords[1]);
            if (Number.isNaN(lat) || Number.isNaN(lon)) return null;
            const parts = [
              p.name,
              p.housenumber && p.street ? `${p.housenumber} ${p.street}` : p.street,
              p.city || p.town,
              p.county || p.state,
              p.postcode,
              p.country,
            ].filter(Boolean);
            const label = Array.from(new Set(parts)).join(", ");
            if (!label) return null;
            return {
              place_id: p.osm_id ?? `ph-${i}`,
              display_name: label,
              lat: String(lat),
              lon: String(lon),
            };
          })
          .filter((x): x is SearchResult => x !== null);
      }
    }
  } catch {
    // Fall through
  }

  return [];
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
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      setResults([]);
      if (!trimmed) setIsOpen(false);
      return;
    }

    if (userTyped) {
      setIsOpen(true);
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const safeList = await queryGeocoder(trimmed);
        if (cancelled) return;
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
        if (!cancelled) {
          setResults([]);
          if (userTyped) setIsOpen(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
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
