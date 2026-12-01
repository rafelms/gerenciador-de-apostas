import { regras } from '@shared/regras/index.ts'
import { describe, expect, it } from 'vitest'

import {
  faixaDosAcertos,
  faixasAlcancadas,
  filtrar,
  limiteValido,
  nivelDoMelhor,
  resumir,
  textoConcursos,
  type ResultadoApostaCerta,
} from './aposta-certa'

const mega = regras.megasena.faixas
const lotomania = regras.lotomania.faixas

function r(parcial: Partial<ResultadoApostaCerta>): ResultadoApostaCerta {
  return {
    apostaId: 'a',
    dataAposta: '2026-10-10',
    tipo: 'simples',
    concursoInicial: 3069,
    qtdConcursos: 1,
    qtdJogos: 1,
    acertosProprio: 2,
    melhorAcertos: 3,
    qtdConcursosMelhor: 4,
    concursosMelhor: [3068],
    faixas: {},
    concursosComparados: 100,
    ...parcial,
  }
}

describe('aposta certa, concurso errado', () => {
  it('limita a quantidade entre 20 e 200', () => {
    expect(limiteValido(5)).toBe(20)
    expect(limiteValido(500)).toBe(200)
    expect(limiteValido('80')).toBe(80)
    expect(limiteValido('abc')).toBe(50)
  })

  it('acha a faixa exata dos acertos, inclusive o "nenhum acerto" da Lotomania', () => {
    expect(faixaDosAcertos(mega, 5)?.nome).toBe('Quina')
    expect(faixaDosAcertos(mega, 3)).toBeNull()
    expect(faixaDosAcertos(mega, null)).toBeNull()
    expect(faixaDosAcertos(lotomania, 0)?.nome).toBe('Nenhum acerto')
  })

  it('classifica pelo melhor resultado em outro concurso', () => {
    expect(nivelDoMelhor(mega, r({ melhorAcertos: 6, faixas: { 6: 1, 5: 3 } }))).toBe('maximo')
    expect(nivelDoMelhor(mega, r({ melhorAcertos: 4, faixas: { 4: 7 } }))).toBe('premio')
    expect(nivelDoMelhor(mega, r({ melhorAcertos: 3 }))).toBe('nada')
    expect(nivelDoMelhor(mega, r({ melhorAcertos: null }))).toBe('sem_dados')
    // Lotomania: só a faixa de 0 acertos ainda é prêmio.
    expect(nivelDoMelhor(lotomania, r({ melhorAcertos: 12, faixas: { 0: 1 } }))).toBe('premio')
  })

  it('lista as faixas alcançadas da maior para a menor', () => {
    const lista = faixasAlcancadas(mega, r({ faixas: { 4: 30, 5: 2, 6: 0 } }))
    expect(lista.map((x) => [x.faixa.nome, x.concursos])).toEqual([
      ['Quina', 2],
      ['Quadra', 30],
    ])
  })

  it('resume e filtra a lista', () => {
    const lista = [
      r({ apostaId: '1', melhorAcertos: 6, faixas: { 6: 2, 4: 9 }, concursosComparados: 120 }),
      r({ apostaId: '2', melhorAcertos: 4, faixas: { 4: 3 } }),
      r({ apostaId: '3', melhorAcertos: 3 }),
      r({ apostaId: '4', melhorAcertos: null, concursosComparados: 0 }),
    ]
    expect(resumir(mega, lista)).toEqual({
      analisadas: 4,
      comPremioMaximo: 1,
      concursosPremioMaximo: 2,
      comPremio: 2,
      melhorAcerto: 6,
      concursosComparados: 120,
    })
    expect(resumir(mega, []).melhorAcerto).toBeNull()
    expect(filtrar(mega, lista, 'todas')).toHaveLength(4)
    expect(filtrar(mega, lista, 'premiadas').map((x) => x.apostaId)).toEqual(['1', '2'])
    expect(filtrar(mega, lista, 'maximo').map((x) => x.apostaId)).toEqual(['1'])
  })

  it('descreve o concurso da aposta', () => {
    expect(textoConcursos(3069, 1)).toBe('concurso 3069')
    expect(textoConcursos(3069, 4)).toBe('concursos 3069 a 3072')
  })
})
