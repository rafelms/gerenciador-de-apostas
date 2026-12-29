# AGENTS.backend.md — Regras, banco e Edge Functions

Escopo: `packages/shared`, `supabase/` e `scripts/`. Leia antes o [AGENTS.md](AGENTS.md). Detalhes na [spec](docs/sdd-spec.md): modelo de dados (7), segurança (8), cálculo (9) e functions (10).

## Onde cada coisa mora

```
packages/shared/src          regras puras: dinheiro, combinatória, conferência, prêmio, parsers, schemas Zod
      │ pnpm sync:shared     (cópia gerada; nunca edite o destino)
supabase/functions/_shared/domain
      │
supabase/functions           integração: autentica, valida, chama o domínio, grava
      │
supabase/migrations          tabelas, RLS, triggers, views e RPCs — a última barreira
```

- **`packages/shared`** só importa `zod` e arquivos locais, com extensão `.ts`: roda no Vite, no Node e no Deno. Sem I/O.
- **Não há servidor próprio.** O front fala direto com o Postgres via `supabase-js`, então quem protege os dados é a RLS, não a tela.
- Regra que existe no TS e no SQL (gasto do usuário, validação de dezenas) muda **nos dois lados no mesmo branch**, com teste em ambos.

## Regras inegociáveis

**Isolamento entre usuários (spec 2.2 e 8.2)**

- Membro só lê e escreve o que é dele (`user_id = auth.uid()`), e só se estiver ativo.
- Admin vê dos outros **apenas agregados**, por função `security definer`, nunca por política de RLS mais aberta. A única exceção é `fn_admin_aposta_certa` (8.3), que ainda assim não devolve dezenas, observações, participantes nem anexos. Exceção nova é decisão do humano.
- Ação de admin exige papel `admin` **e** sessão `aal2` (MFA), conferidos no banco ou na function.

**Dados do comprovante (spec 8.5)**

- Nome e CPF são descartados no parser: não vão para banco, rede, log nem mensagem de erro.
- Do código do recibo, só o SHA-256, usado para achar duplicata.
- O PDF importado não é armazenado. Fixture é sempre fictícia.

**Dinheiro e prêmio (spec 9)**

- Centavos inteiros: `bigint` com sufixo `_centavos` no banco, `number` inteiro no TS. Nunca float.
- Rateio pelo **maior resto**: a soma das partes é sempre igual ao total. Não arredonde a parte de alguém por fora desse cálculo.
- IR, isenção, base do IR, prazo e preços vêm da configuração ou da tabela com vigência, nunca de constante. O prêmio guarda o snapshot em `regra_ir`, e mudar a configuração não altera prêmio antigo.

**Resultados (spec 10)**

- Só a CAIXA é oficial. Resultado `api_alternativa`, `manual` ou `usuario` é provisório, é buscado de novo e nunca sobrescreve um `api_caixa` completo.
- `sync-resultados` e `conferir-apostas` são **idempotentes**: rodar duas vezes não duplica prêmio, divisão nem notificação (`chave_dedup`).
- Falha de fonte externa vira registro em `sync_logs`, não derruba o job.

## Banco

- Todo SQL entra por **migration nova** (`supabase/migrations/AAAAMMDDNNNNNN_descricao.sql`). Nunca edite uma já aplicada nem mexa pelo painel. Mudança de estrutura precisa de aprovação do humano.
- **Tabela nova em `public`:** RLS habilitada, políticas para `authenticated`, nada para `anon`, e pgTAP provando que o usuário A não lê nem altera o que é de B. Tabela filha confere também o dono do pai.
- **Função nova:** `set search_path = ''`, nomes qualificados, `revoke all … from public, anon` e `grant` só a quem usa. Prefira `security invoker`; `security definer` só com checagem de permissão dentro dela.
- Helpers de permissão ficam no schema `privado`: `privado.eh_ativo()`, `privado.eh_admin()` e `privado.aal2()`. Os exemplos da spec com `public.` são antigos.
- Escrita em várias tabelas vai numa RPC transacional: tudo ou nada.
- Editar uma aposta preserva o `id` e o pagamento de quem continua na divisão.
- Depois de mudar o schema: `pnpm db:reset`, `pnpm db:test`, `pnpm db:lint`, `pnpm gen:types` e commit dos tipos.

## Edge Functions (Deno)

- Fluxo: CORS → autenticação → validação com Zod → domínio → resposta por `json()` ou `erro()`.
- Use os helpers de `supabase/functions/_shared/`: `obterChamador`, `ehAdminComMfa`, `segredoConfere` (tempo constante), `json` e `erro`.
- O cliente admin **ignora a RLS**: confira a permissão antes de qualquer leitura ou escrita, e filtre pelo usuário na consulta.
- `verify_jwt = true` por padrão. `sync-resultados` é a exceção: aceita o segredo do cron ou um JWT, conferidos no código.
- Erro ao cliente é genérico. Log sem dado de usuário, token nem conteúdo de arquivo.
- Chamada externa com timeout, tentativas limitadas e resposta validada antes de gravar.
- Segredos só no Supabase ou no environment `producao` do GitHub.

## Testes

| O quê             | Como                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `packages/shared` | Vitest, com 90% de linhas no mínimo (`pnpm test:coverage`); casos de tabela e propriedade |
| Banco             | pgTAP em `supabase/tests/` (`pnpm db:test`): RLS, constraints, triggers, RPCs             |
| Functions         | `deno check` e `deno test` (README), com a API da CAIXA simulada                          |

- Regra de cálculo tem teste **antes** de ser usada na tela, incluindo limites: isenção de IR exata e 1 centavo acima, sobra do rateio, 0 acertos na Lotomania.
- Permissão se testa pelos dois lados: quem pode consegue, quem não pode é recusado (outro usuário, `anon`, admin sem `aal2`, usuário inativo).
- Nenhum teste chama a API real da CAIXA nem a produção.
