"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
export function Modal({ title, close, children, onClose, full = false, busy = false, className = "" }: { title: string; close: string; children: ReactNode; onClose: () => void; full?: boolean; busy?: boolean; className?: string }) {
  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal><Dialog.Overlay className="modal-overlay" />
      <Dialog.Content className={`modal ${full ? "modal-full" : ""} ${className}`} aria-describedby={undefined} onPointerDownOutside={e => e.preventDefault()}>
        <header><Dialog.Title>{title}</Dialog.Title><Dialog.Close type="button" className="icon-button" aria-label={close} disabled={busy}><X size={21} /></Dialog.Close></header>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
