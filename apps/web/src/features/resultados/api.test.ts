import { describe, expect, it } from 'vitest'

import { ordenarConcursos, parteDoUsuario } from './api'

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

describe('parteDoUsuario', () => {
  const pessoa = (id: string, eh_usuario: boolean, ordem: number) => ({
    id,
    nome: id,
    peso: 1,
    eh_usuario,
    ordem,
  })
  const divisao = [pessoa('ana', false, 1), pessoa('eu', true, 0), pessoa('bia', false, 2)]

  it('sem divisão, o prêmio inteiro é do usuário', () => {
    expect(
      parteDoUsuario({
        liquido_usuario_centavos: 400000,
        premio_divisoes: [],
        apostas: { participantes: [] },
      }),
    ).toBe(400000)
  })

  it('dividida, usa a parte gravada; sem ela, rateia pelos pesos', () => {
    const apostas = { participantes: divisao }
    expect(
      parteDoUsuario({
        liquido_usuario_centavos: 10000,
        premio_divisoes: [{ participante_id: 'eu', liquido_centavos: 5000 }],
        apostas,
      }),
    ).toBe(5000)
    expect(parteDoUsuario({ liquido_usuario_centavos: 10000, premio_divisoes: [], apostas })).toBe(
      3334,
    )
  })
})
