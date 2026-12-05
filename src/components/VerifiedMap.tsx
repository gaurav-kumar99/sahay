"use client";

import { useEffect, useRef } from "react";
import type * as LeafletType from "leaflet";
import "leaflet/dist/leaflet.css";
import { Translations } from "@/i18n";
import { TriageItem } from "@/lib/types";
import { getVerifiedMapPins } from "@/lib/pipeline/mapPins";

interface VerifiedMapProps {
  items: TriageItem[];
  pinningItemId: string | null;
  onPlacePin: (itemId: string, lat: number, lng: number) => void;
  onCancelPinning: () => void;
  t: Translations;
}

const PRIORITY_COLOR: Record<TriageItem["priority"], string> = {
  Critical: "#dc2626",
  High: "#ea580c",
  Medium: "#eab308",
  Low: "#64748b",
};

export function VerifiedMap({
  items,
  pinningItemId,
  onPlacePin,
  onCancelPinning,
  t,
}: VerifiedMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletType.Map | null>(null);
  const layerGroupRef = useRef<LeafletType.LayerGroup | null>(null);
  const pinningIdRef = useRef<string | null>(pinningItemId);
  const onPlacePinRef = useRef(onPlacePin);

  pinningIdRef.current = pinningItemId;
  onPlacePinRef.current = onPlacePin;

  const pins = getVerifiedMapPins(items);
  const pinningItem = pinningItemId
    ? items.find((i) => i.id === pinningItemId)
    : undefined;

  useEffect(() => {
    let mounted = true;
    if (!containerRef.current || mapRef.current) return;

    import("leaflet").then((L) => {
      if (!mounted || !containerRef.current) return;

      const map = L.map(containerRef.current).setView([22.5726, 88.3639], 10);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);

      map.on("click", (e: LeafletType.LeafletMouseEvent) => {
        if (pinningIdRef.current) {
          onPlacePinRef.current(pinningIdRef.current, e.latlng.lat, e.latlng.lng);
        }
      });

      mapRef.current = map;
      layerGroupRef.current = group;
    });

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;

    import("leaflet").then((L) => {
      group.clearLayers();
      for (const pin of pins) {
        const marker = L.circleMarker([pin.lat, pin.lng], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: PRIORITY_COLOR[pin.priority],
          fillOpacity: 0.9,
        });

        // Build popup using textContent only (never raw HTML)
        const popupEl = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = `${pin.priority}: ${pin.locationLabel}`;
        const coords = document.createElement("div");
        coords.textContent = `${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`;
        popupEl.appendChild(title);
        popupEl.appendChild(coords);

        marker.bindPopup(popupEl);
        marker.addTo(group);
      }
    });
  }, [pins]);

  return (
    <section
      aria-label="Verified incident map"
      className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-white">
            {t.map.title}
          </h2>
          <p className="text-xs text-slate-400">{t.map.subtitle}</p>
        </div>
        <span className="text-xs text-slate-300 font-mono">
          {t.map.pinnedCount} {pins.length}
        </span>
      </div>

      {pinningItem && (
        <div
          role="status"
          className="bg-sky-950/80 border border-sky-700 text-sky-100 rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {t.map.selectingPrompt}{" "}
            <strong>
              {pinningItem.extraction.location?.value ?? pinningItem.maskedMessage.slice(0, 40)}
            </strong>
          </span>
          <button
            type="button"
            onClick={onCancelPinning}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer"
          >
            {t.map.cancelPin}
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className={`w-full h-64 sm:h-80 rounded-lg border border-slate-800 overflow-hidden z-0 ${
          pinningItem ? "cursor-crosshair ring-2 ring-sky-500" : ""
        }`}
      />

      {pins.length === 0 && (
        <p className="text-xs text-slate-400">{t.map.noPins}</p>
      )}
    </section>
  );
}
