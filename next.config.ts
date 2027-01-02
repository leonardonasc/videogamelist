import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // O cadastro com senha não existe mais: links antigos vão para a entrada pelo Google.
  redirects: async () => [
    { source: "/cadastro", destination: "/entrar", permanent: true },
    // O diário saiu do perfil; o que tem texto está nas reviews.
    { source: "/u/:username/diario", destination: "/u/:username/reviews", permanent: true },
  ],
  images: {
    // As capas têm 600x900 e aparecem com ~125 px: servidas no tamanho certo, em WebP, pesam ~20x menos.
    remotePatterns: [
      // Sem "search": as imagens da Steam levam ?t= com a versão.
      { protocol: "https", hostname: "shared.akamai.steamstatic.com", pathname: "/store_item_assets/**" },
      { protocol: "https", hostname: "images.igdb.com", pathname: "/igdb/image/upload/**" },
    ],
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  outputFileTracingRoot: import.meta.dirname,
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
