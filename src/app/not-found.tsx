import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap pt-20 text-center">
      <h1 className="font-serif text-3xl font-bold text-ink">Página não encontrada</h1>
      <p className="mt-2">O endereço pode estar errado, ou o conteúdo foi apagado.</p>
      <Link href="/jogos" className="btn mt-6">Ver jogos</Link>
    </div>
  );
}
