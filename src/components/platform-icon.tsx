import { Gamepad2, Joystick, Monitor, Smartphone } from "lucide-react";
import type { ReactNode } from "react";
import { PLATFORMS } from "@/lib/shared";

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
