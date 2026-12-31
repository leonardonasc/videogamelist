"use client";

import { type ReactNode, useState } from "react";

/** Descrição de conquista secreta: só aparece se a pessoa quiser ver. */
export function Secret({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return children;
  return (
    <button type="button" onClick={() => setOpen(true)} className="text-mute underline decoration-control underline-offset-4 hover:text-ink">
      Secreta: mostrar o que é
    </button>
  );
}
