import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { marcarPagamento } from '../api'
import { PagamentoParticipante } from './pagamento-participante'

vi.mock('../api', () => ({ marcarPagamento: vi.fn(() => Promise.resolve()) }))

function montar(pagoEm: string | null) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PagamentoParticipante
        apostaId="a1"
        participante={{ id: 'p1', nome: 'João', pagoEm }}
        valorCentavos={333}
      />
    </QueryClientProvider>,
  )
}

/** Um segundo por vez: cada passo da contagem agenda o próximo. */
function passar(segundos: number) {
  for (let i = 0; i < segundos; i++) act(() => void vi.advanceTimersByTime(1000))
}

const botao = (nome: RegExp) => screen.getByRole('button', { name: nome })

describe('confirmação de pagamento na divisão', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  it('clicar no nome abre a confirmação, que só libera depois de 5 s', async () => {
    montar(null)
    expect(screen.getByText('Pagamento pendente')).toBeInTheDocument()
    fireEvent.click(screen.getByText('João'))

    expect(botao(/^Confirmar/)).toHaveTextContent('Confirmar (5)')
    passar(4)
    expect(botao(/^Confirmar/)).toBeDisabled()
    fireEvent.click(botao(/^Confirmar/))
    expect(marcarPagamento).not.toHaveBeenCalled()

    passar(1)
    expect(botao(/^Confirmar$/)).toBeEnabled()
    await act(async () => {
      fireEvent.click(botao(/^Confirmar$/))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(marcarPagamento).toHaveBeenCalledExactlyOnceWith('p1', true)
  })

  it('cancelar não grava, e reabrir recomeça a contagem', () => {
    montar(null)
    fireEvent.click(screen.getByText('João'))
    passar(5)
    fireEvent.click(botao(/Cancelar/))
    expect(marcarPagamento).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('João'))
    expect(botao(/^Confirmar/)).toHaveTextContent('Confirmar (5)')
    expect(botao(/^Confirmar/)).toBeDisabled()
  })

  it('pago mostra a data e permite desfazer, também com a espera', async () => {
    montar('2026-12-22T17:05:00Z')
    expect(screen.getByRole('checkbox', { name: 'João' })).toBeChecked()
    expect(screen.getByText('Pago em 22/12/2026 às 14:05')).toBeInTheDocument()

    fireEvent.click(screen.getByText('João'))
    expect(botao(/^Desfazer/)).toBeDisabled()
    passar(5)
    await act(async () => {
      fireEvent.click(botao(/^Desfazer$/))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(marcarPagamento).toHaveBeenCalledExactlyOnceWith('p1', false)
  })
})
