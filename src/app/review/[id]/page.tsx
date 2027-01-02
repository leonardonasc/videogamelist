import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Poster } from "@/components/poster";
import { ReviewBody, ReviewOptions } from "@/components/review";
import { Comments, LikeButton } from "@/components/social";
import { LikedMark, ReplayMark, Stars } from "@/components/stars";
import { Backdrop, Section } from "@/components/ui";
import { Avatar, UserLink } from "@/components/user";
import { formatDay, toId, year } from "@/lib/shared";
import { getViewer } from "@/server/auth";
import { getGame } from "@/server/games";
import { getComments, getReviews } from "@/server/queries";

const load = cache(async (raw: string) => {
  const id = toId(raw);
  if (!id) return null;
  const viewer = await getViewer();
  return (await getReviews({ id, viewerId: viewer?.id }))[0] ?? null;
});

export async function generateMetadata({ params }: PageProps<"/review/[id]">): Promise<Metadata> {
  const review = await load((await params).id);
  return { title: review ? `${review.game.name} por ${review.user.name}` : "Review não encontrada" };
}

export default async function ReviewPage({ params }: PageProps<"/review/[id]">) {
  const review = await load((await params).id);
  if (!review) notFound();
  const [viewer, comments, game] = await Promise.all([getViewer(), getComments({ logId: review.id }), getGame(review.game.slug)]);
  return (
    <>
      <Backdrop url={game?.backdropUrl ?? null} />
      <div className={`wrap relative ${game?.backdropUrl ? "pt-44 sm:pt-72" : "pt-8"}`}>
        <div className="flex gap-5 sm:gap-9">
          <div className="w-24 shrink-0 sm:w-40"><Poster game={review.game} platinum={review.platinum} owner={{ id: review.user.id, status: review.status }} eager /></div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 border-b border-line pb-3 text-[15px]">
              <UserLink user={review.user} className="shrink-0"><Avatar user={review.user} size={28} /></UserLink>
              <span>{review.body ? "Review de" : "Registro de"} <UserLink user={review.user} /></span>
            </p>
            <h1 className="mt-3 font-serif text-2xl leading-tight font-bold sm:text-3xl">
              <Link href={`/jogo/${review.game.slug}`} className="link">{review.game.name}</Link>{" "}
              <span className="font-sans text-lg font-normal text-mute">{year(review.game.releaseDate)}</span>
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px]">
              <Stars rating={review.rating} className="text-xl" />
              <LikedMark liked={review.liked} />
              <ReplayMark replay={review.replay} />
              {review.playedOn && <span>Jogou em {formatDay(review.playedOn, { dateStyle: "long" })}</span>}
            </p>
            <div className="mt-5"><ReviewBody review={review} /></div>
            <div className="mt-6 flex items-center gap-4">
              <LikeButton target={{ logId: review.id }} likes={review.likes} liked={review.likedByMe} />
              <span className="ml-auto"><ReviewOptions review={review} /></span>
            </div>
            <Section title="Comentários">
              <div id="comentarios"><Comments target={{ logId: review.id }} comments={comments} /></div>
              {!viewer && <p className="text-[15px]"><Link href={`/entrar?voltar=/review/${review.id}`} className="link font-semibold">Entre</Link> para comentar.</p>}
            </Section>
          </div>
        </div>
      </div>
    </>
  );
}
