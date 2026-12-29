# AGENTS.frontend.md — Interface

Escopo: `apps/web` (SPA em React + Vite, Tailwind v4, shadcn/ui, TanStack Query). Leia antes o [AGENTS.md](AGENTS.md). Fonte da verdade: [spec](docs/sdd-spec.md), seções 11 (funcionalidades) e 12 (design system).

## Antes de mexer em tela

Carregue a skill **`/ui-ux-pro-max`** a cada tarefa de front, mesmo que já a tenha usado na sessão (spec, seção 0). Ela decide o que a spec não define; em conflito, **a spec vence**, e a divergência vira pendência na seção 18. Se a skill não estiver disponível, avise e siga a seção 12.

Redesenho, tela nova sem especificação ou mudança de paleta e fonte: pergunte ao humano antes.

## Organização

```
src/app/              providers, rotas, layout, tema, cache offline
src/features/<nome>/  páginas, componentes e lógica da funcionalidade; dados em api.ts
src/components/       componentes do app (BolaDezena, MoneyText, EmptyState, ConfirmDialog…)
src/components/ui/    shadcn/ui
src/lib/              cliente Supabase, chaves de query, formatadores, estilos
src/styles/           tokens.css (primitivas) e index.css (papéis)
src/types/database.ts gerado por `pnpm gen:types`; não edite
```

- **Dados separados do visual:** consulta e mutação novas ficam no `api.ts` da feature, com TanStack Query. Componente de apresentação recebe props.
- **Chaves de query** só em `src/lib/query-keys.ts`. O que depende das apostas fica sob `'apostas'`, para a invalidação alcançar.
- **Lógica testável em função pura** (`filtros.ts`, `resumo.ts`, `periodo.ts`), fora do componente. Conta de dinheiro, conferência e rateio vêm de `@lotogestor/shared`; não refaça na tela.
- Formulários com React Hook Form e Zod, quando o caso pedir, reusando os schemas do `shared`.
- Antes de criar componente, procure em `src/components/`. Opção escolhida usa `classeOpcao`.

## Regras de interface

- **Mobile-first:** funciona em 360 px e em 1280 px, sem rolagem horizontal. Toque de 44 px ou mais.
- Toda tela tem os estados **carregando, vazio e erro** (com "tentar de novo").
- **Um fato, um lugar:** não repita informação. Listas em linhas, sem cartão dentro de cartão.
- Use os papéis de cor de `index.css`, não hex solto. Menta nunca é texto sobre fundo claro; **ouro é só para prêmio**; cor de modalidade só em detalhe.
- Confira os temas claro e escuro. O escuro já escondeu bordas e botões que pareciam certos no claro.
- Dinheiro com `MoneyText`, `tabular-nums` e `R$ 1.234,56`. Datas em `dd/mm/aaaa`, fuso `America/Sao_Paulo`.
- Textos em pt-BR, diretos, em tom neutro de jogo responsável: nada que prometa ganho ou aumento de chance.
- Acessibilidade: HTML semântico, label e erro associados, foco visível, `aria-label` em ícone, contraste AA e `prefers-reduced-motion`.

## Segurança e privacidade na tela

- Esconder um botão não é permissão: a regra tem que existir no banco ou na function.
- No front, só a URL e a chave **pública** do Supabase. Variável `VITE_*` vai para o bundle, então nunca guarda segredo.
- `dangerouslySetInnerHTML` é proibido. Texto vindo de arquivo é texto puro.
- PDF e planilha são lidos **no navegador**. Nome e CPF não entram em estado persistido, requisição nem log.
- Recurso externo novo (script, fonte, imagem, API) esbarra na CSP do `vercel.json`. Mudar a CSP é decisão do humano.

## Cache, offline e versão nova

- O cache do TanStack Query é salvo no `localStorage` em JSON: guarde só valores serializáveis. `Map`, `Set` e funções entram no `select`.
- Se o formato de um dado em cache mudar, mude a chave, porque a cópia antiga pode estar no aparelho.
- Token e URL assinada não vão para esse cache. Ele sai no logout e na troca de usuário.
- Offline é **somente leitura**.
- Formulário novo com dados não salvos deve impedir a recarga automática (`src/lib/atualizacao.ts`).

## Desempenho

Bundle inicial abaixo de **250 KB gzip**, conferido no CI. Biblioteca pesada (pdf.js, SheetJS, Recharts) entra por `import()` sob demanda.

## Testes

- **Vitest e Testing Library**, ao lado do arquivo (`*.test.ts(x)`): lógica, formulários, validação, estados vazio e de erro. Busque por papel e rótulo, não por classe CSS.
- **Playwright** (`apps/web/e2e`), nos projetos `mobile` e `desktop`, contra o Supabase local. Fluxo novo ou alterado tem e2e.
- **axe:** tela nova entra em `f5-acessibilidade.spec.ts`, nos dois temas.
- Para repetir o CI: `pnpm build` e, em `apps/web`, `E2E_PREVIEW=1 pnpm test:e2e`. O service worker fica bloqueado nos e2e; mudança no PWA precisa de conferência no build.
- Confira a tela de verdade antes de entregar, nos dois tamanhos e temas. Teste verde não prova que ficou bom.
