import { describe, expect, it } from 'vitest'

import {
  agruparPorDia,
  alternarDia,
  diasAtras,
  estadoDoDia,
  filtrarDivisao,
  linhaDaDivisao,
  rotuloDoTipo,
  soMarcadas,
  textoDoRelatorio,
  type ApostaRelatorio,
} from './relatorio'

const sem = { incluirNomes: false, incluirPagamento: false }
const nomes = { incluirNomes: true, incluirPagamento: false }
const nomesEPagamento = { incluirNomes: true, incluirPagamento: true }

function aposta(id: string, dia: string, extra: Partial<ApostaRelatorio> = {}): ApostaRelatorio {
  return {
    id,
    dia,
    modalidadeNome: 'Mega-Sena',
    tipo: 'simples',
    concursoInicial: 3100,
    qtdConcursos: 1,
    jogos: [[1, 2, 3, 4, 5, 6]],
    participantes: [],
    cotasUsuario: null,
    totalCotas: null,
    numeroCota: null,
    ...extra,
  }
}

const dividida = (id: string, dia: string, extra: Partial<ApostaRelatorio> = {}) =>
  aposta(id, dia, {
    participantes: [
      { nome: 'Eu', ehUsuario: true, pagoEm: null, dataPagamento: null },
      { nome: 'Carla', ehUsuario: false, pagoEm: '2026-12-05T10:00:00Z', dataPagamento: null },
      { nome: 'Diego', ehUsuario: false, pagoEm: null, dataPagamento: null },
    ],
    ...extra,
  })

describe('agrupar e filtrar', () => {
  it('agrupa por dia, do mais antigo ao mais novo, mantendo a ordem dentro do dia', () => {
    const dias = agruparPorDia([
      aposta('c', '2026-12-22'),
      aposta('a', '2026-12-02'),
      aposta('b', '2026-12-02'),
    ])
    expect(dias.map((d) => d.dia)).toEqual(['2026-12-02', '2026-12-22'])
    expect(dias[0]!.apostas.map((a) => a.id)).toEqual(['a', 'b'])
  })

  it('"dividida" é ter participantes, e não o tipo bolão', () => {
    const bolaoSemDivisao = aposta('1', '2026-12-02', { tipo: 'bolao' })
    const simplesDividida = dividida('2', '2026-12-02')
    const todas = [bolaoSemDivisao, simplesDividida]
    expect(filtrarDivisao(todas, 'todas')).toHaveLength(2)
    expect(filtrarDivisao(todas, 'divididas').map((a) => a.id)).toEqual(['2'])
    expect(filtrarDivisao(todas, 'nao-divididas').map((a) => a.id)).toEqual(['1'])
  })
})

describe('seleção', () => {
  const dias = agruparPorDia([
    aposta('a', '2026-12-02'),
    aposta('b', '2026-12-02'),
    aposta('c', '2026-12-22'),
  ])

  it('começa tudo marcado e o dia desmarcado some do relatório', () => {
    expect(soMarcadas(dias, new Set()).map((d) => d.dia)).toEqual(['2026-12-02', '2026-12-22'])
    const semOMeio = alternarDia(dias[0]!, new Set(), false)
    expect(soMarcadas(dias, semOMeio).map((d) => d.dia)).toEqual(['2026-12-22'])
  })

  it('o dia fica indeterminado quando só parte das apostas está marcada', () => {
    expect(estadoDoDia(dias[0]!, new Set())).toBe(true)
    expect(estadoDoDia(dias[0]!, new Set(['a']))).toBe('indeterminate')
    expect(estadoDoDia(dias[0]!, new Set(['a', 'b']))).toBe(false)
  })

  it('marcar o dia de novo devolve as apostas', () => {
    const desmarcado = alternarDia(dias[0]!, new Set(['c']), false)
    const marcado = alternarDia(dias[0]!, desmarcado, true)
    expect([...marcado]).toEqual(['c'])
  })
})

describe('texto do relatório', () => {
  it('sem opções, não leva nome nem pagamento, só a quantidade', () => {
    const texto = textoDoRelatorio(agruparPorDia([dividida('1', '2026-12-02')]), sem)
    expect(texto).toBe(
      'Apostas de 02/12/2026\n\nMega-Sena · concurso 3100 · Aposta simples\nJogo 1: 01 02 03 04 05 06\nDividida entre 3 pessoas',
    )
    expect(texto).not.toMatch(/Carla|Diego|pagou|pendente/)
  })

  it('com nomes, lista quem divide, mas sem pagamento', () => {
    expect(linhaDaDivisao(dividida('1', '2026-12-02'), nomes)).toBe('Divisão: Eu, Carla, Diego')
  })

  it('com pagamento: "Eu" sem situação, pagou com a data e pendente', () => {
    expect(linhaDaDivisao(dividida('1', '2026-12-02'), nomesEPagamento)).toBe(
      'Divisão: Eu, Carla (pagou em 02/12/2026), Diego (pendente)',
    )
  })

  it('usa a data detalhada do pagamento quando existe', () => {
    const a = dividida('1', '2026-12-02', {
      participantes: [
        { nome: 'Eu', ehUsuario: true, pagoEm: null, dataPagamento: null },
        {
          nome: 'Carla',
          ehUsuario: false,
          pagoEm: '2026-12-10T10:00:00Z',
          dataPagamento: '2026-12-09',
        },
      ],
    })
    expect(linhaDaDivisao(a, nomesEPagamento)).toBe('Divisão: Eu, Carla (pagou em 09/12/2026)')
  })

  it('pagamento sem nomes não sai: a opção só vale com nomes', () => {
    const texto = textoDoRelatorio(agruparPorDia([dividida('1', '2026-12-02')]), {
      incluirNomes: false,
      incluirPagamento: true,
    })
    expect(texto).not.toMatch(/Carla|pagou|pendente/)
  })

  it('aposta sem divisão não ganha linha de divisão', () => {
    expect(linhaDaDivisao(aposta('1', '2026-12-02'), nomesEPagamento)).toBeNull()
  })

  it('vários dias, bolão e teimosinha, separados por dia', () => {
    const texto = textoDoRelatorio(
      agruparPorDia([
        aposta('1', '2026-12-02', {
          tipo: 'bolao',
          jogos: [
            [1, 2, 3, 4, 5, 6],
            [7, 8, 9, 10, 11, 12],
          ],
        }),
        aposta('2', '2026-12-22', {
          modalidadeNome: 'Quina',
          concursoInicial: 7000,
          qtdConcursos: 3,
          tipo: 'teimosinha',
          jogos: [[1, 2, 3, 4, 5]],
        }),
      ]),
      sem,
    )
    expect(texto).toBe(
      [
        'Apostas de 02/12/2026',
        '',
        'Mega-Sena · concurso 3100 · Bolão',
        'Jogo 1: 01 02 03 04 05 06',
        'Jogo 2: 07 08 09 10 11 12',
        '',
        'Apostas de 22/12/2026',
        '',
        'Quina · concursos 7000 a 7002 · Teimosinha',
        'Jogo 1: 01 02 03 04 05',
      ].join('\n'),
    )
  })

  it('sem apostas marcadas, o texto é vazio', () => {
    expect(textoDoRelatorio([], sem)).toBe('')
  })
})

describe('tipo da aposta', () => {
  const bolao = (extra: Partial<ApostaRelatorio>) =>
    aposta('1', '2026-12-02', { tipo: 'bolao', ...extra })

  it('simples e teimosinha sempre dizem o tipo', () => {
    expect(rotuloDoTipo(aposta('1', '2026-12-02'))).toBe('Aposta simples')
    expect(rotuloDoTipo(aposta('1', '2026-12-02', { tipo: 'teimosinha' }))).toBe('Teimosinha')
  })

  it('bolão com cota completa', () => {
    expect(rotuloDoTipo(bolao({ cotasUsuario: 1, totalCotas: 38, numeroCota: 35 }))).toBe(
      'Bolão · 1 cota de 38 (cota nº 35)',
    )
  })

  it('bolão sem o número da cota', () => {
    expect(rotuloDoTipo(bolao({ cotasUsuario: 1, totalCotas: 38 }))).toBe('Bolão · 1 cota de 38')
  })

  it('bolão sem dado de cota é só "Bolão", sem null nem zero', () => {
    expect(rotuloDoTipo(bolao({}))).toBe('Bolão')
    expect(rotuloDoTipo(bolao({ cotasUsuario: 0, totalCotas: 0, numeroCota: 0 }))).toBe('Bolão')
  })

  it('várias cotas vão no plural', () => {
    expect(rotuloDoTipo(bolao({ cotasUsuario: 3, totalCotas: 38 }))).toBe('Bolão · 3 cotas de 38')
  })

  it('só o número da cota, sem o total', () => {
    expect(rotuloDoTipo(bolao({ numeroCota: 7 }))).toBe('Bolão · cota nº 7')
  })

  it('aposta que não é bolão não fala de cota, mesmo com os campos preenchidos', () => {
    const a = aposta('1', '2026-12-02', { cotasUsuario: 2, totalCotas: 10, numeroCota: 3 })
    expect(rotuloDoTipo(a)).toBe('Aposta simples')
  })

  it('o texto traz o tipo e as cotas sem depender das opções', () => {
    const texto = textoDoRelatorio(
      agruparPorDia([bolao({ cotasUsuario: 1, totalCotas: 38, numeroCota: 35 })]),
      sem,
    )
    expect(texto).toContain('Mega-Sena · concurso 3100 · Bolão · 1 cota de 38 (cota nº 35)')
  })
})

describe('diasAtras', () => {
  it('volta dias atravessando mês e ano', () => {
    expect(diasAtras('2026-12-29', 30)).toBe('2026-11-29')
    expect(diasAtras('2027-01-05', 10)).toBe('2026-12-26')
  })
})
