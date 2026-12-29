import { beforeEach, describe, expect, it, vi } from 'vitest'

const faixas: [number, number][] = []
const paginas: { data: unknown[] | null; error: unknown }[] = []
const filtros: Record<string, unknown> = {}

// A consulta do Supabase é uma corrente de chamadas que termina em `range`, que devolve a página.
vi.mock('@/lib/supabase', () => {
  const consulta: Record<string, unknown> = {}
  const passa = (nome: string) =>
    vi.fn((...args: unknown[]) => {
      filtros[nome] = args
      return consulta
    })
  consulta.select = passa('select')
  consulta.gte = passa('gte')
  consulta.lte = passa('lte')
  consulta.order = vi.fn(() => consulta)
  consulta.range = vi.fn((de: number, ate: number) => {
    faixas.push([de, ate])
    return Promise.resolve(paginas.shift())
  })
  return { supabase: { from: vi.fn(() => consulta) } }
})

import { apostasDoRelatorio } from './api'

const linha = (n: number) => ({
  id: `a${n}`,
  tipo: 'simples',
  data_aposta: '2026-12-02',
  concurso_inicial: 3100,
  qtd_concursos: 1,
  bolao_cotas_usuario: null,
  bolao_total_cotas: null,
  bolao_numero_cota: null,
  modalidades: { nome: 'Mega-Sena' },
  aposta_jogos: [
    { ordem: 2, dezenas: [7, 8, 9, 10, 11, 12] },
    { ordem: 1, dezenas: [1, 2, 3, 4, 5, 6] },
  ],
  participantes: [],
})
const pagina = (de: number, qtd: number) => Array.from({ length: qtd }, (_, i) => linha(de + i))

beforeEach(() => {
  faixas.length = 0
  paginas.length = 0
})

describe('apostasDoRelatorio', () => {
  it('pede a segunda faixa quando a primeira vem cheia, sem perder nem repetir apostas', async () => {
    paginas.push({ data: pagina(0, 1000), error: null }, { data: pagina(1000, 3), error: null })
    const todas = await apostasDoRelatorio('2026-12-01', '2026-12-31')
    expect(faixas).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(todas).toHaveLength(1003)
    expect(new Set(todas.map((a) => a.id)).size).toBe(1003)
    expect(todas[0]!.id).toBe('a0')
    expect(todas[1002]!.id).toBe('a1002')
    expect(filtros.gte).toEqual(['data_aposta', '2026-12-01'])
    expect(filtros.lte).toEqual(['data_aposta', '2026-12-31'])
  })

  it('para na primeira faixa quando ela não vem cheia', async () => {
    paginas.push({ data: pagina(0, 5), error: null })
    expect(await apostasDoRelatorio('2026-12-01', '2026-12-31')).toHaveLength(5)
    expect(faixas).toEqual([[0, 999]])
  })

  it('uma faixa cheia seguida de uma vazia termina sem erro', async () => {
    paginas.push({ data: pagina(0, 1000), error: null }, { data: [], error: null })
    expect(await apostasDoRelatorio('2026-12-01', '2026-12-31')).toHaveLength(1000)
    expect(faixas).toHaveLength(2)
  })

  it('ordena os jogos e converte os campos', async () => {
    paginas.push({ data: pagina(0, 1), error: null })
    const [a] = await apostasDoRelatorio('2026-12-01', '2026-12-31')
    expect(a!.jogos).toEqual([
      [1, 2, 3, 4, 5, 6],
      [7, 8, 9, 10, 11, 12],
    ])
    expect(a).toMatchObject({
      dia: '2026-12-02',
      modalidadeNome: 'Mega-Sena',
      concursoInicial: 3100,
    })
  })

  it('propaga o erro do banco', async () => {
    paginas.push({ data: null, error: new Error('falhou') })
    await expect(apostasDoRelatorio('2026-12-01', '2026-12-31')).rejects.toThrow('falhou')
  })
})
