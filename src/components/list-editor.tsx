"use client";

import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { type GameCard, year } from "@/lib/shared";
import { saveList } from "@/server/actions";
import { Cover } from "./cover";
import { GamePicker } from "./game-picker";
import { report, useApp } from "./providers";
import { Select } from "./select";

type Item = { game: GameCard; note: string };
export type ListDraft = { id?: number; title: string; description: string; ranked: boolean; isPublic: boolean; items: Item[] };

export function ListEditor({ initial }: { initial: ListDraft }) {
  const router = useRouter();
  const { reload } = useApp();
  const [items, setItems] = useState(initial.items);
  const [ranked, setRanked] = useState(initial.ranked);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);

  const move = (from: number, to: number) =>
    setItems((list) => {
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaving(true);
    let saved: number | undefined;
    const action = saveList({
      id: initial.id,
      title: String(form.get("title")),
      description: String(form.get("description")),
      ranked,
      isPublic: form.get("visibility") === "public",
      items: items.map((i) => ({ gameId: i.game.id, note: i.note })),
    }).then((r) => {
      if (r.ok) saved = r.id;
      return r;
    });
    const ok = await report(action, "Lista salva.");
    setSaving(false);
    if (ok) {
      void reload();
      router.push(`/lista/${saved}`);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div>
            <label htmlFor="l-title" className="label">Nome</label>
            <input id="l-title" name="title" required maxLength={120} defaultValue={initial.title} className="field" />
          </div>
          <div>
            <label htmlFor="l-visibility" className="label">Quem pode ver</label>
            <Select
              id="l-visibility"
              name="visibility"
              defaultValue={initial.isPublic ? "public" : "private"}
              groups={[{ options: [{ value: "public", label: "Todo mundo" }, { value: "private", label: "Só eu" }] }]}
            />
          </div>
          <label className="flex items-center gap-2 text-[15px]">
            <input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} className="size-4 accent-[#00812f]" />
            Lista numerada (ranking)
          </label>
        </div>
        <div className="flex flex-col">
          <label htmlFor="l-description" className="label">Descrição</label>
          <textarea id="l-description" name="description" rows={6} maxLength={3000} defaultValue={initial.description} className="field flex-1" />
        </div>
      </div>

      <div className="mt-8">
        <span className="label">Adicionar jogos</span>
        <GamePicker
          placeholder="Busque um jogo para adicionar"
          onPick={(game) => {
            if (items.some((i) => i.game.id === game.id)) toast.error(`${game.name} já está na lista.`);
            else setItems([...items, { game, note: "" }]);
          }}
        />
      </div>

      {items.length > 0 && (
        <ol className="mt-3 overflow-hidden rounded-md bg-panel">
          {items.map((item, i) => (
            <li
              key={item.game.id}
              onDragOver={(e) => {
                if (dragging === null) return;
                e.preventDefault();
                if (dragging !== i) {
                  move(dragging, i);
                  setDragging(i);
                }
              }}
              className={`flex items-center gap-3 border-b border-line p-2.5 last:border-b-0 ${dragging === i ? "opacity-40" : ""}`}
            >
              <span
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", item.game.name);
                  setDragging(i);
                }}
                onDragEnd={() => setDragging(null)}
                title="Arraste para reordenar"
                className="hidden cursor-grab text-mute sm:block"
              >
                <GripVertical className="size-4" />
              </span>
              {ranked && <span className="w-6 text-center text-ink tabular-nums">{i + 1}</span>}
              <span className="w-10 shrink-0"><Cover game={item.game} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">
                  {item.game.name} <span className="font-normal text-mute">{year(item.game.releaseDate)}</span>
                </p>
                <input
                  aria-label={`Comentário sobre ${item.game.name}`}
                  placeholder="Comentário (opcional)"
                  maxLength={500}
                  value={item.note}
                  onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                  className="mt-1 w-full bg-transparent text-sm text-text outline-none placeholder:text-mute focus:underline focus:decoration-blue focus:underline-offset-4"
                />
              </div>
              <span className="flex shrink-0">
                <button type="button" aria-label={`Subir ${item.game.name}`} disabled={i === 0} onClick={() => move(i, i - 1)} className="p-1.5 text-mute hover:text-ink disabled:opacity-30">
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" aria-label={`Descer ${item.game.name}`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)} className="p-1.5 text-mute hover:text-ink disabled:opacity-30">
                  <ArrowDown className="size-4" />
                </button>
                <button type="button" aria-label={`Tirar ${item.game.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))} className="p-1.5 text-mute hover:text-red">
                  <X className="size-4" />
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn" onClick={() => router.back()}>Cancelar</button>
        <button type="submit" disabled={saving} className="btn btn-green">{saving ? "Salvando…" : "Salvar lista"}</button>
      </div>
    </form>
  );
}
