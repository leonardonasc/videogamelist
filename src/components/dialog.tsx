"use client";

import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ReactNode } from "react";

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <D.Root open onOpenChange={(open) => !open && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <D.Content
          aria-describedby={undefined}
          // Não perde uma review em andamento por um clique fora da janela.
          onInteractOutside={(e) => e.preventDefault()}
          className="dialog fixed inset-0 z-40 m-auto h-fit max-h-[calc(100dvh-1.5rem)] w-[min(44rem,calc(100vw-1.5rem))] overflow-y-auto rounded-lg bg-panel p-5 shadow-2xl"
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <D.Title className="text-lg font-semibold text-ink">{title}</D.Title>
            <D.Close aria-label="Fechar" className="-m-1.5 p-1.5 text-mute hover:text-ink">
              <X className="size-5" />
            </D.Close>
          </div>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
