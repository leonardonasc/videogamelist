// Constantes e formatação usadas tanto no servidor quanto no navegador.
export const STATUSES = ["playing", "completed", "backlog", "paused", "dropped"] as const;
export type StatusKey = (typeof STATUSES)[number];

export const STATUS: Record<StatusKey, { label: string; verb: string; color: string; path: string }> = {
  playing: { label: "Jogando", verb: "está jogando", color: "var(--c-green)", path: "jogando" },
  completed: { label: "Finalizado", verb: "finalizou", color: "var(--c-blue)", path: "finalizado" },
  backlog: { label: "Pensando em jogar", verb: "pensa em jogar", color: "var(--c-orange)", path: "quero-jogar" },
  paused: { label: "Pausado", verb: "pausou", color: "var(--c-yellow)", path: "pausado" },
  dropped: { label: "Abandonado", verb: "abandonou", color: "var(--c-red)", path: "abandonado" },
};

export const MAX_FAVORITES = 4;

/** Dados mínimos de um jogo para desenhar o pôster e abrir os menus. */
export type GameCard = {
  id: number;
  slug: string;
  name: string;
  coverUrl: string | null;
  releaseDate: string | null;
};

export type UserCard = { id: string; name: string; username: string; image: string | null };

export const GENRES = [
  { key: "acao", label: "Ação", steam: 19, igdb: "themes = (1)" },
  { key: "aventura", label: "Aventura", steam: 21, igdb: "genres = (31)" },
  { key: "rpg", label: "RPG", steam: 122, igdb: "genres = (12)" },
  { key: "tiro", label: "Tiro", steam: 1774, igdb: "genres = (5)" },
  { key: "plataforma", label: "Plataforma", steam: 1625, igdb: "genres = (8)" },
  { key: "puzzle", label: "Puzzle", steam: 1664, igdb: "genres = (9)" },
  { key: "estrategia", label: "Estratégia", steam: 9, igdb: "genres = (15)" },
  { key: "simulacao", label: "Simulação", steam: 599, igdb: "genres = (13)" },
  { key: "terror", label: "Terror", steam: 1667, igdb: "themes = (19)" },
  { key: "luta", label: "Luta", steam: 1743, igdb: "genres = (4)" },
  { key: "corrida", label: "Corrida", steam: 699, igdb: "genres = (10)" },
  { key: "esportes", label: "Esportes", steam: 701, igdb: "genres = (14)" },
  { key: "indie", label: "Indie", steam: 492, igdb: "genres = (32)" },
] as const;

export const SORTS = [
  { key: "populares", label: "Populares" },
  { key: "melhores", label: "Mais bem avaliados" },
  { key: "novos", label: "Lançamentos" },
  { key: "em-breve", label: "Em breve" },
] as const;
export type SortKey = (typeof SORTS)[number]["key"];

export const year = (iso: string | null) => iso?.slice(0, 4) ?? null;

/** "2026-03-04" -> "4 de mar. de 2026", sem deslocar o dia pelo fuso. */
export function formatDay(iso: string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  return new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

/** Dia atual no fuso de quem usa (não em UTC). Só chame no navegador. */
export const today = () => new Date().toLocaleDateString("sv-SE");

export const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

/** Id numérico vindo da URL, ou null se não for um inteiro que caiba no banco. */
export function toId(raw: string) {
  const id = Number(raw);
  return /^\d+$/.test(raw) && id > 0 && id <= 2_147_483_647 ? id : null;
}
