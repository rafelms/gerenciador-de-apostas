import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { marcarPagamento } from '../api'
import { PagamentoParticipante } from './pagamento-participante'

vi.mock('../api', () => ({ marcarPagamento: vi.fn(() => Promise.resolve()) }))

function montar(pagoEm: string | null, dataPagamento: string | null = null) {
  const cliente = new QueryClient()
  const tela = (pagoEm: string | null) => (
    <QueryClientProvider client={cliente}>
      <PagamentoParticipante
        apostaId="a1"
        dataAposta="2026-10-14"
        participante={{ id: 'p1', nome: 'João', pagoEm, dataPagamento }}
        valorCentavos={333}
      />
    </QueryClientProvider>
  )
  const { rerender } = render(tela(pagoEm))
  return { atualizar: (novoPagoEm: string | null) => rerender(tela(novoPagoEm)) }
}

/** Um segundo por vez: cada passo da contagem agenda o próximo. */
function passar(segundos: number) {
  for (let i = 0; i < segundos; i++) act(() => void vi.advanceTimersByTime(1000))
}

const botao = (nome: RegExp) => screen.getByRole('button', { name: nome })

describe('confirmação de pagamento na divisão', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T15:00:00Z'))
  })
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
    expect(marcarPagamento).toHaveBeenCalledExactlyOnceWith('p1', true, null)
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
    expect(screen.getByText('Pago em 14/10/2026')).toBeInTheDocument()
    expect(screen.getByText('Confirmado em 22/12/2026 às 14:05')).toBeInTheDocument()

    fireEvent.click(screen.getByText('João'))
    expect(screen.queryByLabelText('Detalhar data (opcional)')).not.toBeInTheDocument()
    expect(botao(/^Desfazer/)).toBeDisabled()
    passar(5)
    await act(async () => {
      fireEvent.click(botao(/^Desfazer$/))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(marcarPagamento).toHaveBeenCalledExactlyOnceWith('p1', false, null)
  })

  it('pago com data detalhada mostra o dia do pagamento', () => {
    montar('2026-12-22T17:05:00Z', '2026-10-20')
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
    montar(null)
    fireEvent.click(screen.getByText('João'))
  }

  it('o campo tem limites e ajuda, e começa vazio a cada abertura', () => {
    abrir()
    expect(campo()).toHaveAttribute('min', '2026-10-14')
    expect(campo()).toHaveAttribute('max', '2026-12-22')
    expect(campo()).toHaveAccessibleDescription('Em branco, vale o dia da aposta (14/10/2026).')
    fireEvent.change(campo(), { target: { value: '2026-10-20' } })
    fireEvent.click(botao(/Cancelar/))
    fireEvent.click(screen.getByText('João'))
    expect(campo()).toHaveValue('')
  })

  it('envia a data detalhada, sem reiniciar a contagem ao mexer no campo', async () => {
    abrir()
    passar(3)
    fireEvent.change(campo(), { target: { value: '2026-10-20' } })
    expect(botao(/^Confirmar/)).toHaveTextContent('Confirmar (2)')
    passar(2)
    await confirmar()
    expect(marcarPagamento).toHaveBeenCalledExactlyOnceWith('p1', true, '2026-10-20')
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
    expect(marcarPagamento).not.toHaveBeenCalled()
  })

  it('data pela metade não é gravada como em branco', async () => {
    abrir()
    passar(5)
    Object.defineProperty(campo(), 'validity', { configurable: true, value: { badInput: true } })
    await confirmar()
    expect(screen.getByRole('alert')).toHaveTextContent('Data incompleta')
    expect(campo()).toHaveAttribute('aria-invalid', 'true')
    expect(marcarPagamento).not.toHaveBeenCalled()
  })

  it('releitura com o diálogo aberto não troca Confirmar por Desfazer', async () => {
    const { atualizar } = montar(null)
    fireEvent.click(screen.getByText('João'))
    passar(5)
    atualizar('2026-12-22T17:05:00Z')
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('João pagou a parte?')
    expect(campo()).toBeInTheDocument()
    await confirmar()
    expect(marcarPagamento).toHaveBeenCalledExactlyOnceWith('p1', true, null)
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
    expect(marcarPagamento).toHaveBeenCalledOnce()
    espiao.mockRestore()
  })
})
