"use client";

import { useState } from "react";

const STAR = "M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z";

/** Seletor de meias estrelas. Clicar na nota atual limpa; setas do teclado ajustam. */
export function StarInput({
  value,
  onChange,
  size = 28,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  size?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const fromPointer = (e: React.PointerEvent | React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(10, Math.max(1, Math.ceil(((e.clientX - box.left) / box.width) * 10)));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Nota"
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={value ?? 0}
      aria-valuetext={value ? `${(value / 2).toLocaleString("pt-BR")} de 5 estrelas` : "Sem nota"}
      className="inline-flex cursor-pointer touch-manipulation rounded-sm"
      onPointerMove={(e) => e.pointerType === "mouse" && setHover(fromPointer(e))}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => {
        const next = fromPointer(e);
        setHover(null);
        onChange(next === value ? null : next);
      }}
      onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
        if (step) {
          e.preventDefault();
          onChange(Math.min(10, Math.max(0, (value ?? 0) + step)) || null);
        } else if (e.key === "Delete" || e.key === "Backspace") onChange(null);
      }}
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.min(2, Math.max(0, shown - i * 2)) * 50;
        return (
          <span key={i} className="relative block" style={{ width: size, height: size }}>
            <svg viewBox="0 0 24 24" className="absolute inset-0 fill-control p-[1px]" aria-hidden>
              <path d={STAR} />
            </svg>
            <svg
              viewBox="0 0 24 24"
              className="absolute inset-0 fill-green p-[1px]"
              style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }}
              aria-hidden
            >
              <path d={STAR} />
            </svg>
          </span>
        );
      })}
    </div>
  );
}
