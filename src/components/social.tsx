"use client";

import { Check, Clock, Heart, UserPlus } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { plural, type UserCard } from "@/lib/shared";
import { addComment, addFriend, deleteComment, removeFriend, setLike, type Target } from "@/server/actions";
import type { FriendState } from "@/server/queries";
import { Ago } from "./ago";
import { report, useApp } from "./providers";
import { Avatar, UserLink } from "./user";

/** Com `label`, mostra o texto ("Curtir review") e o total por extenso; sem ele, só o número. */
export function LikeButton({ target, likes, liked, label }: { target: Target; likes: number; liked: boolean; label?: string }) {
  const { viewer } = useApp();
  const [, start] = useTransition();
  const [state, setState] = useOptimistic({ likes, liked });
  return (
    <button
      type="button"
      aria-pressed={state.liked}
      aria-label={`${state.liked ? "Descurtir" : "Curtir"} (${state.likes})`}
      className="group inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"
      onClick={() =>
        start(async () => {
          if (viewer) setState({ liked: !state.liked, likes: state.likes + (state.liked ? -1 : 1) });
          await report(setLike({ target, liked: !state.liked }));
        })
      }
    >
      <Heart className={`size-4 ${state.liked ? "fill-heart text-heart" : "group-hover:text-heart"}`} />
      {label ? (
        <>
          <span className="font-semibold text-text group-hover:text-ink">{state.liked ? "Curtida" : label}</span>
          {state.likes > 0 && <span className="tabular-nums">{plural(state.likes, "curtida", "curtidas")}</span>}
        </>
      ) : (
        state.likes
      )}
    </button>
  );
}

export function FriendButton({ user, state }: { user: UserCard; state: FriendState }) {
  const { confirm, reload } = useApp();
  const [pending, start] = useTransition();
  if (state === "self") return null;
  const run = (action: () => ReturnType<typeof addFriend>, message: string) =>
    start(async () => {
      if (await report(action(), message)) void reload();
    });

  if (state === "received") {
    return (
      <span className="flex gap-2">
        <button type="button" disabled={pending} className="btn btn-primary" onClick={() => run(() => addFriend(user.id), `Você e ${user.name} agora são amigos.`)}>
          Aceitar
        </button>
        <button type="button" disabled={pending} className="btn" onClick={() => run(() => removeFriend(user.id), "Convite recusado.")}>
          Recusar
        </button>
      </span>
    );
  }
  if (state === "sent") {
    return (
      <button type="button" disabled={pending} className="btn" title="Cancelar convite" onClick={() => run(() => removeFriend(user.id), "Convite cancelado.")}>
        <Clock className="size-4" /> Cancelar convite
      </button>
    );
  }
  if (state === "friends") {
    return (
      <button
        type="button"
        disabled={pending}
        className="btn"
        title="Desfazer amizade"
        onClick={async () => {
          const sure = await confirm({
            title: `Desfazer amizade com ${user.name}?`,
            description: "Vocês deixam de ver a atividade um do outro na página inicial.",
            action: "Desfazer amizade",
          });
          if (sure) run(() => removeFriend(user.id), "Amizade desfeita.");
        }}
      >
        <Check className="size-4 text-green" /> Amigos
      </button>
    );
  }
  return (
    <button type="button" disabled={pending} className="btn btn-primary" onClick={() => run(() => addFriend(user.id), "Convite enviado.")}>
      <UserPlus className="size-4" /> Adicionar
    </button>
  );
}

type CommentData = { id: number; body: string; createdAt: Date; user: UserCard };

export function Comments({ target, comments }: { target: Target; comments: CommentData[] }) {
  const { viewer } = useApp();
  const [pending, start] = useTransition();
  const [body, setBody] = useState("");
  return (
    <div>
      <ul className="divide-y divide-line">
        {comments.map((c) => (
          <li key={c.id} className="flex gap-3 py-4">
            <UserLink user={c.user} className="shrink-0"><Avatar user={c.user} size={32} /></UserLink>
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-2">
                <UserLink user={c.user} />
                <Ago date={c.createdAt} />
                {viewer?.id === c.user.id && (
                  <button
                    type="button"
                    disabled={pending}
                    className="ml-auto text-sm text-mute hover:text-red"
                    onClick={() => start(async () => void (await report(deleteComment(c.id), "Comentário excluído.")))}
                  >
                    Excluir
                  </button>
                )}
              </p>
              <p className="prose-text mt-1">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
      {!comments.length && <p className="py-4 text-mute">Nenhum comentário ainda.</p>}
      {viewer && (
        <form
          className="mt-2 flex flex-col items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              if (await report(addComment({ target, body }))) setBody("");
            });
          }}
        >
          <textarea
            aria-label="Seu comentário"
            placeholder="Escreva um comentário"
            rows={3}
            required
            maxLength={2000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="field"
          />
          <button type="submit" disabled={pending || !body.trim()} className="btn btn-primary">
            {pending ? "Enviando…" : "Comentar"}
          </button>
        </form>
      )}
    </div>
  );
}
