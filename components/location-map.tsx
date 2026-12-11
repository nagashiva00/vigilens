"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLngExpression, Map, CircleMarker } from "leaflet";
import "leaflet/dist/leaflet.css";

export type Place = { lat: number; lng: number };

export default function LocationMap({ position, onPick }: { position: Place | null; onPick?: (place: Place) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const marker = useRef<CircleMarker | null>(null);
  const current = useRef(position);
  const callback = useRef(onPick);
  const [ready, setReady] = useState(false);

  useEffect(() => { callback.current = onPick; }, [onPick]);

  useEffect(() => {
    let canceled = false;
    void import("leaflet").then((L) => {
      if (canceled || !root.current) return;
      const start: LatLngExpression = current.current ? [current.current.lat, current.current.lng] : [20, 20];
      const view = L.map(root.current, { zoomControl: true, scrollWheelZoom: false }).setView(start, current.current ? 15 : 2);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(view);
      map.current = view;
      marker.current = L.circleMarker(start, { color: "#1c614b", fillOpacity: current.current ? 0.8 : 0, opacity: current.current ? 1 : 0 }).addTo(view);
      view.on("click", (event) => {
        const { lat, lng } = event.latlng.wrap();
        callback.current?.({ lat, lng });
      });
      setReady(true);
    });
    return () => { canceled = true; map.current?.remove(); map.current = null; marker.current = null; };
  }, []);

  useEffect(() => {
    current.current = position;
    if (!map.current || !marker.current) return;
    if (!position) {
      marker.current.setStyle({ opacity: 0, fillOpacity: 0 });
      return;
    }
    const point: LatLngExpression = [position.lat, position.lng];
    marker.current.setLatLng(point).setStyle({ opacity: 1, fillOpacity: 0.8 });
    map.current.setView(point, Math.max(map.current.getZoom(), 13));
  }, [position]);

  return <div className="grid gap-2">
    <div ref={root} role="region" className="relative z-0 h-64 overflow-hidden rounded-lg border border-[var(--border)]" aria-label={onPick ? "Map for choosing an issue location" : "Map showing the reported location"} />
    {onPick && <div>
      <button type="button" className="button button-secondary" disabled={!ready} onClick={() => {
        const center = map.current?.getCenter().wrap();
        if (center) onPick({ lat: center.lat, lng: center.lng });
      }}>Pin map center</button>
    </div>}
  </div>;
}
