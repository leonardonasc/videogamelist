"use client";

import { Palette, Pipette } from "lucide-react";
import { type CSSProperties, type PointerEvent, useState, useSyncExternalStore, useTransition } from "react";
import { fromHex, MAX_CHROMA, palette, type ProfileColor, swatch } from "@/lib/color";
import { setProfileColor } from "@/server/actions";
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
  { hue: 250, label: "Cinza", chroma: 0 },
].map(({ label, hue, chroma = 100 }) => ({ label, color: { hue, chroma } }));

const START: ProfileColor = { hue: 250, chroma: 100 };
/** Tons na horizontal, intensidade na vertical: cinza embaixo, viva em cima. */
const AREA = `linear-gradient(to top in oklab, ${swatch({ hue: 0, chroma: 0 })}, transparent), linear-gradient(to right in oklab, ${Array.from({ length: 25 }, (_, i) => swatch({ hue: i * 15, chroma: MAX_CHROMA })).join(", ")})`;

const THEMES = [
  { key: "dark", label: "Tema escuro", ink: "#ffffff" },
  { key: "light", label: "Tema claro", ink: "#14181c" },
] as const;

type EyeDropperClass = new () => { open: () => Promise<{ sRGBHex: string }> };
const eyeDropper = () => (window as unknown as { EyeDropper?: EyeDropperClass }).EyeDropper;
const noChange = () => () => {};

/** Botão que abre a escolha da cor do perfil. */
export function ColorButton({ current, label = "Cor", className = "btn h-8" }: { current: ProfileColor | null; label?: string; className?: string }) {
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

const same = (a: ProfileColor | null, b: ProfileColor | null) => a?.hue === b?.hue && a?.chroma === b?.chroma;

function ColorPicker({ current, onDone }: { current: ProfileColor | null; onDone: () => void }) {
  const [color, setColor] = useState(current);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const canPick = useSyncExternalStore(noChange, () => !!eyeDropper(), () => false);
  const invalid = code.trim() !== "" && !fromHex(code);

  const choose = (next: ProfileColor) => {
    setColor(next);
    setCode("");
  };
  const type = (text: string) => {
    setCode(text);
    const typed = fromHex(text);
    if (typed) setColor(typed);
  };
  const pick = async () => {
    const Picker = eyeDropper();
    if (!Picker) return;
    try {
      type((await new Picker().open()).sRGBHex);
    } catch {
      // A pessoa desistiu com Esc.
    }
  };
  const save = (value: ProfileColor | null, message: string) =>
    start(async () => {
      if (await report(setProfileColor(value), message)) onDone();
    });

  return (
    <div className="space-y-5">
      {/* Prévia: a página inteira muda enquanto a janela está aberta. */}
      {color && <GameColors color={color} bars />}
      <div className="grid gap-5 sm:grid-cols-[1fr_13rem]">
        <div className="space-y-4">
          <ColorArea color={color} onChange={choose} />
          <ul className="flex flex-wrap gap-2 sm:gap-2.5">
            {PRESETS.map((p) => {
              const on = same(color, p.color);
              return (
                <li key={p.label}>
                  <button
                    type="button"
                    aria-label={p.label}
                    title={p.label}
                    aria-pressed={on}
                    onClick={() => choose(p.color)}
                    className={`block size-7 rounded-full ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-panel" : "hover:brightness-110"}`}
                    style={{ background: swatch(p.color) }}
                  />
                </li>
              );
            })}
          </ul>
          <div>
            <label htmlFor="cor-codigo" className="label">Código da cor</label>
            <div className="flex gap-2">
              <input
                id="cor-codigo"
                value={code}
                onChange={(e) => type(e.target.value)}
                placeholder="#45D6CE"
                maxLength={9}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={invalid}
                aria-describedby="cor-ajuda"
                className="field max-w-36"
              />
              {canPick && (
                <button type="button" onClick={() => void pick()} className="btn h-auto">
                  <Pipette aria-hidden className="size-4" /> Pegar da tela
                </button>
              )}
            </div>
            <p id="cor-ajuda" className={`mt-1.5 text-sm ${invalid ? "text-red" : ""}`}>
              {invalid ? "Use um código como #45D6CE." : "Valem o tom e a intensidade. A claridade se ajusta a cada tema."}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-1 sm:content-start">
          {THEMES.map((t) => <Preview key={t.key} label={t.label} vars={{ ...(color && palette(color, true)[t.key]), "--c-ink": t.ink }} plain={!color} />)}
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        {current !== null && (
          <button type="button" disabled={pending} onClick={() => save(null, "Seu perfil voltou às cores do site.")} className="px-2 text-sm text-mute hover:text-red">Voltar à cor padrão</button>
        )}
        <button type="button" disabled={pending || !color || same(color, current)} onClick={() => save(color, "Cor do perfil atualizada.")} className="btn btn-primary">
          {pending ? "Salvando…" : "Usar esta cor"}
        </button>
      </div>
    </div>
  );
}

/** Quadro de tom × intensidade. Os dois controles escondidos servem ao teclado e ao leitor de tela. */
function ColorArea({ color, onChange }: { color: ProfileColor | null; onChange: (color: ProfileColor) => void }) {
  const { hue, chroma } = color ?? START;
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const part = (n: number) => Math.min(Math.max(n, 0), 1);
    onChange({
      hue: Math.round(part((e.clientX - box.left) / box.width) * 359),
      chroma: Math.round((1 - part((e.clientY - box.top) / box.height)) * MAX_CHROMA),
    });
  };
  return (
    <div
      data-color-area
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e)}
      className="group/area relative h-44 cursor-crosshair touch-none rounded-md select-none"
      style={{ background: AREA }}
    >
      <input type="range" aria-label="Tom" min={0} max={359} value={hue} onChange={(e) => onChange({ hue: Number(e.target.value), chroma })} className="sr-only" />
      <input type="range" aria-label="Intensidade" aria-orientation="vertical" min={0} max={MAX_CHROMA} value={chroma} onChange={(e) => onChange({ hue, chroma: Number(e.target.value) })} className="sr-only" />
      <span
        aria-hidden
        className={`pointer-events-none absolute size-6 -translate-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45),0_2px_6px_rgb(0_0_0/0.4)] group-has-[:focus-visible]/area:outline-2 group-has-[:focus-visible]/area:outline-offset-3 group-has-[:focus-visible]/area:outline-ink ${color ? "" : "opacity-0 group-has-[:focus-visible]/area:opacity-100"}`}
        style={{ left: `${(hue / 359) * 100}%`, top: `${(1 - chroma / MAX_CHROMA) * 100}%`, background: swatch({ hue, chroma }) }}
      />
    </div>
  );
}

/** Miniatura do perfil num dos temas. */
function Preview({ label, vars, plain }: { label: string; vars: Record<string, string>; plain: boolean }) {
  if (plain) return <div className="flex min-h-24 items-center justify-center rounded-md border border-dashed border-line p-3 text-center text-sm text-mute">{label}</div>;
  return (
    <div style={vars as CSSProperties} className="rounded-md border border-line bg-bg p-3 text-sm text-text">
      <p className="font-semibold text-ink">{label}</p>
      <div aria-hidden className="mt-2 rounded border border-line bg-panel p-2">
        <p className="inline-block border-b-2 border-accent pb-0.5 text-ink">Perfil</p>
        <p className="ml-3 inline-block text-mute">Jogos</p>
        <div className="mt-2 flex h-7 items-end gap-1">
          {[35, 60, 100, 75, 45].map((h) => <span key={h} className="flex-1 rounded-t-sm bg-bar" style={{ height: `${h}%` }} />)}
        </div>
      </div>
    </div>
  );
}
