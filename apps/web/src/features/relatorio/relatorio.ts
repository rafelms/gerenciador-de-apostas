import { formatarData } from '@/lib/formatadores'
import { textoDoLote, type ApostaParaCopiar } from '@/features/apostas/texto-copia'

// Regras puras do relatório de apostas (seção 11.16): agrupar por dia, filtrar a divisão,
// escolher o que vai e montar o texto. Nada aqui lê o banco nem a tela.

export interface ParticipanteRelatorio {
  nome: string
  ehUsuario: boolean
  /** null = ainda não pagou. */
  pagoEm: string | null
  /** Dia em que pagou; null = no dia da aposta. */
  dataPagamento: string | null
}

export interface ApostaRelatorio extends ApostaParaCopiar {
  id: string
  /** Dia da aposta (yyyy-mm-dd). */
  dia: string
  participantes: ParticipanteRelatorio[]
  /** Cotas do bolão (campos da aposta); null quando não foram informadas. */
  cotasUsuario: number | null
  totalCotas: number | null
  numeroCota: number | null
}

export interface DiaRelatorio {
  dia: string
  apostas: ApostaRelatorio[]
}

export interface OpcoesRelatorio {
  incluirNomes: boolean
  incluirPagamento: boolean
}

export const DIVISOES = ['todas', 'divididas', 'nao-divididas'] as const
export type FiltroDivisao = (typeof DIVISOES)[number]

/** "Dividida" é ter participantes; não tem relação com o tipo bolão da CAIXA. */
export const ehDividida = (a: ApostaRelatorio) => a.participantes.length > 0

export function filtrarDivisao(apostas: ApostaRelatorio[], filtro: FiltroDivisao) {
  if (filtro === 'todas') return apostas
  return apostas.filter((a) => ehDividida(a) === (filtro === 'divididas'))
}

/** Apostas agrupadas por dia, do mais antigo ao mais novo; a ordem dentro do dia se mantém. */
export function agruparPorDia(apostas: ApostaRelatorio[]): DiaRelatorio[] {
  const porDia = new Map<string, ApostaRelatorio[]>()
  for (const a of apostas) porDia.set(a.dia, [...(porDia.get(a.dia) ?? []), a])
  return [...porDia.entries()]
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([dia, lista]) => ({ dia, apostas: lista }))
}

/** Só as apostas que não foram desmarcadas; dia sem nenhuma marcada some. */
export function soMarcadas(dias: DiaRelatorio[], desmarcadas: ReadonlySet<string>): DiaRelatorio[] {
  return dias
    .map((d) => ({ dia: d.dia, apostas: d.apostas.filter((a) => !desmarcadas.has(a.id)) }))
    .filter((d) => d.apostas.length > 0)
}

/** Dia inteiro marcado, inteiro desmarcado ou misturado (caixa "indeterminada"). */
export function estadoDoDia(
  dia: DiaRelatorio,
  desmarcadas: ReadonlySet<string>,
): boolean | 'indeterminate' {
  const marcadas = dia.apostas.filter((a) => !desmarcadas.has(a.id)).length
  if (marcadas === 0) return false
  return marcadas === dia.apostas.length ? true : 'indeterminate'
}

/** Marca ou desmarca todas as apostas do dia. */
export function alternarDia(
  dia: DiaRelatorio,
  desmarcadas: ReadonlySet<string>,
  marcar: boolean,
): Set<string> {
  const novo = new Set(desmarcadas)
  for (const a of dia.apostas) {
    if (marcar) novo.delete(a.id)
    else novo.add(a.id)
  }
  return novo
}

/** Dia em que a pessoa pagou: o detalhado ou, sem ele, o dia da aposta. */
const diaDoPagamento = (p: ParticipanteRelatorio, diaAposta: string) => p.dataPagamento ?? diaAposta

/** "Eu" não tem situação de pagamento; o resto é "pagou em dd/mm/aaaa" ou "pendente". */
function situacao(p: ParticipanteRelatorio, a: ApostaRelatorio) {
  if (p.ehUsuario) return null
  return p.pagoEm ? `pagou em ${formatarData(diaDoPagamento(p, a.dia))}` : 'pendente'
}

/** A linha da divisão. Sem "Incluir nomes", só a quantidade: nenhum nome sai. */
export function linhaDaDivisao(a: ApostaRelatorio, opcoes: OpcoesRelatorio): string | null {
  if (!ehDividida(a)) return null
  if (!opcoes.incluirNomes) {
    return `Dividida entre ${a.participantes.length} ${a.participantes.length === 1 ? 'pessoa' : 'pessoas'}`
  }
  const pessoas = a.participantes.map((p) => {
    const s = opcoes.incluirPagamento ? situacao(p, a) : null
    return s ? `${p.nome} (${s})` : p.nome
  })
  return `Divisão: ${pessoas.join(', ')}`
}

/**
 * O tipo, sempre: "Aposta simples", "Teimosinha" (o intervalo de concursos já vai ao lado) ou
 * "Bolão · 1 cota de 38 (cota nº 35)". Dado de cota vazio não aparece. Valor da cota e tarifa
 * ficam de fora.
 */
export function rotuloDoTipo(a: ApostaRelatorio): string {
  if (a.tipo === 'simples') return 'Aposta simples'
  if (a.tipo === 'teimosinha') return 'Teimosinha'
  const cotas = a.cotasUsuario
    ? `${a.cotasUsuario} ${a.cotasUsuario === 1 ? 'cota' : 'cotas'}${a.totalCotas ? ` de ${a.totalCotas}` : ''}`
    : null
  const numero = a.numeroCota ? `cota nº ${a.numeroCota}` : null
  const detalhe = cotas ? (numero ? `${cotas} (${numero})` : cotas) : numero
  return detalhe ? `Bolão · ${detalhe}` : 'Bolão'
}

/** A aposta no formato de "Copiar", com a divisão no fim. Sem observação, valor nem local. */
export function paraCopiar(a: ApostaRelatorio, opcoes: OpcoesRelatorio): ApostaParaCopiar {
  const divisao = linhaDaDivisao(a, opcoes)
  return {
    modalidadeNome: a.modalidadeNome,
    tipo: a.tipo,
    concursoInicial: a.concursoInicial,
    qtdConcursos: a.qtdConcursos,
    jogos: a.jogos,
    tipoRotulo: rotuloDoTipo(a),
    ...(divisao ? { extras: [divisao] } : {}),
  }
}

/** Texto para colar no grupo: um bloco por dia, igual ao "Copiar o dia" da lista. */
export function textoDoRelatorio(dias: DiaRelatorio[], opcoes: OpcoesRelatorio): string {
  return dias
    .map((d) =>
      textoDoLote(
        d.dia,
        d.apostas.map((a) => paraCopiar(a, opcoes)),
      ),
    )
    .join('\n\n')
}

/** Últimos `n` dias a partir de `hoje` (yyyy-mm-dd), sem depender do fuso do aparelho. */
export function diasAtras(hoje: string, n: number): string {
  const d = new Date(`${hoje}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}
