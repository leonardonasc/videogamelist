"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { type GameCard, PLATFORM_GROUPS, platformChoices } from "@/lib/shared";
import { PlatformIcon } from "./platform-icon";
import { type OptionGroup, Select } from "./select";

const option = (value: string, name: string) => ({ value, label: name, icon: <PlatformIcon name={name} /> });

// Vale enquanto a aba estiver aberta. A Steam só conhece PC: os consoles são conferidos ao abrir a lista.
const checked = new Map<number, string[]>();

/** Onde a pessoa jogou: só as plataformas em que o jogo saiu. */
export function PlatformSelect({
  game,
  empty,
  current,
  ...rest
}: {
  game: GameCard;
  /** Texto da opção sem plataforma. */
  empty: string;
  /** Já salva: continua na lista mesmo que o catálogo não a conheça. */
  current?: string | null;
} & Pick<Parameters<typeof Select>[0], "value" | "defaultValue" | "onChange" | "name" | "id" | "label" | "disabled" | "className">) {
  const [platforms, setPlatforms] = useState(checked.get(game.id) ?? game.platforms);
  const [loading, setLoading] = useState(false);

  async function check() {
    if (checked.has(game.id) || loading) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/plataformas/${game.id}`);
      if (res.ok) {
        const found: { platforms: string[] } = await res.json();
        checked.set(game.id, found.platforms);
        setPlatforms(found.platforms);
      }
    } catch {
      // Ficam as que já estavam na tela.
    }
    setLoading(false);
  }

  const names = platformChoices(platforms);
  const all = current && !names.includes(current) ? [current, ...names] : names;
  const families = PLATFORM_GROUPS.map((g) => ({ label: g.name, options: all.filter((n) => g.platforms.some((p) => p.label === n)).map((n) => option(n, n)) }));
  const others = all.filter((n) => !families.some((f) => f.options.some((o) => o.value === n)));
  const groups: OptionGroup[] = [
    { options: [{ value: "", label: empty }] },
    ...families.filter((f) => f.options.length > 0),
    ...(others.length ? [{ label: "Outras", options: others.map((n) => option(n, n)) }] : []),
  ];
  return <Select groups={groups} placeholder={empty} onOpen={() => void check()} note={loading && "Conferindo os consoles…"} {...rest} />;
}

const FILTER: OptionGroup[] = [
  { options: [{ value: "", label: "Todas as plataformas" }] },
  ...PLATFORM_GROUPS.map((g) => ({ label: g.name, options: g.platforms.map((p) => option(p.key, p.label)) })),
];

/** Filtro do catálogo: aplica assim que a pessoa escolhe. */
export function PlatformFilter({ value = "" }: { value?: string }) {
  const [chosen, setChosen] = useState(value);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="w-60 max-w-[45%] shrink-0">
      <Select
        name="plataforma"
        label="Plataforma"
        groups={FILTER}
        value={chosen}
        className="h-full"
        onChange={(next) => {
          // O campo do formulário precisa já estar com o valor novo ao enviar.
          flushSync(() => setChosen(next));
          box.current?.closest("form")?.requestSubmit();
        }}
      />
    </div>
  );
}
