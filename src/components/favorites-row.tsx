"use client";

import { GripHorizontal } from "lucide-react";
import { type PointerEvent, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import type { GameCard, StatusKey } from "@/lib/shared";
import { Poster } from "./poster";
import { useApp } from "./providers";

type Favorite = { game: GameCard; platinum: boolean; status: StatusKey | null };

/** Quanto o mouse anda, em px, até o clique na capa virar arraste. */
const SLACK = 6;

const moved = (ids: number[], from: number, to: number) => {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/**
 * Favoritos do próprio perfil, que a pessoa põe em ordem. Com mouse, arrasta a capa inteira;
 * no toque, só a alça, para a capa continuar rolando a página e abrindo o menu; no teclado, as setas.
 */
export function FavoritesRow({ items, ownerId, className }: { items: Favorite[]; ownerId: string; className: string }) {
  const { reorderFavorites } = useApp();
  const [order, setOrder] = useOptimistic(items.map((f) => f.game.id));
  const [, start] = useTransition();
  /** `step` é a distância entre duas capas vizinhas; `dx`, quanto a capa na mão já andou. */
  const [drag, setDrag] = useState<{ from: number; to: number; dx: number; step: number } | null>(null);
  const [spoken, setSpoken] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const stop = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  const refocus = useRef<number | null>(null);

  useEffect(() => () => stop.current?.(), []);
  // Mudar o elemento de lugar no DOM tira o foco dele.
  useEffect(() => {
    if (refocus.current === null) return;
    list.current?.querySelector<HTMLElement>(`[data-favorite="${refocus.current}"] [data-move]`)?.focus();
    refocus.current = null;
  }, [order]);

  const shown = order.flatMap((id) => items.find((f) => f.game.id === id) ?? []);
  const sortable = shown.length > 1;

  const move = (from: number, to: number) => {
    if (to === from || to < 0 || to >= shown.length) return;
    const next = moved(shown.map((f) => f.game.id), from, to);
    setSpoken(`${shown[from].game.name}: posição ${to + 1} de ${shown.length}.`);
    start(async () => {
      setOrder(next);
      await reorderFavorites(next);
    });
  };

  const grab = (from: number, e: PointerEvent<HTMLLIElement>) => {
    dragged.current = false;
    const target = e.target as Element;
    // O menu do jogo abre fora da lista, mas os eventos dele também chegam aqui.
    if (!sortable || e.button !== 0 || !e.currentTarget.contains(target)) return;
    const grip = target.closest("[data-move]");
    if (!grip && (e.pointerType !== "mouse" || target.closest("button"))) return;
    stop.current?.();
    const box = e.currentTarget;
    const { pointerId, clientX: x, clientY: y } = e;
    const [first, second] = [...list.current!.children].map((li) => li.getBoundingClientRect().left);
    const step = second - first;
    const last = shown.length - 1;
    let to = from;

    const onMove = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!dragged.current) {
        if (Math.hypot(ev.clientX - x, ev.clientY - y) < SLACK) return;
        dragged.current = true;
        box.setPointerCapture(pointerId);
      }
      const dx = Math.min(Math.max(ev.clientX - x, -from * step), (last - from) * step);
      to = from + Math.round(dx / step);
      setDrag({ from, to, dx, step });
    };
    const finish = (drop: boolean) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onEscape);
      if (box.hasPointerCapture(pointerId)) box.releasePointerCapture(pointerId);
      stop.current = null;
      setDrag(null);
      if (!drop || !dragged.current) return;
      move(from, to);
      // O clique de soltar vem logo em seguida; os próximos valem normalmente.
      setTimeout(() => (dragged.current = false));
    };
    const onUp = (ev: globalThis.PointerEvent) => ev.pointerId === pointerId && finish(true);
    const onCancel = (ev: globalThis.PointerEvent) => ev.pointerId === pointerId && finish(false);
    const onEscape = (ev: globalThis.KeyboardEvent) => ev.key === "Escape" && finish(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onEscape);
    stop.current = () => finish(false);
  };

  /** Quanto cada capa se desloca enquanto outra está na mão. */
  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dx;
    if (i > drag.from && i <= drag.to) return -drag.step;
    if (i < drag.from && i >= drag.to) return drag.step;
    return 0;
  };

  return (
    <>
      <p id="mover-favorito" hidden>Arraste, ou use as setas para a esquerda e para a direita.</p>
      <p role="status" className="sr-only">{spoken}</p>
      <ul ref={list} className={`${className} ${drag ? "select-none" : ""}`}>
        {shown.map(({ game, platinum, status }, i) => (
          <li
            key={game.id}
            data-favorite={game.id}
            onPointerDown={(e) => grab(i, e)}
            // O navegador arrastaria o link da capa.
            onDragStart={(e) => sortable && e.preventDefault()}
            // Soltar a capa não abre o jogo.
            onClickCapture={(e) => {
              if (!dragged.current) return;
              dragged.current = false;
              e.preventDefault();
              e.stopPropagation();
            }}
            style={drag ? { transform: `translateX(${shift(i)}px)` } : undefined}
            className={`group/favorite relative ${drag ? (drag.from === i ? "z-10 cursor-grabbing opacity-90 drop-shadow-2xl" : "transition-transform duration-200 motion-reduce:transition-none") : ""}`}
          >
            <Poster game={game} platinum={platinum} owner={{ id: ownerId, status }} eager />
            {sortable && (
              <button
                type="button"
                data-move
                aria-label={`Mover ${game.name}`}
                aria-describedby="mover-favorito"
                title="Arraste para mudar a ordem"
                onKeyDown={(e) => {
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  e.preventDefault();
                  const to = e.key === "ArrowLeft" ? i - 1 : i + 1;
                  if (to < 0 || to >= shown.length) return;
                  refocus.current = game.id;
                  move(i, to);
                }}
                className="absolute top-1.5 left-1.5 cursor-grab! touch-none rounded bg-[#14181c]/90 p-1 text-white opacity-0 transition-opacity group-hover/favorite:opacity-100 focus-visible:opacity-100 active:cursor-grabbing! pointer-coarse:opacity-100"
              >
                <GripHorizontal aria-hidden className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
