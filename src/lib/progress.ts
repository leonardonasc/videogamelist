// Regras de XP, níveis e missões. Tudo é calculado do que está na conta: nada é gravado, e desfazer uma ação devolve o XP dela.

/** O que se conta de cada pessoa. */
export type Counts = {
  games: number;
  rated: number;
  reviewed: number;
  liked: number;
  completed: number;
  platinums: number;
  lists: number;
  friends: number;
};
export type CountKey = keyof Counts;

/** XP por jogo (ou lista) em cada ação. */
export const XP_RULES: { key: CountKey; xp: number; label: string }[] = [
  { key: "reviewed", xp: 50, label: "Escrever review de um jogo" },
  { key: "platinums", xp: 30, label: "Platinar um jogo" },
  { key: "completed", xp: 20, label: "Finalizar um jogo" },
  { key: "lists", xp: 15, label: "Criar lista pública com 3 jogos" },
  { key: "rated", xp: 10, label: "Dar nota a um jogo" },
  { key: "liked", xp: 5, label: "Curtir um jogo" },
];

/** Cada missão tem etapas: ao chegar em `targets[i]`, a pessoa ganha `STEP_XP[i]` e a badge muda de cor. */
export const MISSIONS: { key: CountKey; label: string; verb: string; one: string; many: string; targets: number[] }[] = [
  { key: "games", label: "Colecionador", verb: "Tenha", one: "jogo na conta", many: "jogos na conta", targets: [1, 10, 25, 50, 100, 250, 500, 1000] },
  { key: "liked", label: "Coração mole", verb: "Curta", one: "jogo", many: "jogos", targets: [5, 15, 30, 50, 100, 200] },
  { key: "rated", label: "Jurado", verb: "Avalie", one: "jogo", many: "jogos", targets: [5, 15, 30, 50, 100, 250, 500] },
  { key: "reviewed", label: "Crítico", verb: "Escreva review de", one: "jogo", many: "jogos", targets: [1, 5, 10, 25, 50, 100, 200] },
  { key: "completed", label: "Zerador", verb: "Finalize", one: "jogo", many: "jogos", targets: [1, 5, 15, 30, 50, 100, 250] },
  { key: "platinums", label: "Platinador", verb: "Platine", one: "jogo", many: "jogos", targets: [1, 3, 5, 10, 25, 50, 100] },
  { key: "lists", label: "Curador", verb: "Crie", one: "lista pública com 3 jogos ou mais", many: "listas públicas com 3 jogos ou mais", targets: [1, 3, 5, 10, 20] },
  { key: "friends", label: "Boa companhia", verb: "Faça", one: "amigo", many: "amigos", targets: [1, 5, 10, 25, 50] },
];
export const STEP_XP = [25, 50, 100, 150, 250, 400, 600, 1000];
/** Cor da badge em cada etapa concluída. */
export const STEP_COLORS = ["--c-green", "--c-blue", "--c-yellow", "--c-orange", "--c-red", "--c-purple", "--c-heart", "--c-star"].map((c) => `var(${c})`);

/** Símbolo atrás do número do nível; muda a cada faixa. */
export const RANKS = [
  { from: 1, shape: "circle", color: "var(--c-text)" },
  { from: 5, shape: "shield", color: "var(--c-green)" },
  { from: 10, shape: "diamond", color: "var(--c-blue)" },
  { from: 20, shape: "hexagon", color: "var(--c-yellow)" },
  { from: 30, shape: "octagon", color: "var(--c-orange)" },
  { from: 50, shape: "star", color: "var(--c-red)" },
  { from: 75, shape: "sun", color: "var(--c-purple)" },
  { from: 100, shape: "crown", color: "var(--c-accent)" },
] as const;
export type Rank = (typeof RANKS)[number];
export const rankOf = (level: number): Rank => RANKS.findLast((r) => level >= r.from) ?? RANKS[0];

/** XP total para chegar a um nível: cada nível pede 100 a mais que o anterior. */
export const xpFor = (level: number) => 50 * level * (level - 1);
export const levelFor = (xp: number) => Math.floor((1 + Math.sqrt(1 + xp / 12.5)) / 2);

export function missionsOf(counts: Counts) {
  return MISSIONS.map((m) => {
    const n = counts[m.key];
    const done = m.targets.filter((t) => n >= t).length;
    return { ...m, n, done, next: m.targets[done] as number | undefined };
  });
}
export type Mission = ReturnType<typeof missionsOf>[number];

export function progressOf(counts: Counts) {
  const missions = missionsOf(counts);
  const actions = XP_RULES.reduce((sum, r) => sum + counts[r.key] * r.xp, 0);
  const xp = missions.reduce((sum, m) => sum + STEP_XP.slice(0, m.done).reduce((a, b) => a + b, 0), actions);
  return { xp, level: levelFor(xp), missions };
}
export type PlayerProgress = ReturnType<typeof progressOf>;
