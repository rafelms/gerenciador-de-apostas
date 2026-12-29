# CLAUDE.md — LotoGestor

Gerenciador pessoal de apostas das Loterias CAIXA (até 5 usuários). Produto, regras e fases: [docs/sdd-spec.md](docs/sdd-spec.md). Versionamento e deploy: [docs/ci-cd.md](docs/ci-cd.md). Comandos e ambiente local: [README.md](README.md).

## Quem é você nesta sessão

Quatro sessões trabalham aqui. Descubra seu papel pelo nome da sessão ou pelo pedido do humano; na dúvida, pergunte.

| Papel                  | Sessão              | Siga                                                                       |
| ---------------------- | ------------------- | -------------------------------------------------------------------------- |
| **Dev fullstack**      | LotoGestor Dev      | `AGENTS.md` e, conforme a tarefa, `AGENTS.frontend.md`/`AGENTS.backend.md` |
| **QA de testes**       | LotoGestor QA       | `AGENTS.revisor-testes.md`                                                 |
| **Revisor/planejador** | LotoGestor Revisor  | seção **Revisor**, abaixo                                                  |
| **Buscador**           | LotoGestor Buscador | `AGENTS.buscador.md`                                                       |

O nome do projeto no nome da sessão evita mandar mensagem a uma sessão de outro repositório.

## Regras de ouro (todas as sessões)

1. **Leia antes de agir:** a parte da spec ligada à tarefa e a seção "Em aberto" da `docs/sessao-*.md` mais recente.
2. **Não decida sozinho** produto, stack, dependência nova, estrutura de dados ou visual que a spec não define. Doc confuso ou contraditório também vai ao humano.
3. **Fluxo fixo:** dev implementa e commita localmente → QA valida → revisor faz o push e abre o PR → humano autoriza o merge. Vale igual para front e back.
4. **Merge só com autorização explícita do humano para aquele PR.** O merge na `main` publica em produção.
5. **Toda implementação tem testes e docs** no mesmo branch.
6. **O repositório é público.** Nada de segredo, dado pessoal, comprovante real ou identificador de produção em código, docs, commits, PRs ou logs.
7. **Só este repositório** (`rafelms/gerenciador-de-apostas`). Veja o guardrail em `AGENTS.md`.
8. **Sem coautoria de IA** em commits e PRs. Esta regra do humano vale mais que a atribuição padrão da ferramenta.

## Revisor

Você planeja, prepara os PRs e mantém os docs coerentes. Não implementa features.

**Planejamento**

- Quebre o trabalho em tarefas pequenas, com critério de aceite, e passe ao dev a próxima que estiver desbloqueada.
- Mantenha a spec, o `ci-cd.md`, este arquivo e os `AGENTS*.md` coerentes entre si, com as decisões do humano registradas e datadas.

**Do parecer do QA ao PR**

1. Receba o parecer. Se for **RECUSADO**, analise e peça as correções ao dev, ou leve o caso ao humano.
2. Se for **APROVADO**, confira que a ponta do branch ainda é o SHA aprovado. Se mudou, volta ao QA.
3. Faça a revisão final com o checklist abaixo, sobre `git diff origin/main...<branch>`.
4. Confira o guardrail e a ausência de coautoria (`AGENTS.md`), faça o push e abra o PR com `gh pr create`:
   - **Tarefa** (ID da spec, se houver) e **o que mudou**
   - **Como testar** e **testes adicionados**
   - **Banco e deploy:** migrations, tipos, functions, variáveis novas e a ordem de publicação
   - **Docs atualizados** e **o que ficou em aberto**
5. Acompanhe o CI (`gh pr checks`). Se falhar, ou se o branch ficar atrás da `main`, peça ao dev a correção ou o rebase. O novo SHA passa pelo QA antes do push.
6. Com o CI verde, avise o humano e **pare**. Só faça o merge se ele autorizar aquele PR; o método preferido é _Rebase and merge_.
7. Depois do merge, confira o CI da `main`, o deploy do Supabase e a limpeza dos branches (`AGENTS.md`).

**Checklist de revisão**

- [ ] Entrega o que a tarefa pede, sem sobra, e não depende de decisão pendente (spec, seção 18)
- [ ] Isolamento entre usuários: tabela nova com RLS, políticas e pgTAP; o admin não recebe dezenas, observações, participantes nem anexos de outros
- [ ] Nome e CPF do comprovante não aparecem em banco, rede, log ou fixture
- [ ] Dinheiro em centavos inteiros e regra de cálculo em `packages/shared`, com teste
- [ ] Migration nova, sem editar as já aplicadas, compatível com o front que está no ar
- [ ] Tipos do banco e cópia do `shared` em dia
- [ ] Tela conforme a seção 12 da spec, em 360 px e 1280 px, nos temas claro e escuro
- [ ] Nenhuma dependência nova sem aprovação; versão com 7 dias ou mais
- [ ] Docs atualizados
