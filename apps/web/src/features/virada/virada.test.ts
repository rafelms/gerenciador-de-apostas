import { describe, expect, it } from 'vitest'

import {
  chanceDeSena,
  COMBINACOES_MEGA,
  conferirNaHora,
  dezenasCobertas,
  diasAte,
  faltaReceber,
  textoContagem,
  viradaNoMenu,
} from './virada'

describe('contagem até o sorteio', () => {
  it('conta os dias entre datas puras', () => {
    expect(diasAte('2026-11-21', '2026-12-31')).toBe(40)
    expect(diasAte('2026-12-31', '2026-12-31')).toBe(0)
    expect(diasAte('2027-01-02', '2026-12-31')).toBe(-2)
  })

  it('escolhe o texto pela distância', () => {
    expect(textoContagem('2026-11-21')).toBe('Faltam 40 dias')
    expect(textoContagem('2026-12-30')).toBe('Falta 1 dia')
    expect(textoContagem('2026-12-31')).toBe('O sorteio é hoje')
    expect(textoContagem('2027-01-01')).toBe('Sorteio realizado')
  })

  it('a aba sai do menu uma semana depois do sorteio', () => {
    expect(viradaNoMenu('2027-01-07')).toBe(true)
    expect(viradaNoMenu('2027-01-08')).toBe(false)
  })
})

describe('chance de sena', () => {
  it('um jogo de 6 dezenas é 1 em 50.063.860', () => {
    expect(COMBINACOES_MEGA).toBe(50_063_860)
    expect(chanceDeSena([6])).toEqual({ combinacoes: 1, umEm: 50_063_860 })
  })

  it('soma as combinações de cada jogo', () => {
    // 7 dezenas = 7 combinações; 8 dezenas = 28.
    expect(chanceDeSena([7, 8, 6]).combinacoes).toBe(36)
    expect(chanceDeSena([7]).umEm).toBe(7_151_980)
  })

  it('sem jogo válido não há chance a mostrar', () => {
    expect(chanceDeSena([])).toEqual({ combinacoes: 0, umEm: null })
  })
})

describe('conferir na hora', () => {
  const jogos = [
    { apostaId: 'a', ordem: 1, dezenas: [1, 2, 3, 4, 5, 6] },
    { apostaId: 'a', ordem: 2, dezenas: [11, 12, 13, 14, 15, 16] },
    { apostaId: 'b', ordem: 1, dezenas: [1, 2, 3, 4, 20, 21, 22] },
  ]

  it('conta as dezenas diferentes entre os jogos', () => {
    expect(dezenasCobertas(jogos)).toBe(15)
  })

  it('ordena pelos acertos, dá nome à faixa e esconde quem não acertou', () => {
    const r = conferirNaHora(jogos, [1, 2, 3, 4, 5, 60])
    expect(r.map((j) => [j.apostaId, j.acertos, j.faixa])).toEqual([
      ['a', 5, 'Quina'],
      ['b', 4, 'Quadra'],
    ])
  })

  it('funciona com o sorteio pela metade', () => {
    expect(conferirNaHora(jogos, [11])).toEqual([{ ...jogos[1], acertos: 1, faixa: null }])
    expect(conferirNaHora(jogos, [])).toEqual([])
  })
})

describe('falta receber', () => {
  const p = (apostaId: string, nome: string, extra = {}) => ({
    apostaId,
    nome,
    peso: 1,
    ehUsuario: false,
    contribuicaoCentavos: null,
    pagoEm: null,
    ...extra,
  })
  const apostas = [
    { id: 'a', valorPagoCentavos: 1000 },
    { id: 'b', valorPagoCentavos: 3000 },
  ]

  it('soma por pessoa, sem o usuário e sem quem já pagou', () => {
    const r = faltaReceber(apostas, [
      p('a', 'Eu', { ehUsuario: true }),
      p('a', 'Carla'),
      p('a', 'Diego'),
      p('b', 'Eu', { ehUsuario: true }),
      p('b', 'carla '),
      p('b', 'Marcia', { pagoEm: '2026-12-22T17:05:00Z' }),
    ])
    expect(r).toEqual([
      {
        nome: 'Carla',
        totalCentavos: 1333,
        apostas: [
          { id: 'a', valorCentavos: 333 },
          { id: 'b', valorCentavos: 1000 },
        ],
      },
      { nome: 'Diego', totalCentavos: 333, apostas: [{ id: 'a', valorCentavos: 333 }] },
    ])
  })

  it('"Pessoa N" da divisão por quantidade fica junto, sem fingir que é a mesma pessoa', () => {
    const c = { contribuicaoCentavos: 500 }
    const r = faltaReceber(
      [{ id: 'a', valorPagoCentavos: 1500 }],
      [p('a', 'Eu', { ...c, ehUsuario: true }), p('a', 'Pessoa 2', c), p('a', 'Pessoa 3', c)],
    )
    expect(r).toEqual([
      {
        nome: 'Pessoas sem nome',
        totalCentavos: 1000,
        apostas: [{ id: 'a', valorCentavos: 1000 }],
      },
    ])
  })

  it('aposta sem divisão não tem nada a receber', () => {
    expect(faltaReceber(apostas, [])).toEqual([])
  })
})
