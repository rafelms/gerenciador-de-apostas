import { describe, expect, it } from 'vitest'

import { ordenarConcursos } from './api'

const item = (
  modalidadeId: number,
  numero: number,
  dataSorteio: string | null = null,
  apostas = 'a',
) => ({
  modalidadeId,
  numero,
  apostas,
  qtdApostas: 1,
  sorteado: dataSorteio !== null,
  dataSorteio,
  liquidoCentavos: 0,
  premiado: false,
})
const resumo = (l: ReturnType<typeof ordenarConcursos>) =>
  l.map((c) => [c.modalidadeId, c.numero, c.ate])

describe('ordenarConcursos', () => {
  it('traz os que vão sair primeiro e ordena os sorteados pela data, não pelo número', () => {
    const lista = ordenarConcursos([
      item(3, 6870, '2026-10-01'),
      item(1, 3069, '2026-10-11'),
      item(1, 3100),
    ])
    expect(resumo(lista)).toEqual([
      [1, 3100, undefined],
      [1, 3069, undefined],
      [3, 6870, undefined],
    ])
  })

  it('junta a teimosinha à espera numa linha, sem misturar apostas nem pular concurso', () => {
    const lista = ordenarConcursos([
      item(2, 3562),
      item(2, 3560),
      item(2, 3561),
      item(2, 3563, null, 'b'),
      item(2, 3565, null, 'b'),
    ])
    expect(resumo(lista)).toEqual([
      [2, 3560, 3562],
      [2, 3563, undefined],
      [2, 3565, undefined],
    ])
  })
})
