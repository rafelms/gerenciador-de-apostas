import { formatarData } from '@/lib/formatadores'

/** O mínimo de uma aposta para virar texto copiável. */
export interface ApostaParaCopiar {
  modalidadeNome: string
  tipo: 'simples' | 'bolao' | 'teimosinha'
  concursoInicial: number
  qtdConcursos: number
  /** Dezenas de cada jogo, na ordem dos jogos. */
  jogos: number[][]
  /** Linhas depois dos jogos (ex.: a divisão, no relatório). Sem elas, a saída não muda. */
  extras?: string[]
  /** Substitui o "bolão" do cabeçalho (o relatório sempre diz o tipo). Sem ele, a saída não muda. */
  tipoRotulo?: string
}

const dezena = (d: number) => d.toString().padStart(2, '0')

/** "concurso 3070" ou, na teimosinha, "concursos 3070 a 3073". */
export const rotuloConcursos = (a: Pick<ApostaParaCopiar, 'concursoInicial' | 'qtdConcursos'>) =>
  a.qtdConcursos > 1
    ? `concursos ${a.concursoInicial} a ${a.concursoInicial + a.qtdConcursos - 1}`
    : `concurso ${a.concursoInicial}`

/**
 * "Mega-Sena · concurso 3070" seguido de uma linha por jogo, pronto para colar no
 * WhatsApp ou refazer o jogo no app da CAIXA.
 */
export function textoDaAposta(a: ApostaParaCopiar): string {
  const concursos = rotuloConcursos(a)
  const cabecalho = [
    a.modalidadeNome,
    concursos,
    a.tipoRotulo ?? (a.tipo === 'bolao' ? 'bolão' : null),
  ]
    .filter(Boolean)
    .join(' · ')
  const jogos = a.jogos.map((j, i) => `Jogo ${i + 1}: ${j.map(dezena).join(' ')}`)
  return [cabecalho, ...jogos, ...(a.extras ?? [])].join('\n')
}

/** Todas as apostas de um dia, com o dia no topo e uma linha em branco entre as apostas. */
export function textoDoLote(dia: string, apostas: ApostaParaCopiar[]): string {
  return [`Apostas de ${formatarData(dia)}`, ...apostas.map(textoDaAposta)].join('\n\n')
}
