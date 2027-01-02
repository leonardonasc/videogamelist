import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { STATUS, year } from "@/lib/shared";
import type { FeedItem } from "@/server/queries";
import { Ago } from "./ago";
import { Poster } from "./poster";
import { ReviewBody } from "./review";
import { LikeButton } from "./social";
import { LikedMark, Stars } from "./stars";
import { Avatar, UserLink } from "./user";

/** O que a pessoa fez. O nome do jogo vem logo abaixo como título; numa review, o próprio texto já diz. */
function Action({ item }: { item: FeedItem }) {
  if (item.type === "status" && item.status) return STATUS[item.status].verb;
  if (item.type === "log" && item.log) return item.log.body ? null : item.log.replay ? "jogou de novo" : "registrou";
  if (item.type === "list" && item.list) {
    return <>criou a lista <Link href={`/lista/${item.list.id}`} className="link font-semibold">{item.list.title}</Link></>;
  }
  if (item.type === "friend" && item.other) return <>fez amizade com <UserLink user={item.other} /></>;
  return null;
}

/** Em duas colunas quando há espaço: capa com o cabeçalho ao lado e, nas reviews, o texto embaixo na largura toda. */
export function Feed({ items }: { items: FeedItem[] }) {
  return (
    <div className="@container">
      <ul className="grid grid-cols-1 gap-x-8 @xl:grid-cols-2">
        {items.map((item) => <FeedCard key={item.id} item={item} />)}
      </ul>
    </div>
  );
}

function FeedCard({ item }: { item: FeedItem }) {
  const { game, log } = item;
  const href = log ? `/review/${log.id}` : game && `/jogo/${game.slug}`;
  return (
    <li className="border-b border-line py-5">
      <div className="flex items-center gap-4">
        {game && <div className="w-[70px] shrink-0"><Poster game={game} platinum={false} owner={{ id: item.user.id, status: item.entryStatus }} /></div>}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm">
            <UserLink user={item.user} className="shrink-0"><Avatar user={item.user} size={24} /></UserLink>
            <p className="min-w-0 break-words"><UserLink user={item.user} /> <Action item={item} /></p>
          </div>
          {game && href && (
            <h3 className="mt-2 font-serif text-xl leading-tight font-bold break-words">
              <Link href={href} className="link">{game.name}</Link>{" "}
              <span className="font-sans text-base font-normal text-mute">{year(game.releaseDate)}</span>
            </h3>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {log && <Stars rating={log.rating} className="text-base leading-none" />}
            {log && <LikedMark liked={log.liked} />}
            {log && log.comments > 0 && (
              <Link href={`/review/${log.id}#comentarios`} aria-label={`Comentários (${log.comments})`} className="inline-flex items-center gap-1 text-sm text-mute hover:text-ink">
                <MessageSquare className="size-3.5" /> {log.comments}
              </Link>
            )}
            <Ago date={item.createdAt} />
          </div>
        </div>
      </div>
      {log?.body && (
        <>
          <div className="mt-4"><ReviewBody review={log} clamp /></div>
          <div className="mt-3"><LikeButton target={{ logId: log.id }} likes={log.likes} liked={log.likedByMe} label="Curtir review" /></div>
        </>
      )}
    </li>
  );
}
