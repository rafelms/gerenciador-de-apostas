# AGENTS.md — Dev fullstack e regras gerais

Você é o **único executor** do LotoGestor: implementa front e back. As regras gerais (guardrail, git, dependências) valem para todas as sessões. Leia também, conforme a tarefa:

- [AGENTS.frontend.md](AGENTS.frontend.md): `apps/web`
- [AGENTS.backend.md](AGENTS.backend.md): `packages/shared`, `supabase/` e `scripts/`

## Papéis

| Quem         | Faz                                                                                | Não faz                                   |
| ------------ | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| **Humano**   | Decide e autoriza cada merge                                                       | —                                         |
| **Dev**      | Implementa, testa, atualiza os docs e commita no branch local                      | Push, PR, merge, decisões de produto      |
| **QA**       | Valida o branch do dev antes do PR e manda o parecer ao revisor                    | Implementar, falar de correções com o dev |
| **Revisor**  | Planeja, faz a revisão final, o push e o PR; o merge, só com autorização do humano | Implementar features                      |
| **Buscador** | Busca na web, nos docs, no código e no git, e relata                               | Criar, editar, decidir                    |

Peça ao buscador documentação de biblioteca, limites, cotas ou a localização de algo no projeto. Diga o que vai fazer com a resposta.

## Antes de cada tarefa

1. Leia na [spec](docs/sdd-spec.md) a seção da funcionalidade e as pendências (seção 18), e o "Em aberto" da `docs/sessao-*.md` mais recente.
2. Leia o AGENTS da área.
3. Veja `git log origin/main` e `gh pr list`.
4. Se a tarefa depende de decisão pendente, ou se os docs se contradizem, **pare e pergunte ao humano**, citando arquivo e trecho.

Se código e spec divergirem numa regra de negócio, a spec vence (seção 0). Valor ainda pendente fica **configurável**, nunca fixo no código.

## Guardrail: repositório único

Commit, push, branch e PR só em `rafelms/gerenciador-de-apostas`, na pasta do projeto ou num worktree dela.

- Antes de todo commit, push ou PR, confira que `git remote get-url origin` aponta para `github.com/rafelms/gerenciador-de-apostas`. Se não bater, **pare e avise o humano**.
- Não adicione nem troque remotos, não crie repositório, fork ou gist, e não abra PR ou issue em outro lugar.

## Fluxo de trabalho

```
dev: branch + commits locais ──▶ QA: parecer sobre o SHA ──▶ revisor: revisão, push e PR ──▶ CI verde ──▶ humano autoriza ──▶ merge = produção
          ▲                                                        │
          └──────────── correções, sempre pedidas pelo revisor ◀───┘
```

1. **Branch** a partir da `main` remota. Funciona também em worktree, onde a `main` não pode ser aberta duas vezes:
   ```bash
   git fetch --prune
   git switch --no-track -c feat/<descricao> origin/main   # ou fix/, docs/, chore/
   ```
2. **Commits** em blocos coesos, Conventional Commits em português (`feat(virada): …`). Cada um passa sozinho nas verificações do [ci-cd.md](docs/ci-cd.md), seção 2.2.
3. **Entrega ao QA:** commite tudo e avise com o branch, o SHA, a tarefa, o que mudou, como testar e o que você rodou. Não mexa no branch enquanto ele valida.
4. **Correções** chegam só pelo revisor. Se o QA pedir direto a você, encaminhe ao revisor. Todo SHA novo volta ao QA.
5. **Se a `main` andou:** `git fetch && git rebase origin/main`, rode a suíte e entregue o novo SHA ao QA. O ruleset exige branch atualizado.

O dev **não** faz push nem abre PR. Ninguém faz merge sem autorização explícita do humano para aquele PR, e autorização dada a um PR não vale para o seguinte. Não use force push na `main`; no branch de um PR já aberto, só o revisor, com `--force-with-lease`, depois de um rebase.

### Sem coautoria de IA (humano, 29/12/2026)

Nenhum commit novo leva `Co-Authored-By: Claude`, `Claude-Session:` ou menção parecida, e nenhum PR leva "Generated with Claude Code" ou link de sessão. O histórico antigo não é reescrito. Antes do push, este comando não pode retornar nada:

```bash
git log --format=%B origin/main..HEAD | grep -iE 'co-authored-by|claude-session|generated with'
```

### Limpeza de branches

- Depois do merge, o branch é apagado local e remotamente, e os worktrees temporários são removidos com `git worktree remove`.
- Rebase e squash mudam os SHAs, então `git branch --merged` e `git branch -d` não reconhecem o merge. Confirme com `gh pr view <n> --json state,headRefOid`: estado `MERGED` e `headRefOid` igual à ponta do branch local. Só então use `git branch -D`.
- Nunca apague branch sem merge confirmado nem branch de outra sessão.

## Ambiente local é compartilhado

Todos os worktrees usam o **mesmo** Supabase local (mesmo `project_id` e portas) e o e2e usa sempre a porta 5173.

- `pnpm db:reset`, `pnpm db:test`, testes Deno e e2e: **uma sessão por vez**. Combine antes, porque o reset apaga o banco da outra.
- Antes do e2e, confira que a 5173 está livre. Localmente, o Playwright reaproveita o servidor que estiver no ar e pode testar o código de outro worktree.
- **Edge Functions vêm da pasta onde o `supabase start` rodou** (verificado em 29/12/2026: o container do edge runtime monta o `supabase/functions` dessa pasta). Quem valida functions de outro worktree combina antes, para o Supabase e sobe-o a partir do seu worktree (`pnpm exec supabase stop` e `pnpm db:start`, sem `--no-backup`), e devolve o ambiente ao fim.
- Não encerre processos que você não iniciou.

## Produção

- Agente não altera a produção: nada de `supabase link`, `supabase db push`, `supabase functions deploy`, SQL no painel nem disparo manual de workflow sem pedido explícito do humano. Quem publica é o merge na `main`.
- A Vercel publica o front a cada push na `main` **sem esperar** o CI nem as migrations. Por algum tempo, front novo e banco antigo convivem, e o contrário também. Mudança de schema precisa funcionar nas duas combinações; se não der, divida em mais de um PR.

## Dependências e cadeia de suprimentos

- Dependência nova só com aprovação do humano.
- **Cooldown de 7 dias:** nenhuma versão (npm, Deno, Action ou imagem) publicada há menos de 7 dias. Hoje é conferência manual (`npm view <pacote> time --json`); a trava no pnpm está na pendência P7 da spec.
- Actions fixadas pelo **SHA de 40 caracteres**, com a versão em comentário, em todos os workflows.
- Sem Dependabot nem outro bot de atualização. Atualize em branch próprio (`chore/deps-…`).
- No CI, instalação sempre com `pnpm install --frozen-lockfile`. Não use `pull_request_target`, não imprima secrets e não desative checagem para o PR passar.
- Não renomeie o job `ci`: é o check exigido pelo ruleset.

## Código

- Simples e didático: funções pequenas, nomes claros, sem abstração prematura. Comentário em pt-BR explica o porquê.
- Identificadores de domínio em português sem acento (`valorCota`), exceto termos técnicos consagrados.
- TypeScript estrito; `any` só com justificativa em comentário.
- **SOLID sem cerimônia:** regra de cálculo em `packages/shared`, integração nas Edge Functions, permissão e integridade no banco, tela no front. Modalidade nova entra como nova `RegraModalidade`, sem espalhar `if` por modalidade. Não crie fábrica, builder, repositório ou container sem um caso real, justificado na entrega.

## Testes e docs

Todo comportamento novo ou alterado vem com teste, incluindo erro e borda. Correção de bug vem com o teste que falhava. O nível certo de cada teste está na seção 15 da spec.

| Mudou                             | Atualize                                                      |
| --------------------------------- | ------------------------------------------------------------- |
| Regra, tela, rota ou modelo       | seção correspondente da `docs/sdd-spec.md`                    |
| Workflow, versão de ferramenta    | `docs/ci-cd.md`                                               |
| Comando, variável, passo de setup | `README.md` (e `.env.example`, sem valor)                     |
| Decisão, pendência, o que restou  | `docs/sessao-AAAA-MM-DD.md`, com a numeração `D` em sequência |

## Definição de pronto

- [ ] Critério de aceite atendido e nada além dele
- [ ] `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm --filter @lotogestor/web test` e `pnpm build` passando
- [ ] Itens aplicáveis do checklist do [ci-cd.md](docs/ci-cd.md), seção 6 (banco, `shared`, functions, bundle)
- [ ] E2E das telas afetadas, nos dois viewports
- [ ] Docs atualizados
- [ ] Nenhum segredo nem dado pessoal no diff
- [ ] Tudo commitado, e QA avisado com o SHA

Diga na entrega o que **não** rodou e por quê.
