import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Source_Serif_4 } from "next/font/google";
import { Suspense } from "react";
import { Header, HeaderSkeleton } from "@/components/header";
import { Providers } from "@/components/providers";
import { getViewer } from "@/server/auth";
import { provider } from "@/server/providers";
import "./globals.css";

const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });
const title = Source_Serif_4({ variable: "--font-title", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Video Game List", template: "%s · Video Game List" },
  description: "Registre os jogos que você jogou, escreva reviews, monte listas e veja o que seus amigos estão jogando.",
};
export const viewport: Viewport = { viewportFit: "cover" };

// Roda antes da primeira pintura para não piscar o tema errado.
const themeScript = `try{if(localStorage.theme==="light")document.documentElement.dataset.theme="light"}catch{}`;

async function App({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <Providers viewer={viewer}>
      <Header viewer={viewer} />
      <main id="conteudo" className="relative flex-1 pb-16">
        {children}
      </main>
      <footer className="border-t border-line bg-panel pt-6 pb-20 text-sm text-mute md:pb-6">
        <div className="wrap flex flex-wrap justify-between gap-2">
          <p>videogamelist</p>
          <p>Dados e imagens dos jogos: {provider.label}</p>
        </div>
      </footer>
    </Providers>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${body.variable} ${title.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#conteudo" className="btn sr-only z-50 focus:not-sr-only focus:absolute focus:top-3 focus:left-3">
          Ir para o conteúdo
        </a>
        <Suspense fallback={<HeaderSkeleton />}>
          <App>{children}</App>
        </Suspense>
      </body>
    </html>
  );
}
