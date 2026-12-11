import Image from "next/image";

export function Brand() {
  return (
    <span className="inline-flex items-center gap-3 text-lg font-bold tracking-tight">
      <Image src="/vigilens-logo.png" width={48} height={48} alt="" className="size-12 rounded-full object-cover ring-1 ring-[#31758a]" />
      <span>Vigilens</span>
    </span>
  );
}
