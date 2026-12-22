// O zod testa `new Function` ao criar o primeiro esquema. A CSP bloqueia (sem prejuízo: ele
// segue sem compilar), mas o navegador registra a violação. Com `jitless` ele nem tenta.
// É o mesmo objeto de `z.config()`; assim o zod não precisa entrar no pacote inicial.
// Tem de ser o primeiro import do main.tsx, antes de qualquer esquema.
const global = globalThis as { __zod_globalConfig?: { jitless?: boolean } }
global.__zod_globalConfig = { ...global.__zod_globalConfig, jitless: true }

export {}
