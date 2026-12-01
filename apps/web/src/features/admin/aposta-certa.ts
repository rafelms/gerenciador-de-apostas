import type { Faixa } from '@shared/regras/tipos.ts'

/** Uma aposta conferida contra os outros concursos (retorno de fn_admin_aposta_certa). */
export interface ResultadoApostaCerta {
  apostaId: string
  dataAposta: string
  tipo: 'simples' | 'bolao' | 'teimosinha'
  concursoInicial: number
  qtdConcursos: number
  qtdJogos: number
  /** Melhor acerto no(s) concurso(s) em que foi jogada; null se ainda não sorteado. */
  acertosProprio: number | null
  /** Melhor acerto em outro concurso; null se não há outro concurso guardado. */
  melhorAcertos: number | null
  qtdConcursosMelhor: number
  /** Até 10 concursos em que chegou ao melhor acerto, do mais recente ao mais antigo. */
  concursosMelhor: number[]
  /** Nº de acertos que dão prêmio → em quantos outros concursos aconteceu. */
  faixas: Record<number, number>
  concursosComparados: number
}

export const LIMITE_MIN = 20
export const LIMITE_MAX = 200
export const LIMITE_PADRAO = 50

/** Quantidade de apostas aceita pela função: 20 a 200 (fora disso, ajusta ao extremo). */
export function limiteValido(valor: unknown): number {
  const n = Math.round(Number(valor))
  if (!Number.isFinite(n)) return LIMITE_PADRAO
  return Math.min(LIMITE_MAX, Math.max(LIMITE_MIN, n))
}

/** A faixa de prêmio exata para `acertos` (ex.: Lotomania premia também 0 acertos). */
export function faixaDosAcertos(faixas: Faixa[], acertos: number | null): Faixa | null {
  if (acertos === null) return null
  return faixas.find((f) => f.acertos === acertos) ?? null
}

export type Nivel = 'maximo' | 'premio' | 'nada' | 'sem_dados'

export function acertosDoTopo(faixas: Faixa[]): number {
  return faixas.reduce((max, f) => Math.max(max, f.acertos), 0)
}

/** Como a aposta se sairia no melhor dos outros concursos. */
export function nivelDoMelhor(faixas: Faixa[], r: ResultadoApostaCerta): Nivel {
  if (r.melhorAcertos === null) return 'sem_dados'
  if (r.melhorAcertos >= acertosDoTopo(faixas)) return 'maximo'
  return Object.values(r.faixas).some((qtd) => qtd > 0) ? 'premio' : 'nada'
}

/** Faixas premiadas em outros concursos, da maior para a menor (zeros ficam de fora). */
export function faixasAlcancadas(
  faixas: Faixa[],
  r: ResultadoApostaCerta,
): { faixa: Faixa; concursos: number }[] {
  return faixas
    .map((faixa) => ({ faixa, concursos: r.faixas[faixa.acertos] ?? 0 }))
    .filter((x) => x.concursos > 0)
    .sort((a, b) => b.faixa.acertos - a.faixa.acertos)
}

export interface ResumoApostaCerta {
  analisadas: number
  /** Apostas que teriam levado o prêmio máximo em pelo menos um outro concurso. */
  comPremioMaximo: number
  /** Soma dos concursos em que alguma aposta teria levado o prêmio máximo. */
  concursosPremioMaximo: number
  /** Apostas que teriam ganhado alguma faixa (inclui as do prêmio máximo). */
  comPremio: number
  melhorAcerto: number | null
  /** Concursos guardados contra os quais cada aposta foi conferida (o maior). */
  concursosComparados: number
}

export function resumir(faixas: Faixa[], lista: ResultadoApostaCerta[]): ResumoApostaCerta {
  const topo = acertosDoTopo(faixas)
  let comPremioMaximo = 0
  let concursosPremioMaximo = 0
  let comPremio = 0
  let melhorAcerto: number | null = null
  let concursosComparados = 0
  for (const r of lista) {
    const nivel = nivelDoMelhor(faixas, r)
    if (nivel === 'maximo') {
      comPremioMaximo++
      concursosPremioMaximo += r.faixas[topo] ?? 0
    }
    if (nivel === 'maximo' || nivel === 'premio') comPremio++
    if (r.melhorAcertos !== null) melhorAcerto = Math.max(melhorAcerto ?? 0, r.melhorAcertos)
    concursosComparados = Math.max(concursosComparados, r.concursosComparados)
  }
  return {
    analisadas: lista.length,
    comPremioMaximo,
    concursosPremioMaximo,
    comPremio,
    melhorAcerto,
    concursosComparados,
  }
}

export type FiltroExibicao = 'todas' | 'premiadas' | 'maximo'

export function filtrar(
  faixas: Faixa[],
  lista: ResultadoApostaCerta[],
  filtro: FiltroExibicao,
): ResultadoApostaCerta[] {
  if (filtro === 'todas') return lista
  return lista.filter((r) => {
    const nivel = nivelDoMelhor(faixas, r)
    return filtro === 'maximo' ? nivel === 'maximo' : nivel === 'maximo' || nivel === 'premio'
  })
}

/** "concurso 3069" ou "concursos 3069 a 3072" (teimosinha). */
export function textoConcursos(inicial: number, qtd: number): string {
  return qtd > 1 ? `concursos ${inicial} a ${inicial + qtd - 1}` : `concurso ${inicial}`
}

export function plural(n: number, singular: string, pluralTexto: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? singular : pluralTexto}`
}
