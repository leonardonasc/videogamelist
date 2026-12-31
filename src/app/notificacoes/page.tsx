import type { Metadata } from "next";
import Link from "next/link";
import { Ago } from "@/components/ago";
import { FriendButton } from "@/components/social";
import { MarkRead, UnreadDot } from "@/components/tabs";
import { Empty, PageTitle } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { requireViewer } from "@/server/auth";
import { getFriendStates, getNotifications } from "@/server/queries";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  const items = await getNotifications(viewer.id);
  const states = await getFriendStates(viewer.id, items.filter((n) => n.type === "friend_request").map((n) => n.actor.id));
  return (
    <div className="wrap max-w-[680px]">
      <MarkRead unread={items.filter((n) => !n.readAt).length} />
      <PageTitle>Notificações</PageTitle>
      {items.length ? (
        <ul className="mt-5 divide-y divide-line">
          {items.map((n) => {
            const target = n.log ? (
              <>seu registro de <Link href={`/review/${n.log.id}`} className="link font-semibold">{n.log.game}</Link></>
            ) : (
              n.list && <>sua lista <Link href={`/lista/${n.list.id}`} className="link font-semibold">{n.list.title}</Link></>
            );
            return (
              <li key={n.id} className="flex items-start gap-3 py-3.5">
                <UserLink user={n.actor} className="shrink-0"><Avatar user={n.actor} size={36} /></UserLink>
                <div className="min-w-0 flex-1 pt-1 text-[15px]">
                  <UserLink user={n.actor} />{" "}
                  {n.type === "friend_request" && "quer ser seu amigo."}
                  {n.type === "friend_accept" && "aceitou seu convite de amizade."}
                  {n.type === "like" && <>curtiu {target}</>}
                  {n.type === "comment" && <>comentou em {target}</>}
                  {n.comment && <p className="mt-1 line-clamp-2 break-words text-mute">{n.comment}</p>}
                  {n.type === "friend_request" && states[n.actor.id] === "received" && (
                    <div className="mt-2"><FriendButton user={n.actor} state="received" /></div>
                  )}
                </div>
                <span className="pt-1"><Ago date={n.createdAt} /></span>
                <UnreadDot unread={!n.readAt} />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-6"><Empty>Nenhuma notificação. Convites, curtidas e comentários aparecem aqui.</Empty></div>
      )}
    </div>
  );
}
