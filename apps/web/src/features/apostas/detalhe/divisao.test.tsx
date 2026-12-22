import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { marcarPagamentos, type ApostaCompleta } from '../api'
import { Divisao } from './divisao'

vi.mock('../api', () => ({ marcarPagamentos: vi.fn(() => Promise.resolve()) }))

type Pago = { pagoEm: string; data?: string } | null

/** R$ 10,00 divididos entre "Eu" e as pessoas informadas (nome → pagamento). */
function aposta(pessoas: Record<string, Pago>): ApostaCompleta {
  const linha = (id: string, eh_usuario: boolean, pago: Pago, ordem: number) => ({
    id,
    nome: id,
    peso: 1,
    eh_usuario,
    contribuicao_centavos: null,
    ordem,
    pago_em: pago?.pagoEm ?? null,
    data_pagamento: pago?.data ?? null,
  })
  return {
    id: 'a1',
    data_aposta: '2026-10-14',
    valor_pago_centavos: 1000,
    participantes: [
      linha('Eu', true, null, 1),
      ...Object.entries(pessoas).map(([nome, pago], i) => linha(nome, false, pago, i + 2)),
    ],
  } as unknown as ApostaCompleta
}

function montar(pessoas: Record<string, Pago>) {
  const cliente = new QueryClient()
  const tela = (p: Record<string, Pago>) => (
    <QueryClientProvider client={cliente}>
      <Divisao aposta={aposta(p)} concurso={undefined} />
    </QueryClientProvider>
  )
  const { rerender } = render(tela(pessoas))
  return { atualizar: (p: Record<string, Pago>) => rerender(tela(p)) }
}

/** Um segundo por vez: cada passo da contagem agenda o próximo. */
function passar(segundos: number) {
  for (let i = 0; i < segundos; i++) act(() => void vi.advanceTimersByTime(1000))
}

const botao = (nome: RegExp) => screen.getByRole('button', { name: nome })
const caixa = (nome: string) => screen.getByRole('checkbox', { name: nome })
const TODAS = 'Selecionar todas as pessoas pendentes'
const PAGO = { pagoEm: '2026-12-22T17:05:00Z' }

describe('confirmação de pagamento na divisão', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T15:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  const abrirDialogo = () => fireEvent.click(botao(/^Confirmar pagamento$/))
  const dialogo = () => within(screen.getByRole('alertdialog'))

  it('marcar só seleciona; uma confirmação grava todas as marcadas depois de 5 s', async () => {
    montar({ Ana: null, Bia: null, Caio: null })
    expect(screen.queryByRole('button', { name: 'Confirmar pagamento' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Ana'))
    fireEvent.click(caixa('Caio'))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(caixa(TODAS)).toHaveAttribute('aria-checked', 'mixed')
    expect(screen.getByText('2 selecionadas').parentElement).toHaveTextContent('R$ 5,00')

    abrirDialogo()
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('2 pessoas pagaram a parte?')
    expect(
      dialogo()
        .getAllByRole('listitem')
        .map((l) => l.textContent),
    ).toEqual([expect.stringContaining('Ana'), expect.stringContaining('Caio')])
    passar(4)
    expect(botao(/^Confirmar/)).toBeDisabled()
    fireEvent.click(botao(/^Confirmar/))
    expect(marcarPagamentos).not.toHaveBeenCalled()
    passar(1)
    await confirmar()
    expect(marcarPagamentos).toHaveBeenCalledExactlyOnceWith(['Ana', 'Caio'], true, null)
  })

  it('selecionar todas pega só quem está pendente, e desmarca todas', () => {
    montar({ Ana: null, Bia: PAGO, Caio: null })
    expect(screen.getByText('1 de 3 pessoas pagaram')).toBeInTheDocument()
    fireEvent.click(caixa(TODAS))
    expect(caixa('Ana')).toBeChecked()
    expect(caixa('Caio')).toBeChecked()
    expect(screen.getByText('2 selecionadas')).toBeInTheDocument()
    fireEvent.click(caixa(TODAS))
    expect(caixa('Ana')).not.toBeChecked()
    expect(screen.getByText('Marque quem já pagou.')).toBeInTheDocument()
  })

  it('cancelar não grava, mantém a seleção, e reabrir recomeça a contagem', () => {
    abrir()
    passar(5)
    fireEvent.click(botao(/Cancelar/))
    expect(marcarPagamentos).not.toHaveBeenCalled()
    expect(caixa('João')).toBeChecked()
    abrirDialogo()
    expect(dialogo().getByRole('button', { name: /^Confirmar/ })).toHaveTextContent('Confirmar (5)')
  })

  it('quem já pagou não tem caixa: mostra as datas e "Desfazer", também com a espera', async () => {
    montar({ João: PAGO })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Confirmar pagamentos' })).not.toBeInTheDocument()
    expect(screen.getByText('Pago em 14/10/2026')).toBeInTheDocument()
    expect(screen.getByText('Confirmado em 22/12/2026 às 14:05')).toBeInTheDocument()

    fireEvent.click(botao(/^Desfazer pagamento de João$/))
    expect(screen.queryByLabelText('Detalhar data (opcional)')).not.toBeInTheDocument()
    expect(botao(/^Desfazer \(5\)$/)).toBeDisabled()
    passar(5)
    await act(async () => {
      fireEvent.click(botao(/^Desfazer$/))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(marcarPagamentos).toHaveBeenCalledExactlyOnceWith(['João'], false, null)
  })

  it('pago com data detalhada mostra o dia do pagamento', () => {
    montar({ João: { ...PAGO, data: '2026-10-20' } })
    expect(screen.getByText('Pago em 20/10/2026')).toBeInTheDocument()
  })

  const campo = () => screen.getByLabelText<HTMLInputElement>('Detalhar data (opcional)')

  async function confirmar() {
    await act(async () => {
      fireEvent.click(botao(/^Confirmar$/))
      await vi.advanceTimersByTimeAsync(0)
    })
  }

  function abrir() {
    const tela = montar({ João: null })
    fireEvent.click(screen.getByText('João'))
    abrirDialogo()
    return tela
  }

  it('o campo tem limites e ajuda, e começa vazio a cada abertura', () => {
    abrir()
    expect(campo()).toHaveAttribute('min', '2026-10-14')
    expect(campo()).toHaveAttribute('max', '2026-12-22')
    expect(campo()).toHaveAccessibleDescription('Em branco, vale o dia da aposta (14/10/2026).')
    fireEvent.change(campo(), { target: { value: '2026-10-20' } })
    fireEvent.click(botao(/Cancelar/))
    abrirDialogo()
    expect(campo()).toHaveValue('')
  })

  it('envia a data detalhada, sem reiniciar a contagem ao mexer no campo', async () => {
    abrir()
    passar(3)
    fireEvent.change(campo(), { target: { value: '2026-10-20' } })
    expect(botao(/^Confirmar/)).toHaveTextContent('Confirmar (2)')
    passar(2)
    await confirmar()
    expect(marcarPagamentos).toHaveBeenCalledExactlyOnceWith(['João'], true, '2026-10-20')
  })

  it.each(['2026-10-13', '2026-12-23'])('data fora do intervalo (%s) não é enviada', async (d) => {
    abrir()
    passar(5)
    fireEvent.change(campo(), { target: { value: d } })
    await confirmar()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Use uma data entre 14/10/2026 e 22/12/2026.',
    )
    expect(campo()).toHaveAttribute('aria-invalid', 'true')
    expect(marcarPagamentos).not.toHaveBeenCalled()
  })

  it('data pela metade não é gravada como em branco', async () => {
    abrir()
    passar(5)
    Object.defineProperty(campo(), 'validity', { configurable: true, value: { badInput: true } })
    await confirmar()
    expect(screen.getByRole('alert')).toHaveTextContent('Data incompleta')
    expect(campo()).toHaveAttribute('aria-invalid', 'true')
    expect(marcarPagamentos).not.toHaveBeenCalled()
  })

  it('releitura com o diálogo aberto não troca Confirmar por Desfazer', async () => {
    const { atualizar } = abrir()
    passar(5)
    atualizar({ João: PAGO })
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('João pagou a parte?')
    expect(campo()).toBeInTheDocument()
    await confirmar()
    expect(marcarPagamentos).toHaveBeenCalledExactlyOnceWith(['João'], true, null)
  })

  it('clicar de novo depois do sucesso, com o diálogo fechando, não chama outra vez', async () => {
    // O jsdom não anima: simula a animação de saída, que mantém o diálogo montado.
    const original = window.getComputedStyle.bind(window)
    const espiao = vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
      Object.defineProperty(original(el, pseudo), 'animationName', {
        configurable: true,
        get: () => (el.getAttribute('data-state') === 'closed' ? 'sair' : 'entrar'),
      }),
    )
    abrir()
    passar(5)
    const acao = botao(/^Confirmar$/)
    await confirmar()
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(acao).toBeInTheDocument()
    expect(acao).toBeDisabled()
    fireEvent.click(acao)
    expect(marcarPagamentos).toHaveBeenCalledOnce()
    espiao.mockRestore()
  })
})
