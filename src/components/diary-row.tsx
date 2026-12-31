"use client";

import { MessageSquareText } from "lucide-react";
import Link from "next/link";
import { year } from "@/lib/shared";
import type { Review } from "@/server/queries";
import { ContextArea, MenuButton } from "./menu";
import { Poster } from "./poster";
import { useReviewMenu } from "./review";
import { LikedMark, ReplayMark, Stars } from "./stars";

export function DiaryRow({ log }: { log: Review }) {
  const menu = useReviewMenu(log);
  return (
    <ContextArea entries={menu}>
      <li className="flex items-center gap-3 py-2.5 sm:gap-4">
        <span className="w-8 text-center text-2xl text-ink tabular-nums">{Number(log.playedOn!.slice(8))}</span>
        <div className="w-10 shrink-0"><Poster game={log.game} platinum={log.platinum} /></div>
        <p className="min-w-0 flex-1 truncate font-serif text-lg font-bold">
          <Link href={`/review/${log.id}`} className="link">{log.game.name}</Link>{" "}
          <span className="font-sans text-sm font-normal text-mute">{year(log.game.releaseDate)}</span>
        </p>
        <Stars rating={log.rating} />
        <span className="hidden w-16 items-center justify-end gap-2 sm:flex">
          <LikedMark liked={log.liked} />
          <ReplayMark replay={log.replay} />
          {log.body && <MessageSquareText aria-label="Tem review" className="size-4 text-mute" />}
        </span>
        <MenuButton entries={menu} label={`Opções do registro de ${log.game.name}`} className="rounded p-1 text-mute hover:text-ink" />
      </li>
    </ContextArea>
  );
}
