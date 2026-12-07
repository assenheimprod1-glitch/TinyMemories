import Image from "next/image";

export function Brand({ subtitle }: { subtitle?: string }) {
  return <span className="brand">
    <Image className="brand-logo" src="/brand-logo.webp" width={468} height={307} alt="Tiny Memories" unoptimized />
    {subtitle && <small>{subtitle}</small>}
  </span>;
}
