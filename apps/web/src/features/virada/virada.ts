import { combinacao } from '@shared/combinatoria.ts'
import { conferirJogo } from '@shared/conferencia.ts'
import { partesDaDivisao } from '@shared/dinheiro.ts'
import { megasena } from '@shared/regras/megasena.ts'

// A aba "Mega da Virada" vale para um concurso só. Quando o prêmio sair, este arquivo
// (e a rota /virada) deixa de ser necessário: a aba some do menu uma semana depois.
export const VIRADA = {
  modalidadeSlug: 'megasena',
  concurso: 3100,
  /** Data do sorteio (yyyy-mm-dd). */
  data: '2026-12-31',
  /** Prêmio estimado divulgado pela CAIXA. Por extenso, cabe no card sem quebrar o número. */
  premio: 'R$ 1 bilhão',
  /** Dias depois do sorteio em que a aba ainda aparece no menu. */
  diasNoMenuAposSorteio: 7,
} as const

const DIA_MS = 86_400_000

function utc(dia: string): number {
  const [a, m, d] = dia.split('-').map(Number)
  return Date.UTC(a!, m! - 1, d!)
}

/** Dias de `hoje` até `dia` (negativo se já passou). Ambos "yyyy-mm-dd". */
export function diasAte(hoje: string, dia: string): number {
  return Math.round((utc(dia) - utc(hoje)) / DIA_MS)
}

export function viradaNoMenu(hoje: string): boolean {
  return diasAte(hoje, VIRADA.data) >= -VIRADA.diasNoMenuAposSorteio
}

export function textoContagem(hoje: string): string {
  const dias = diasAte(hoje, VIRADA.data)
  if (dias > 1) return `Faltam ${dias} dias`
  if (dias === 1) return 'Falta 1 dia'
  if (dias === 0) return 'O sorteio é hoje'
  return 'Sorteio realizado'
}

/** Combinações de 6 dezenas na Mega-Sena (chance de sena com um jogo de 6). */
export const COMBINACOES_MEGA = combinacao(60, 6)

/** Cada grupo de 6 dezenas do jogo, como um número só (base 61). */
function* gruposDeSeis(dezenas: number[], inicio = 0, tamanho = 0, codigo = 0): Generator<number> {
  if (tamanho === 6) {
    yield codigo
    return
  }
  for (let i = inicio; i <= dezenas.length - (6 - tamanho); i++)
    yield* gruposDeSeis(dezenas, i + 1, tamanho + 1, codigo * 61 + dezenas[i]!)
}

/**
 * Chance de sena com os jogos registrados: combinações de 6 dezenas DIFERENTES que eles cobrem,
 * sobre as 50.063.860 possíveis. Um jogo de n dezenas cobre C(n,6). Jogos repetidos, ou com 6 ou
 * mais dezenas em comum, cobrem combinações iguais, que contam uma vez só.
 * `umEm` é arredondado; null quando não há jogo com 6 dezenas ou mais.
 */
export function chanceDeSena(jogos: number[][]): { combinacoes: number; umEm: number | null } {
  const validos = jogos
    .map((j) => [...new Set(j)].sort((a, b) => a - b))
    .filter((j) => j.length >= 6)
  const conjuntos = validos.map((j) => new Set(j))
  const repetidas = new Set<number>()
  let combinacoes = 0
  validos.forEach((jogo, i) => {
    const sobrepoe = conjuntos.some((c, k) => k !== i && jogo.filter((d) => c.has(d)).length >= 6)
    // Só vale listar as combinações de quem pode repetir alguma.
    if (sobrepoe) for (const g of gruposDeSeis(jogo)) repetidas.add(g)
    else combinacoes += combinacao(jogo.length, 6)
  })
  combinacoes += repetidas.size
  return { combinacoes, umEm: combinacoes > 0 ? Math.round(COMBINACOES_MEGA / combinacoes) : null }
}

export interface JogoVirada {
  apostaId: string
  /** Número do jogo dentro da aposta (1, 2, …). */
  ordem: number
  dezenas: number[]
}

/** Quantas das 60 dezenas aparecem em pelo menos um jogo. */
export function dezenasCobertas(jogos: JogoVirada[]): number {
  return new Set(jogos.flatMap((j) => j.dezenas)).size
}

export interface JogoConferido extends JogoVirada {
  acertos: number
  /** "Sena", "Quina" ou "Quadra"; null fora das faixas premiadas. */
  faixa: string | null
}

/** Jogos com pelo menos um acerto, do melhor para o pior (empate: a ordem recebida). */
export function conferirNaHora(jogos: JogoVirada[], sorteadas: number[]): JogoConferido[] {
  return jogos
    .map((j) => {
      const { acertos } = conferirJogo(megasena, j.dezenas, sorteadas)
      return {
        ...j,
        acertos,
        faixa: megasena.faixas.find((f) => f.acertos === acertos)?.nome ?? null,
      }
    })
    .filter((j) => j.acertos > 0)
    .sort((a, b) => b.acertos - a.acertos)
}

export interface ParticipanteVirada {
  apostaId: string
  nome: string
  peso: number
  ehUsuario: boolean
  contribuicaoCentavos: number | null
  pagoEm: string | null
}

export interface Devedor {
  nome: string
  totalCentavos: number
  apostas: { id: string; valorCentavos: number }[]
}

const SEM_NOME = 'Pessoas sem nome'

/**
 * Quem ainda não pagou a parte, somando as apostas; quem deve mais vem primeiro.
 * Nomes iguais (sem diferenciar maiúsculas) contam como a mesma pessoa. "Pessoa 2…N", da
 * divisão só por quantidade, não identifica ninguém: fica tudo em "Pessoas sem nome".
 */
export function faltaReceber(
  apostas: { id: string; valorPagoCentavos: number }[],
  participantes: ParticipanteVirada[],
): Devedor[] {
  const devedores = new Map<string, Devedor>()
  for (const aposta of apostas) {
    const grupo = participantes.filter((p) => p.apostaId === aposta.id)
    const partes = partesDaDivisao(aposta.valorPagoCentavos, grupo)
    grupo.forEach((p, i) => {
      const valor = partes[i]!
      if (p.ehUsuario || p.pagoEm || valor === 0) return
      const nome = /^Pessoa \d+$/.test(p.nome) ? SEM_NOME : p.nome.trim()
      const chave = nome.toLocaleLowerCase('pt-BR')
      const d = devedores.get(chave) ?? { nome, totalCentavos: 0, apostas: [] }
      d.totalCentavos += valor
      const mesma = d.apostas.find((a) => a.id === aposta.id)
      if (mesma) mesma.valorCentavos += valor
      else d.apostas.push({ id: aposta.id, valorCentavos: valor })
      devedores.set(chave, d)
    })
  }
  return [...devedores.values()].sort((a, b) => b.totalCentavos - a.totalCentavos)
}
