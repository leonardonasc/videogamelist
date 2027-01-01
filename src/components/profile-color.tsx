"use client";

import { Palette } from "lucide-react";
import { useState, useTransition } from "react";
import { setProfileHue } from "@/server/actions";
import { Dialog } from "./dialog";
import { GameColors } from "./game-theme";
import { report } from "./providers";

const PRESETS = [
  { hue: 20, label: "Vermelho" },
  { hue: 50, label: "Laranja" },
  { hue: 90, label: "Amarelo" },
  { hue: 145, label: "Verde" },
  { hue: 195, label: "Ciano" },
  { hue: 250, label: "Azul" },
  { hue: 300, label: "Roxo" },
  { hue: 350, label: "Rosa" },
];
const swatch = (hue: number) => `oklch(0.68 0.15 ${hue})`;
const RAINBOW = `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => swatch(i * 30)).join(", ")})`;

/** Botão que abre a escolha da cor do perfil. */
export function ColorButton({ current, label = "Cor", className = "btn h-8" }: { current: number | null; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label="Cor do perfil" className={className} onClick={() => setOpen(true)}>
        {current === null ? <Palette aria-hidden className="size-4" /> : <span aria-hidden className="size-3.5 rounded-full" style={{ background: swatch(current) }} />}
        {label}
      </button>
      {open && (
        <Dialog title="Cor do perfil" onClose={() => setOpen(false)}>
          <ColorPicker current={current} onDone={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}

function ColorPicker({ current, onDone }: { current: number | null; onDone: () => void }) {
  const [hue, setHue] = useState(current);
  const [pending, start] = useTransition();
  const save = (value: number | null, message: string) =>
    start(async () => {
      if (await report(setProfileHue(value), message)) onDone();
    });
  return (
    <div className="space-y-5">
      {/* Prévia: a página inteira muda enquanto a janela está aberta. */}
      {hue !== null && <GameColors hue={hue} bars />}
      <p className="text-[15px]">A página já mostra como fica. O tom se ajusta sozinho aos temas claro e escuro.</p>
      <ul className="flex flex-wrap gap-2.5">
        {PRESETS.map((p) => (
          <li key={p.hue}>
            <button
              type="button"
              aria-label={p.label}
              title={p.label}
              aria-pressed={hue === p.hue}
              onClick={() => setHue(p.hue)}
              className={`block size-10 rounded-full ${hue === p.hue ? "ring-2 ring-ink ring-offset-2 ring-offset-panel" : "hover:brightness-110"}`}
              style={{ background: swatch(p.hue) }}
            />
          </li>
        ))}
      </ul>
      <label className="block text-sm">
        Ajuste fino
        <input
          type="range"
          min={0}
          max={359}
          value={hue ?? 250}
          onChange={(e) => setHue(Number(e.target.value))}
          className="hue-range mt-2 block w-full"
          style={{ background: RAINBOW }}
        />
      </label>
      <div className="flex items-center justify-end gap-2">
        {current !== null && (
          <button type="button" disabled={pending} onClick={() => save(null, "Seu perfil voltou às cores do site.")} className="px-2 text-sm text-mute hover:text-red">Voltar à cor padrão</button>
        )}
        <button type="button" disabled={pending || hue === null || hue === current} onClick={() => save(hue, "Cor do perfil atualizada.")} className="btn btn-green">
          {pending ? "Salvando…" : "Usar esta cor"}
        </button>
      </div>
    </div>
  );
}
