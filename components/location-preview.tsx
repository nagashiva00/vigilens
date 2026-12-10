"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Place } from "@/components/location-map";

const LocationMap = dynamic(() => import("@/components/location-map"), { ssr: false });

export function LocationPreview({ position }: { position: Place }) {
  const [opened, setOpened] = useState(false);
  return (
    <div className="mt-3 grid gap-2">
      <button className="text-link justify-self-start text-sm" type="button" aria-expanded={opened} onClick={() => setOpened((open) => !open)}>{opened ? "Hide location map" : "Show location map"}</button>
      {opened && <LocationMap position={position} />}
    </div>
  );
}
