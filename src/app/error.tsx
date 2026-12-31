"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="wrap pt-20 text-center">
      <h1 className="font-serif text-3xl font-bold text-ink">Algo deu errado</h1>
      <p className="mt-2">Não foi possível carregar esta página.</p>
      <button type="button" className="btn mt-6" onClick={reset}>Tentar de novo</button>
    </div>
  );
}
