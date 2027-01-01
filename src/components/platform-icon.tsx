import { Gamepad2, Joystick, Monitor, Smartphone } from "lucide-react";
import type { ReactNode } from "react";
import { PLATFORMS, plural } from "@/lib/shared";

// Desenhos próprios, no mesmo traço dos ícones do site: lembram o controle de cada família, sem usar as marcas.
const DRAWN: Record<string, ReactNode> = {
  PlayStation: <><path d="M12 2.5 15.5 8h-7Z" /><circle cx="19" cy="12" r="2.8" /><path d="m9.8 16.8 4.4 4.4m0-4.4-4.4 4.4" /><path d="M2.5 9.5h5v5h-5z" /></>,
  Xbox: <><circle cx="12" cy="12" r="9.5" /><path d="m8 7.5 8 9m0-9-8 9" /></>,
  Nintendo: <><path d="M10 3H7.5A4.5 4.5 0 0 0 3 7.5v9A4.5 4.5 0 0 0 7.5 21H10Z" /><path d="M14 3h2.5A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5H14Z" /><circle cx="6.6" cy="8.5" r=".8" /><circle cx="17.4" cy="15" r=".8" /></>,
};
const LUCIDE = { PC: Monitor, Celular: Smartphone, Sega: Gamepad2 } as Record<string, typeof Monitor>;

const familyOf = (name: string) => PLATFORMS.find((p) => p.label === name)?.group ?? "Outros";

/** Símbolo da família da plataforma; o nome completo aparece ao passar o mouse e para leitores de tela. */
export function PlatformIcon({ name, className = "size-4" }: { name: string; className?: string }) {
  const family = familyOf(name);
  const Icon = LUCIDE[family] ?? Joystick;
  return (
    <span role="img" aria-label={name} title={name} className="inline-flex shrink-0 text-mute">
      {DRAWN[family] ? (
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>{DRAWN[family]}</svg>
      ) : (
        <Icon aria-hidden className={className} />
      )}
    </span>
  );
}

/** Um símbolo por família, para um jogo que saiu em vários lugares. */
export function PlatformIcons({ names }: { names: string[] }) {
  const families = new Map<string, string[]>();
  for (const name of names) families.set(familyOf(name), [...(families.get(familyOf(name)) ?? []), name]);
  return (
    <span className="flex gap-1.5">
      {[...families].map(([family, [first, ...rest]]) => (
        <span key={family} title={[first, ...rest].join(", ")}><PlatformIcon name={first} className="size-3.5" /></span>
      ))}
    </span>
  );
}

/** Marca da Steam. */
export function SteamIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z" />
    </svg>
  );
}

/** Onde a pessoa joga, das plataformas com mais jogos para as com menos. */
export function PlatformChips({ platforms, limit = 6 }: { platforms: { name: string; n: number }[]; limit?: number }) {
  if (!platforms.length) return null;
  const games = (n: number) => plural(n, "jogo", "jogos");
  const rest = platforms.slice(limit);
  return (
    <ul aria-label="Plataformas" className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {platforms.slice(0, limit).map((p) => (
        <li key={p.name} title={games(p.n)} className="flex items-center gap-1.5">
          <span aria-hidden className="inline-flex"><PlatformIcon name={p.name} className="size-3.5" /></span>
          {p.name} <span className="text-ink tabular-nums">{p.n}<span className="sr-only"> {p.n === 1 ? "jogo" : "jogos"}</span></span>
        </li>
      ))}
      {rest.length > 0 && <li title={rest.map((p) => `${p.name}: ${games(p.n)}`).join("\n")} className="text-mute">e mais {rest.length}</li>}
    </ul>
  );
}
