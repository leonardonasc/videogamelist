# videogamelist

Registro social de jogos: a coleção do AniList com a cara do Letterboxd.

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
| IGDB | `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` preenchidos | Todas as plataformas, com artes, imagens e notas |
| Steam + Wikidata + Wikipédia | Sem as chaves | PC pela Steam; consoles e arcade pelo Wikidata, com capa e resumo da Wikipédia |

Sem as chaves, jogos de console não têm arte de fundo (a página usa a capa desfocada) nem nota externa, e só podem ser ordenados por popularidade.
A Wikipédia aceita ~10 chamadas por minuto de quem não se identifica; preencha `CATALOG_CONTACT` com um site ou e-mail seu para um limite maior.

As chaves do IGDB são grátis: crie um app em <https://dev.twitch.tv/console/apps>.
Escolha a fonte antes de ter dados reais: o mesmo jogo vindo do IGDB e do catálogo sem chave vira dois registros.

### Steam

A entrada no site é só pelo Google. Preencha `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` com um ID do cliente OAuth criado em <https://console.cloud.google.com/apis/credentials>. O URI de redirecionamento é `BETTER_AUTH_URL` seguido de `/api/auth/callback/google`. Sem as chaves, ninguém consegue entrar.

As páginas dos jogos mostram as conquistas da Steam sem configurar nada. Para cada pessoa poder ligar a própria conta em Configurações, preencha `STEAM_API_KEY` com a chave grátis de <https://steamcommunity.com/dev/apikey>. Em produção, `BETTER_AUTH_URL` precisa ser o endereço público, porque é para lá que a Steam devolve o login.

- Entram os jogos com tempo de jogo, com as horas e as conquistas. O perfil da Steam precisa ter “Detalhes dos jogos” público.
- A plataforma entra sozinha (Windows, macOS ou Linux) quando está vazia e as horas são as da Steam.
- A Steam só conhece PC: os consoles de cada jogo vêm do Wikidata, e só dá para escolher plataformas em que o jogo saiu.
- Horas digitadas à mão não são trocadas, e um jogo tirado da conta não volta (dá para trazer de volta em Gerenciar jogos).
- Jogos privados na Steam: a API não diz quais são. O site esconde os que ela deixa de listar e os que negam as conquistas quando o resto do perfil é público. O que escapar pode ser removido à mão. A biblioteca de quem criou a chave aparentemente vem inteira, mesmo com o perfil privado.
- A leitura se repete sozinha depois de 6 horas, enquanto a pessoa usa o site, e só confere as conquistas do que foi jogado desde a última vez.

### Perfil

- **Ordem dos favoritos**: no próprio perfil, a pessoa arrasta a capa (no toque, a alça no canto dela) ou usa as setas do teclado na alça.
- **Ordem das seções**: a pessoa arrasta pela alça ao lado do título (ou usa as setas do teclado). Seções novas entram em `PROFILE_SECTIONS`, em `src/lib/shared.ts`.
- **Cor**: são gravados o tom e a intensidade; a claridade é fixa, para o texto continuar legível nos dois temas. As contas ficam em `src/lib/color.ts`.
- **Nível e missões**: o XP é calculado na hora a partir de notas, reviews, curtidas, jogos finalizados, platinas, listas e amigos. Nada fica gravado, então desfazer uma ação tira o XP dela. Valores, etapas e símbolos ficam em `src/lib/progress.ts`.
- **Plataformas**: um símbolo por família. Contam a plataforma escolhida em cada jogo já jogado; sem escolha, só entra se o jogo saiu em uma única.
- **Calendário**: soma conquistas desbloqueadas, reviews e trocas de status de cada dia.

O banner do perfil guarda só qual imagem de qual jogo usar; nenhum arquivo vai para o banco.

## Comandos

| Comando | Função |
| --- | --- |
| `npm run db:local` / `db:stop` | Liga e desliga o Postgres local |
| `npm run db:generate` | Gera migration depois de mudar `src/db/schema.ts` |
| `npm run db:studio` | Abre o banco no navegador |
| `npm run typecheck` / `lint` / `build` | Verificações |
| `npm run test:e2e` | Percorre os fluxos num servidor no ar (`BASE_URL`). Cria contas direto no banco: passe `DATABASE_URL` e `BETTER_AUTH_SECRET` do servidor testado, e use um banco de teste. Antes, `npx playwright install chromium --only-shell` |

## Como está organizado

- `src/db`: schema e conexão (Drizzle)
- `src/server/providers.ts`: IGDB e o catálogo sem chave atrás da mesma interface; `wikidata.ts` faz a parte dos consoles
- `src/server/steam.ts`: login, conquistas e sincronização com a Steam; `achievements.ts` faz as leituras
- `src/server/theme.ts`: cor da página de cada jogo, tirada da arte
- `src/server/games.ts`: catálogo e cache
- `src/server/queries.ts`: leituras
- `src/server/actions.ts`: todas as escritas; cada uma exige login e valida a entrada
- `src/components/providers.tsx`: estado da conta no navegador, usado pelos menus de contexto

### Cache

1. **Banco**: todo jogo visto fica em `games` e só volta à API depois de 7 dias. Com a API fora, a cópia continua servindo.
2. **`use cache` do Next**: buscas e páginas do catálogo por horas; estatísticas e destaques por minutos, com invalidação por tag quando alguém altera algo.
3. **Sessão**: conferida no banco no máximo uma vez por minuto; sair invalida na hora.
4. **Imagens**: o Next redimensiona e guarda por 31 dias.
5. **Navegador**: a coleção de quem está logado fica em memória, então os menus abrem sem esperar a rede.

O cache do Next fica na memória de cada instância. Em produção com várias instâncias, troque por `use cache: remote`.
