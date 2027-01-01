"use client";

import { GripVertical } from "lucide-react";
import { createContext, type KeyboardEvent, type PointerEvent, type ReactNode, useContext, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import type { ProfileSection } from "@/lib/shared";
import { setProfileOrder } from "@/server/actions";
import { report } from "./providers";

type Item = { key: ProfileSection; label: string; node: ReactNode };
type Grip = {
  label: string;
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
};

const GripContext = createContext<Grip | null>(null);

/** Alça para mudar a seção de lugar: arrastando, ou com as setas do teclado. */
export function DragHandle() {
  const grip = useContext(GripContext);
  if (!grip) return null;
  return (
    <button
      type="button"
      data-grip
      aria-label={`Mover ${grip.label}`}
      aria-describedby="mover-secao"
      title="Arraste para mudar a ordem"
      onPointerDown={grip.onPointerDown}
      onKeyDown={grip.onKeyDown}
      className="-my-1 -ml-1 flex self-center h-7 w-6 shrink-0 cursor-grab! touch-none items-center justify-center rounded-[3px] text-mute hover:text-ink active:cursor-grabbing! lg:-ml-6"
    >
      <GripVertical aria-hidden className="size-4" />
    </button>
  );
}

/** Distância da borda da janela em que a página rola sozinha durante o arraste. */
const EDGE = 90;

/** Seções do perfil na ordem da pessoa. `order` tem todas; `sections`, só as que têm o que mostrar. */
export function ProfileSections({ order: saved, sections }: { order: ProfileSection[]; sections: Item[] }) {
  const [order, setOrder] = useOptimistic(saved);
  const [, start] = useTransition();
  /** Seção na mão e a posição em que ela cairia, contando a partir de 0 entre as visíveis. */
  const [drag, setDrag] = useState<{ key: ProfileSection; slot: number } | null>(null);
  const [spoken, setSpoken] = useState("");
  const boxes = useRef(new Map<ProfileSection, HTMLDivElement>());
  const refocus = useRef<ProfileSection | null>(null);
  const stop = useRef<(() => void) | null>(null);

  const visible = order.flatMap((key) => sections.find((s) => s.key === key) ?? []);

  // Mudar o elemento de lugar no DOM tira o foco dele.
  useEffect(() => {
    if (!refocus.current) return;
    boxes.current.get(refocus.current)?.querySelector<HTMLElement>("[data-grip]")?.focus();
    refocus.current = null;
  }, [order]);
  useEffect(() => () => stop.current?.(), []);

  /** `slot` é o vão entre as seções: 0 antes da primeira, `visible.length` depois da última. */
  const move = (item: Item, slot: number) => {
    const from = visible.indexOf(item);
    const to = slot > from ? slot - 1 : slot;
    if (from < 0 || to === from || to < 0 || to >= visible.length) return;
    const shown = visible.map((v) => v.key);
    shown.splice(to, 0, ...shown.splice(from, 1));
    // As escondidas ficam onde estavam.
    const next = order.map((key) => (visible.some((v) => v.key === key) ? shown.shift()! : key));
    setSpoken(`${item.label}: posição ${to + 1} de ${visible.length}.`);
    start(async () => {
      setOrder(next);
      await report(setProfileOrder(next));
    });
  };

  const grab = (item: Item, e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stop.current?.();
    const handle = e.currentTarget;
    const pointer = e.pointerId;
    handle.setPointerCapture(pointer);
    let y = e.clientY;
    let slot = visible.indexOf(item);
    let frame = 0;
    const tick = () => {
      const speed = y < EDGE ? y - EDGE : y > innerHeight - EDGE ? y - innerHeight + EDGE : 0;
      if (speed) scrollBy(0, speed / 5);
      slot = visible.filter((v) => {
        const box = boxes.current.get(v.key)?.getBoundingClientRect();
        return !!box && y > box.top + box.height / 2;
      }).length;
      setDrag((d) => (d?.key === item.key && d.slot === slot ? d : { key: item.key, slot }));
      frame = requestAnimationFrame(tick);
    };
    const onMove = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId === pointer) y = ev.clientY;
    };
    const finish = (drop: boolean) => {
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onEscape);
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
      stop.current = null;
      setDrag(null);
      if (drop) move(item, slot);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onEscape = (ev: globalThis.KeyboardEvent) => ev.key === "Escape" && finish(false);
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onEscape);
    stop.current = onCancel;
    // Só começa com movimento: um clique parado não mostra nada.
    handle.addEventListener("pointermove", () => stop.current === onCancel && !frame && tick(), { once: true });
  };

  const from = visible.findIndex((v) => v.key === drag?.key);
  // Os dois vãos colados na própria seção não mudam nada.
  const target = drag && drag.slot !== from && drag.slot !== from + 1 ? drag.slot : null;
  const line = (edge: string) => <div aria-hidden className={`pointer-events-none absolute inset-x-0 z-20 h-0.5 rounded-full bg-accent ${edge}`} />;

  return (
    <div className={drag ? "select-none" : undefined}>
      <p id="mover-secao" hidden>Arraste, ou use as setas para cima e para baixo.</p>
      <p role="status" className="sr-only">{spoken}</p>
      {visible.map((item, i) => (
        <div
          key={item.key}
          data-section={item.key}
          ref={(el) => {
            if (el) boxes.current.set(item.key, el);
            else boxes.current.delete(item.key);
          }}
          // flow-root: a margem da seção conta na altura, e a linha cai no vão.
          className={`relative flow-root ${drag?.key === item.key ? "opacity-40" : ""}`}
        >
          {target === i && line("top-5")}
          <GripContext
            value={{
              label: item.label,
              onPointerDown: (e) => grab(item, e),
              onKeyDown: (e) => {
                if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                e.preventDefault();
                const up = e.key === "ArrowUp";
                if (up ? i === 0 : i === visible.length - 1) return;
                refocus.current = item.key;
                move(item, up ? i - 1 : i + 2);
              },
            }}
          >
            {item.node}
          </GripContext>
          {target === visible.length && i === visible.length - 1 && line("-bottom-4")}
        </div>
      ))}
    </div>
  );
}
