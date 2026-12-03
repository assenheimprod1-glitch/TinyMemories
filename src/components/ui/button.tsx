import { Slot } from "@radix-ui/react-slot";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
export function Button({ asChild, variant = "primary", className, ...props }: ComponentProps<"button"> & { asChild?: boolean; variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const Component = asChild ? Slot : "button";
  return <Component data-slot="button" className={cn("button", `button-${variant}`, className)} {...props} />;
}
