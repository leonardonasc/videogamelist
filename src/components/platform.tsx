"use client";

import { PLATFORM_GROUPS, PLATFORMS } from "@/lib/shared";

/** Opções de plataforma: primeiro as do jogo, depois todas as outras. */
export function PlatformOptions({ game, current }: { game: string[]; current?: string | null }) {
  const known = new Set([...game, ...PLATFORMS.map((p) => p.label)]);
  return (
    <>
      {/* Texto livre salvo antes de existir a lista. */}
      {current && !known.has(current) && <option value={current}>{current}</option>}
      {game.length > 0 && (
        <optgroup label="Deste jogo">
          {game.map((name) => <option key={name} value={name}>{name}</option>)}
        </optgroup>
      )}
      {PLATFORM_GROUPS.map((group) => {
        const others = group.platforms.filter((p) => !game.includes(p.label));
        return others.length > 0 && (
          <optgroup key={group.name} label={group.name}>
            {others.map((p) => <option key={p.key} value={p.label}>{p.label}</option>)}
          </optgroup>
        );
      })}
    </>
  );
}

/** Filtro do catálogo: aplica assim que a pessoa escolhe. */
export function PlatformFilter({ value }: { value?: string }) {
  return (
    <select
      name="plataforma"
      aria-label="Plataforma"
      defaultValue={value ?? ""}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className="field w-auto max-w-[45%]"
    >
      <option value="">Todas as plataformas</option>
      {PLATFORM_GROUPS.map((group) => (
        <optgroup key={group.name} label={group.name}>
          {group.platforms.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
