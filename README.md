# videogamelist

Registro social de jogos: a coleção do AniList com a cara e o diário do Letterboxd.

## Rodar

Requer Node 20.9+ e PostgreSQL (local ou [Neon](https://neon.tech)).

```bash
npm install
cp .env.example .env   # se ainda não existir; preencha BETTER_AUTH_SECRET
npm run db:local       # sobe um Postgres só deste projeto em .local/pg, porta 5433
npm run db:migrate
npm run dev            # http://localhost:3000
```

### Usar o Neon

Troque `DATABASE_URL` no `.env` pela connection string **pooled** do painel e rode `npm run db:migrate`. Nada muda no código.

### Catálogo de jogos

| Fonte | Quando é usada | Cobertura |
| --- | --- | --- |
| IGDB | `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` preenchidos | Todas as plataformas |
| Steam | Sem as chaves | Só PC; usa endpoints públicos sem garantia de estabilidade |

As chaves do IGDB são grátis: crie um app em <https://dev.twitch.tv/console/apps>.
Escolha a fonte antes de ter dados reais: o mesmo jogo vindo da Steam e do IGDB vira dois registros.

## Comandos

| Comando | Função |
| --- | --- |
| `npm run db:local` / `db:stop` | Liga e desliga o Postgres local |
| `npm run db:generate` | Gera migration depois de mudar `src/db/schema.ts` |
| `npm run db:studio` | Abre o banco no navegador |
| `npm run typecheck` / `lint` / `build` | Verificações |
| `npm run test:e2e` | Percorre os fluxos num servidor no ar (`BASE_URL`). Cria contas: use um banco de teste. Antes, `npx playwright install chromium --only-shell` |

## Como está organizado

- `src/db`: schema e conexão (Drizzle)
- `src/server/providers.ts`: IGDB e Steam atrás da mesma interface
- `src/server/games.ts`: catálogo e cache
- `src/server/queries.ts`: leituras
- `src/server/actions.ts`: todas as escritas; cada uma exige login e valida a entrada
- `src/components/providers.tsx`: estado da conta no navegador, usado pelos menus de contexto

### Cache

1. **Banco**: todo jogo visto fica em `games` e só volta à API depois de 7 dias. Com a API fora, a cópia continua servindo.
2. **`use cache` do Next**: buscas e páginas do catálogo por horas; estatísticas e destaques por minutos, com invalidação por tag quando alguém altera algo.
3. **Navegador**: a coleção de quem está logado fica em memória, então os menus abrem sem esperar a rede.

O cache do Next fica na memória de cada instância. Em produção com várias instâncias, troque por `use cache: remote`.
