import { notFound } from "next/navigation";
import { ReviewCard } from "@/components/review";
import { Empty, first, Pager, Pills, toPage } from "@/components/ui";
import { getViewer } from "@/server/auth";
import { getReviews, getUser } from "@/server/queries";

const SIZE = 15;

export default async function ReviewsPage({ params, searchParams }: PageProps<"/u/[username]/reviews">) {
  const [viewer, { username }, query] = await Promise.all([getViewer(), params, searchParams]);
  const user = await getUser(username);
  if (!user) notFound();
  const popular = first(query.ordem) === "populares";
  const page = toPage(query.pagina);
  const reviews = await getReviews({ userIds: [user.id], withBody: true, popular, viewerId: viewer?.id, limit: SIZE + 1, offset: (page - 1) * SIZE });
  const base = `/u/${user.username}/reviews`;
  return (
    <div className="mt-6">
      <Pills items={[{ href: base, label: "Recentes", active: !popular }, { href: `${base}?ordem=populares`, label: "Mais curtidas", active: popular }]} />
      <div className="mt-2">
        {reviews.length ? reviews.slice(0, SIZE).map((r) => <ReviewCard key={r.id} review={r} showUser={false} />) : <Empty>Nenhuma review ainda.</Empty>}
      </div>
      <Pager page={page} hasNext={reviews.length > SIZE} href={(p) => `${base}?${popular ? "ordem=populares&" : ""}pagina=${p}`} />
    </div>
  );
}
