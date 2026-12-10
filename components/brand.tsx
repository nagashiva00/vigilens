import { MapPin } from "lucide-react";

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-[#dceddf] text-[#1c614b]">
        <MapPin size={20} aria-hidden="true" />
      </span>
      Vigilens
    </span>
  );
}
