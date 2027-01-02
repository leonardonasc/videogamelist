"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { Dialog as D } from "radix-ui";
import { type PointerEvent, useRef, useState } from "react";

/** Quanto o mouse anda antes de um clique virar arrasto. */
const DRAG_START = 5;
const SWIPE = 50;

/** Faixa de imagens do jogo: arrasta com o mouse e abre cada uma ampliada. */
export function Screenshots({ images, gameName }: { images: string[]; gameName: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const drag = useRef({ x: 0, left: 0, active: false, moved: false });

  const onPointerDown = (e: PointerEvent<HTMLUListElement>) => {
    // No toque, a rolagem nativa já faz isso. Clique na própria barra de rolagem também não conta.
    const active = e.pointerType === "mouse" && e.button === 0 && e.target !== e.currentTarget;
    drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, active, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLUListElement>) => {
    const d = drag.current;
    if (!d.active) return;
    if (!(e.buttons & 1)) {
      d.active = false;
      return;
    }
    const distance = e.clientX - d.x;
    if (!d.moved && Math.abs(distance) < DRAG_START) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    e.currentTarget.scrollLeft = d.left - distance;
  };
  const stop = () => {
    drag.current.active = false;
  };

  return (
    <>
      <ul
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stop}
        onPointerCancel={stop}
        onClickCapture={(e) => {
          // Soltar o arrasto não abre a imagem; `detail` é 0 no clique pelo teclado.
          if (drag.current.moved && e.detail > 0) e.stopPropagation();
        }}
        className="flex gap-2.5 overflow-x-auto pb-2 select-none active:cursor-grabbing pointer-coarse:snap-x"
      >
        {images.map((src, i) => (
          <li key={src} className="w-72 shrink-0 snap-start">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`Ampliar imagem ${i + 1} de ${gameName}`}
              onClick={() => setOpen(i)}
              className="block w-full rounded-[4px] -outline-offset-2! active:cursor-grabbing!"
            >
              <Image src={src} alt="" width={288} height={162} draggable={false} className="aspect-video w-full rounded-[4px] object-cover" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox images={images} gameName={gameName} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}

const arrow = "absolute top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/85";

function Lightbox({ images, gameName, index, onIndex, onClose }: { images: string[]; gameName: string; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const startX = useRef<number | null>(null);
  const many = images.length > 1;
  const go = (step: number) => onIndex((index + step + images.length) % images.length);

  return (
    <D.Root open onOpenChange={(next) => !next && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/85" />
        <D.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (!many || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
            e.preventDefault();
            go(e.key === "ArrowLeft" ? -1 : 1);
          }}
          // A altura da tela também limita a largura, para a imagem 16:9 caber inteira.
          className="dialog fixed inset-0 z-40 m-auto h-fit w-[min(80rem,calc(100vw-1.5rem),calc((100dvh-6rem)*16/9))] outline-none"
        >
          <div className="mb-2 flex items-center justify-between gap-4 text-white">
            <D.Title className="min-w-0 truncate text-[15px] font-semibold">Imagens de {gameName}</D.Title>
            <div className="flex shrink-0 items-center gap-3">
              <span aria-live="polite" className="text-sm tabular-nums">{index + 1} de {images.length}</span>
              <D.Close aria-label="Fechar" className="rounded p-1.5 hover:bg-white/15">
                <X className="size-5" />
              </D.Close>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-md bg-black">
            <div
              onPointerDown={(e) => {
                if (!many || e.button !== 0) return;
                startX.current = e.clientX;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={(e) => {
                const distance = startX.current === null ? 0 : e.clientX - startX.current;
                startX.current = null;
                if (Math.abs(distance) >= SWIPE) go(distance > 0 ? -1 : 1);
              }}
              onPointerCancel={() => {
                startX.current = null;
              }}
              className={`flex touch-pan-y transition-transform duration-300 select-none motion-reduce:transition-none ${many ? "cursor-grab active:cursor-grabbing" : ""}`}
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {images.map((src, i) => (
                <div key={src} aria-hidden={i !== index} className="relative aspect-video w-full shrink-0">
                  <Image src={src} alt={`Imagem ${i + 1} de ${gameName}`} fill loading="eager" sizes="(min-width: 80rem) 80rem, 100vw" draggable={false} className="object-contain" />
                </div>
              ))}
            </div>
            {many && (
              <>
                <button type="button" aria-label="Imagem anterior" onClick={() => go(-1)} className={`${arrow} left-3`}><ChevronLeft className="size-6" /></button>
                <button type="button" aria-label="Próxima imagem" onClick={() => go(1)} className={`${arrow} right-3`}><ChevronRight className="size-6" /></button>
              </>
            )}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
