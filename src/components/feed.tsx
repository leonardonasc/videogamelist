import Link from "next/link";
import { STATUS } from "@/lib/shared";
import type { FeedItem } from "@/server/queries";
import { Ago } from "./ago";
import { Poster } from "./poster";
import { ReviewBody } from "./review";
import { LikedMark, Stars } from "./stars";
import { Avatar, UserLink } from "./user";

function Sentence({ item }: { item: FeedItem }) {
  const game = item.game && (
    <Link href={item.log ? `/review/${item.log.id}` : `/jogo/${item.game.slug}`} className="link font-semibold">
      {item.game.name}
    </Link>
  );
  if (item.type === "status" && item.status) return <>{STATUS[item.status].verb} {game}</>;
  if (item.type === "log" && item.log) {
    const verb = item.log.body ? "escreveu uma review de" : item.log.replay ? "jogou de novo" : "registrou";
    return <>{verb} {game} <Stars rating={item.log.rating} />{!item.log.body && <> <LikedMark liked={item.log.liked} /></>}</>;
  }
  if (item.type === "list" && item.list) {
    return <>criou a lista <Link href={`/lista/${item.list.id}`} className="link font-semibold">{item.list.title}</Link></>;
  }
  if (item.type === "friend" && item.other) return <>fez amizade com <UserLink user={item.other} /></>;
  return null;
}

export function Feed({ items }: { items: FeedItem[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3 py-3.5">
          <UserLink user={item.user} className="shrink-0 self-start"><Avatar user={item.user} size={32} /></UserLink>
          <div className="min-w-0 flex-1 pt-1">
            <p className="text-[15px]"><UserLink user={item.user} /> <Sentence item={item} /></p>
            {item.log?.body && <div className="mt-2"><ReviewBody review={item.log} clamp /></div>}
          </div>
          {/* Coluna única para todas as atividades: capa sem troféu e o tempo embaixo. */}
          <div className="w-20 shrink-0 text-center sm:w-24">
            {item.game && <Poster game={item.game} platinum={false} owner={{ id: item.user.id, status: item.entryStatus }} />}
            <div className="mt-1"><Ago date={item.createdAt} /></div>
          </div>
        </li>
      ))}
    </ul>
  );
}
