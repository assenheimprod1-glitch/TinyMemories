import { BookHeart } from "lucide-react";
export function Brand({ subtitle }: { subtitle?: string }) {
  return <span className="brand"><span className="brand-mark"><BookHeart size={23} strokeWidth={1.8} /></span><span className="brand-copy"><b dir="ltr">Tiny Memories<span>.</span></b>{subtitle && <small>{subtitle}</small>}</span></span>;
}
