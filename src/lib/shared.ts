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

/** Seções do perfil que a pessoa pode reordenar, na ordem padrão. */
export const PROFILE_SECTIONS = ["favoritos", "jogando", "platinas", "conquistas", "atualizados", "reviews", "atividade"] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** Ordem salva, sem chaves que não existem mais e com as que faltam no fim. */
export const sectionOrder = (saved: string[]): ProfileSection[] => [
  ...new Set([...saved.filter((s): s is ProfileSection => (PROFILE_SECTIONS as readonly string[]).includes(s)), ...PROFILE_SECTIONS]),
];

/** Nível do perfil pela quantidade de jogos na conta, do menor para o maior. */
export const LEVELS = [
  { from: 1, label: "Iniciante", color: "var(--c-mute)" },
  { from: 5, label: "Curioso", color: "var(--c-text)" },
  { from: 10, label: "Jogador", color: "var(--c-green)" },
  { from: 25, label: "Entusiasta", color: "var(--c-blue)" },
  { from: 50, label: "Colecionador", color: "var(--c-yellow)" },
  { from: 100, label: "Veterano", color: "var(--c-orange)" },
  { from: 250, label: "Mestre", color: "var(--c-red)" },
  { from: 500, label: "Lenda", color: "var(--c-pink)" },
  { from: 1000, label: "Mítico", color: "var(--c-ink)" },
] as const;
export type Level = (typeof LEVELS)[number];
/** Nível de quem tem `games` jogos, ou undefined sem nenhum. */
export const levelOf = (games: number): Level | undefined => LEVELS.findLast((l) => games >= l.from);

/** Raridade pela porcentagem de jogadores da Steam que tem a conquista, da mais comum para a mais rara. */
export const RARITIES = [
  { key: "comum", label: "Comum", plural: "Comuns", from: 50, color: "var(--c-bar)" },
  { key: "incomum", label: "Incomum", plural: "Incomuns", from: 25, color: "var(--c-green)" },
  { key: "rara", label: "Rara", plural: "Raras", from: 10, color: "var(--c-blue)" },
  { key: "epica", label: "Épica", plural: "Épicas", from: 5, color: "var(--c-orange)" },
  { key: "lendaria", label: "Lendária", plural: "Lendárias", from: 0, color: "var(--c-pink)" },
] as const;
export type RarityKey = (typeof RARITIES)[number]["key"];
export const rarityOf = (percent: number) => RARITIES.find((r) => percent >= r.from) ?? RARITIES[RARITIES.length - 1];

export const formatPercent = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const formatHours = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: n < 100 ? 1 : 0 })} h`;

/** Dados mínimos de um jogo para desenhar o pôster e abrir os menus. */
export type GameCard = {
  id: number;
  slug: string;
  name: string;
  coverUrl: string | null;
  releaseDate: string | null;
  platforms: string[];
};

export type UserCard = { id: string; name: string; username: string; image: string | null };

export const GENRES = [
  { key: "acao", label: "Ação", steam: 19, igdb: "themes = (1)", wikidata: [270948, 343568, 1422746, 1163960] },
  { key: "aventura", label: "Aventura", steam: 21, igdb: "genres = (31)", wikidata: [23916, 343568, 11590806] },
  { key: "rpg", label: "RPG", steam: 122, igdb: "genres = (12)", wikidata: [744038, 1422746, 175173, 1529437] },
  { key: "tiro", label: "Tiro", steam: 1774, igdb: "genres = (5)", wikidata: [4282636, 185029, 380266, 1044478] },
  { key: "plataforma", label: "Plataforma", steam: 1625, igdb: "genres = (8)", wikidata: [828322, 19643088] },
  { key: "puzzle", label: "Puzzle", steam: 1664, igdb: "genres = (9)", wikidata: [54767, 7802107] },
  { key: "estrategia", label: "Estratégia", steam: 9, igdb: "genres = (15)", wikidata: [472055, 208189, 2176159, 2313710, 1137896] },
  { key: "simulacao", label: "Simulação", steam: 599, igdb: "genres = (13)", wikidata: [1610017, 1198141, 1199309, 588289, 4740553] },
  { key: "terror", label: "Terror", steam: 1667, igdb: "themes = (19)", wikidata: [11338014, 333967] },
  { key: "luta", label: "Luta", steam: 1743, igdb: "genres = (4)", wikidata: [846224, 401831] },
  { key: "corrida", label: "Corrida", steam: 699, igdb: "genres = (10)", wikidata: [860750] },
  { key: "esportes", label: "Esportes", steam: 701, igdb: "genres = (14)", wikidata: [868217, 1478420, 63915391, 63915027, 62019045] },
  { key: "indie", label: "Indie", steam: 492, igdb: "genres = (32)", wikidata: [2762504] },
] satisfies { key: string; label: string; steam: number; igdb: string; wikidata: number[] }[];

/** Plataformas com o id de cada uma nas APIs. `label` é o que fica gravado no jogo e na coleção. */
export const PLATFORMS: { key: string; label: string; group: string; igdb: number[]; wikidata: number[] }[] = [
  { key: "windows", label: "Windows", group: "PC", igdb: [6], wikidata: [1406] },
  { key: "macos", label: "macOS", group: "PC", igdb: [14], wikidata: [14116, 13522376, 43627, 75687] },
  { key: "linux", label: "Linux", group: "PC", igdb: [3], wikidata: [388] },
  { key: "dos", label: "DOS", group: "PC", igdb: [13], wikidata: [170434, 47604] },
  { key: "ps5", label: "PlayStation 5", group: "PlayStation", igdb: [167], wikidata: [63184502] },
  { key: "ps4", label: "PlayStation 4", group: "PlayStation", igdb: [48], wikidata: [5014725] },
  { key: "ps3", label: "PlayStation 3", group: "PlayStation", igdb: [9], wikidata: [10683] },
  { key: "ps2", label: "PlayStation 2", group: "PlayStation", igdb: [8], wikidata: [10680] },
  { key: "ps1", label: "PlayStation", group: "PlayStation", igdb: [7], wikidata: [10677] },
  { key: "ps-vita", label: "PlayStation Vita", group: "PlayStation", igdb: [46], wikidata: [188808] },
  { key: "psp", label: "PSP", group: "PlayStation", igdb: [38], wikidata: [170325] },
  { key: "xbox-series", label: "Xbox Series X|S", group: "Xbox", igdb: [169], wikidata: [98973368] },
  { key: "xbox-one", label: "Xbox One", group: "Xbox", igdb: [49], wikidata: [13361286] },
  { key: "xbox-360", label: "Xbox 360", group: "Xbox", igdb: [12], wikidata: [48263] },
  { key: "xbox", label: "Xbox", group: "Xbox", igdb: [11], wikidata: [132020] },
  { key: "switch-2", label: "Nintendo Switch 2", group: "Nintendo", igdb: [508], wikidata: [122761124] },
  { key: "switch", label: "Nintendo Switch", group: "Nintendo", igdb: [130], wikidata: [19610114] },
  { key: "wii-u", label: "Wii U", group: "Nintendo", igdb: [41], wikidata: [56942] },
  { key: "wii", label: "Wii", group: "Nintendo", igdb: [5], wikidata: [8079] },
  { key: "gamecube", label: "GameCube", group: "Nintendo", igdb: [21], wikidata: [182172] },
  { key: "n64", label: "Nintendo 64", group: "Nintendo", igdb: [4], wikidata: [184839] },
  { key: "snes", label: "Super Nintendo", group: "Nintendo", igdb: [19, 58], wikidata: [183259] },
  { key: "nes", label: "Nintendinho (NES)", group: "Nintendo", igdb: [18, 99], wikidata: [172742, 135321] },
  { key: "3ds", label: "Nintendo 3DS", group: "Nintendo", igdb: [37], wikidata: [203597] },
  { key: "ds", label: "Nintendo DS", group: "Nintendo", igdb: [20], wikidata: [170323, 637178] },
  { key: "gba", label: "Game Boy Advance", group: "Nintendo", igdb: [24], wikidata: [188642] },
  { key: "gbc", label: "Game Boy Color", group: "Nintendo", igdb: [22], wikidata: [203992] },
  { key: "gb", label: "Game Boy", group: "Nintendo", igdb: [33], wikidata: [186437] },
  { key: "dreamcast", label: "Dreamcast", group: "Sega", igdb: [23], wikidata: [184198] },
  { key: "saturn", label: "Sega Saturn", group: "Sega", igdb: [32], wikidata: [200912] },
  { key: "mega-drive", label: "Mega Drive", group: "Sega", igdb: [29], wikidata: [10676] },
  { key: "sega-cd", label: "Sega CD", group: "Sega", igdb: [78], wikidata: [1047516] },
  { key: "32x", label: "Sega 32X", group: "Sega", igdb: [30], wikidata: [1063978] },
  { key: "master-system", label: "Master System", group: "Sega", igdb: [64], wikidata: [209868] },
  { key: "game-gear", label: "Game Gear", group: "Sega", igdb: [35], wikidata: [751719] },
  { key: "android", label: "Android", group: "Celular", igdb: [39], wikidata: [94] },
  { key: "ios", label: "iOS", group: "Celular", igdb: [34], wikidata: [48493, 64350339] },
  { key: "arcade", label: "Arcade", group: "Outros", igdb: [52], wikidata: [192851] },
  { key: "atari-2600", label: "Atari 2600", group: "Outros", igdb: [59], wikidata: [206261] },
  { key: "atari-7800", label: "Atari 7800", group: "Outros", igdb: [60], wikidata: [753600] },
  { key: "jaguar", label: "Atari Jaguar", group: "Outros", igdb: [62], wikidata: [650601] },
  { key: "lynx", label: "Atari Lynx", group: "Outros", igdb: [61], wikidata: [753657] },
  { key: "neo-geo", label: "Neo Geo", group: "Outros", igdb: [79, 80], wikidata: [1054350] },
  { key: "turbografx", label: "TurboGrafx-16", group: "Outros", igdb: [86], wikidata: [1057377] },
  { key: "3do", label: "3DO", group: "Outros", igdb: [50], wikidata: [229429] },
  { key: "msx", label: "MSX", group: "Outros", igdb: [27], wikidata: [853547, 11232203] },
  { key: "amiga", label: "Amiga", group: "Outros", igdb: [16], wikidata: [100047, 471094] },
  { key: "c64", label: "Commodore 64", group: "Outros", igdb: [15], wikidata: [99775] },
  { key: "zx-spectrum", label: "ZX Spectrum", group: "Outros", igdb: [26], wikidata: [23882] },
];
export const PLATFORM_GROUPS = [...new Set(PLATFORMS.map((p) => p.group))].map((name) => ({
  name,
  platforms: PLATFORMS.filter((p) => p.group === name),
}));

/** Plataformas que a pessoa pode escolher em um jogo. Sem nenhuma no catálogo, valem todas. */
export const platformChoices = (game: string[]) => (game.length ? game : PLATFORMS.map((p) => p.label));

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

/** Nome sem acento, marca nem pontuação, para comparar jogos e empresas de fontes diferentes. */
export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f™®©]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Quanto menor, mais o nome se parece com o que foi buscado. */
export function distance(name: string, query: string) {
  const n = normalize(name);
  const q = normalize(query);
  if (n === q) return 0;
  if (n.startsWith(`${q} `)) return 1;
  if (n.startsWith(q)) return 2;
  return ` ${n}`.includes(` ${q}`) ? 3 : 4;
}

export const companyHref = (name: string) => `/empresa/${encodeURIComponent(name)}`;

export const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

/** Só aceita caminhos internos, para o "voltar" não levar a outro site. */
export const safePath = (path?: string) => (path && /^\/(?![/\\])/.test(path) ? path : "/");

/** Id numérico vindo da URL, ou null se não for um inteiro que caiba no banco. */
export function toId(raw: string) {
  const id = Number(raw);
  return /^\d+$/.test(raw) && id > 0 && id <= 2_147_483_647 ? id : null;
}
