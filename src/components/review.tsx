"use client";

import { BookOpen, Copy, Heart, MessageSquare, PenLine, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDay, year } from "@/lib/shared";
import { deleteLog, setLike } from "@/server/actions";
import type { Review } from "@/server/queries";
import { Ago } from "./ago";
import { ContextArea, MenuButton, type MenuEntry } from "./menu";
import { copyLink, Poster } from "./poster";
import { report, useApp } from "./providers";
import { LikeButton } from "./social";
import { LikedMark, Stars } from "./stars";
import { Avatar, UserLink } from "./user";

export function useReviewMenu(review: Review, afterDelete?: string): MenuEntry[] {
  const app = useApp();
  const router = useRouter();
  const href = `/review/${review.id}`;
  const menu: MenuEntry[] = [
    { label: review.body ? "Abrir review" : "Abrir registro", icon: BookOpen, onSelect: () => router.push(href) },
    { label: "Copiar link", icon: Copy, onSelect: () => void copyLink(href) },
  ];
  if (app.viewer) {
    menu.push({
      label: "Curtir",
      icon: Heart,
      checked: review.likedByMe,
      onSelect: () => void report(setLike({ target: { logId: review.id }, liked: !review.likedByMe })),
    });
  }
  if (app.viewer?.id === review.user.id) {
    menu.push(
      "separator",
      { label: "Editar", icon: PenLine, onSelect: () => app.openLog(review.game, review) },
      {
        label: "Excluir",
        icon: Trash2,
        danger: true,
        onSelect: async () => {
          const sure = await app.confirm({
            title: `Excluir ${review.body ? "esta review" : "este registro"}?`,
            description: `O que você escreveu sobre ${review.game.name}, com as curtidas e os comentários, será apagado de vez.`,
            action: "Excluir",
          });
          if (sure && (await report(deleteLog(review.id), review.body ? "Review excluída." : "Registro excluído.")) && afterDelete) router.push(afterDelete);
        },
      },
    );
  }
  return menu;
}

/** Texto da review; spoilers só aparecem quando a pessoa pede. */
export function ReviewBody({ review, clamp }: { review: Pick<Review, "id" | "body" | "spoilers">; clamp?: boolean }) {
  const [revealed, setRevealed] = useState(false);
  if (!review.body) return null;
  if (review.spoilers && !revealed) {
    return (
      <p className="text-[15px] italic">
        Esta review contém spoilers.{" "}
        <button type="button" className="link underline underline-offset-2" onClick={() => setRevealed(true)}>Ler mesmo assim</button>
      </p>
    );
  }
  const long = clamp && review.body.length > 420;
  return (
    <div className="prose-text font-serif text-base">
      {long ? `${review.body.slice(0, 380).trimEnd()}… ` : review.body}
      {long && <Link href={`/review/${review.id}`} className="link font-sans text-[15px] font-semibold">ler mais</Link>}
    </div>
  );
}

/** Quando jogou (ou registrou), dizendo se foi de novo: "Jogou de novo em 23 de out. de 2026". */
export function PlayedOn({ review }: { review: Pick<Review, "replay" | "playedOn" | "createdAt"> }) {
  const verb = review.replay ? "Jogou de novo" : "Jogou";
  if (review.playedOn) return <>{verb} em {formatDay(review.playedOn)}</>;
  return <>{review.replay && `${verb} · `}<Ago date={review.createdAt} /></>;
}

/** `showGame={false}` na página do jogo e `showUser={false}` no perfil, onde a informação seria repetida. */
export function ReviewCard({ review, showGame = true, showUser = true }: { review: Review; showGame?: boolean; showUser?: boolean }) {
  const menu = useReviewMenu(review);
  return (
    <ContextArea entries={menu}>
      <article className="flex gap-5 border-b border-line py-5 last:border-b-0">
        {showGame ? (
          <div className="w-[70px] shrink-0"><Poster game={review.game} platinum={false} owner={{ id: review.user.id, status: review.status }} /></div>
        ) : (
          <UserLink user={review.user} className="shrink-0 self-start"><Avatar user={review.user} size={40} /></UserLink>
        )}
        <div className="min-w-0 flex-1">
          {showGame && showUser && (
            <p className="mb-1.5 flex items-center gap-2 text-sm">
              <UserLink user={review.user} className="shrink-0"><Avatar user={review.user} size={22} /></UserLink>
              <UserLink user={review.user} />
            </p>
          )}
          {showGame ? (
            <h3 className="font-serif text-[22px] leading-tight font-bold break-words">
              <Link href={`/review/${review.id}`} className="link">{review.game.name}</Link>{" "}
              <span className="font-sans text-lg font-normal text-mute">{year(review.game.releaseDate)}</span>
            </h3>
          ) : (
            <UserLink user={review.user} />
          )}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-mute">
            <Stars rating={review.rating} className="text-lg leading-none" />
            <LikedMark liked={review.liked} />
            <Link href={`/review/${review.id}`} className="hover:text-ink"><PlayedOn review={review} /></Link>
          </p>
          <div className="mt-3"><ReviewBody review={review} clamp /></div>
          <div className="mt-4 flex items-center gap-4">
            <LikeButton target={{ logId: review.id }} likes={review.likes} liked={review.likedByMe} label="Curtir review" />
            <Link
              href={`/review/${review.id}#comentarios`}
              aria-label={`Comentários (${review.comments})`}
              className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"
            >
              <MessageSquare className="size-4" /> {review.comments}
            </Link>
            <MenuButton entries={menu} label="Opções da review" className="ml-auto rounded p-1 text-mute hover:text-ink" />
          </div>
        </div>
      </article>
    </ContextArea>
  );
}

/** Botão de opções isolado, para a página da review. */
export function ReviewOptions({ review }: { review: Review }) {
  return (
    <MenuButton entries={useReviewMenu(review, `/u/${review.user.username}/reviews`)} label="Opções da review" className="btn">
      Opções
    </MenuButton>
  );
}
