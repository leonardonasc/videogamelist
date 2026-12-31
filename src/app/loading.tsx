export default function Loading() {
  return (
    <div role="status" aria-label="Carregando" className="wrap animate-pulse pt-10 motion-reduce:animate-none">
      <div className="h-8 w-64 rounded bg-raised" />
      <div className="poster-grid mt-8">
        {Array.from({ length: 14 }, (_, i) => <div key={i} className="aspect-2/3 rounded-[4px] bg-raised" />)}
      </div>
    </div>
  );
}
