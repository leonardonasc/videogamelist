export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="animate-pulse space-y-4 motion-reduce:animate-none">
      <div className="h-16 w-72 max-w-full rounded bg-raised" />
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-14 rounded bg-raised" />)}
    </div>
  );
}
