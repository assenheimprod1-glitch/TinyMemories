import Image from "next/image";

export function Brand({ subtitle }: { subtitle?: string }) {
  return <span className="brand">
    <Image className="brand-mark" src="/icon-192.png" width={42} height={42} alt="" unoptimized />
    <span className="brand-copy">
      <Image className="brand-wordmark" src="/brand-wordmark.webp" width={350} height={66} alt="Tiny Memories" unoptimized />
      {subtitle && <small>{subtitle}</small>}
    </span>
  </span>;
}
