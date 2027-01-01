import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

/** Seção com o título fino e a linha embaixo, padrão da interface toda. */
export function Section({ title, href, more = "Ver mais", lead, children, className = "" }: {
  title: ReactNode;
  href?: string;
  more?: string;
  /** Controle antes do título. */
  lead?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mt-10 ${className}`}>
      <div className="mb-3 flex items-baseline justify-between gap-4 border-b border-line pb-1.5">
        <div className="flex min-w-0 items-baseline">
          {lead}
          <h2 className="text-[15px] font-semibold text-ink">{href ? <Link href={href} className="hover:text-blue">{title}</Link> : title}</h2>
        </div>
        {href && <Link href={href} className="text-sm whitespace-nowrap text-mute hover:text-blue">{more}</Link>}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-line px-4 py-10 text-center text-[15px] text-pretty">{children}</div>;
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-8">
      <h1 className="font-serif text-3xl font-bold text-balance text-ink">{children}</h1>
      {actions}
    </div>
  );
}

/** Imagem de fundo que se dissolve na cor da página. */
export function Backdrop({ url, dim }: { url: string | null; dim?: boolean }) {
  if (!url) return null;
  return (
    <div
      aria-hidden
      className={`absolute inset-x-0 top-0 mx-auto h-[300px] max-w-[1200px] sm:h-[430px] ${dim ? "opacity-25" : "opacity-80"}`}
      style={{
        maskImage:
          "linear-gradient(to bottom, #000 30%, transparent 94%), linear-gradient(to right, transparent, #000 14%, #000 86%, transparent)",
        maskComposite: "intersect",
      }}
    >
      <Image src={url} alt="" fill preload sizes="(max-width: 1200px) 100vw, 1200px" unoptimized={url.startsWith("https://upload.wikimedia.org/")} className="object-cover object-top" />
    </div>
  );
}

/** Banner escolhido pela pessoa, atrás do cabeçalho do perfil. */
export function ProfileBanner({ url, position }: { url: string; position: number }) {
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 top-0 mx-auto h-60 max-w-[1200px] sm:h-80"
      style={{
        maskImage:
          "linear-gradient(to bottom, #000 45%, transparent), linear-gradient(to right, transparent, #000 max(0px, (100% - 1100px) / 2 + 4%), #000 calc(100% - max(0px, (100% - 1100px) / 2 + 4%)), transparent)",
        maskComposite: "intersect",
      }}
    >
      <Image
        src={url}
        alt=""
        fill
        preload
        sizes="(max-width: 1200px) 100vw, 1200px"
        unoptimized={url.startsWith("https://upload.wikimedia.org/")}
        className="object-cover"
        style={{ objectPosition: `50% ${position}%` }}
      />
    </div>
  );
}

/** Filtros por link: funcionam sem JavaScript e ficam na URL. */
export function Pills({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={`rounded-[3px] px-2.5 py-1 text-sm ${item.active ? "bg-control text-control-ink" : "hover:bg-raised hover:text-ink"}`}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

const MAX_PAGE = 500;

export function Pager({ page, hasNext, href }: { page: number; hasNext: boolean; href: (page: number) => string }) {
  if (page === 1 && !hasNext) return null;
  return (
    <nav aria-label="Páginas" className="mt-8 flex justify-between">
      {page > 1 ? <Link href={href(page - 1)} className="btn">Anterior</Link> : <span />}
      {hasNext && page < MAX_PAGE && <Link href={href(page + 1)} className="btn">Próxima</Link>}
    </nav>
  );
}

export const toPage = (value: string | string[] | undefined) => Math.min(MAX_PAGE, Math.max(1, Math.trunc(Number(value)) || 1));
export const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
