import { STATUS, STATUSES } from "@/lib/shared";

/** Status para as listas de escolha, com a cor de cada um. */
export const STATUS_OPTIONS = STATUSES.map((s) => ({
  value: s as string,
  label: STATUS[s].label,
  icon: <span className="m-0.5 size-2.5 rounded-full" style={{ background: STATUS[s].color }} />,
}));
