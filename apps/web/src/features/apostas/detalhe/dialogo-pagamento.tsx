import { formatarBRL } from '@shared/dinheiro.ts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarData, hojeIso } from '@/lib/formatadores'
import { chaves } from '@/lib/query-keys'
import { marcarPagamentos } from '../api'

export interface PessoaPagamento {
  id: string
  nome: string
  valorCentavos: number
}

/** Espera antes de liberar o "Confirmar", para quem confirma ter certeza. */
export const SEGUNDOS_ESPERA = 5

/** Botão que só libera depois da espera. Montado a cada abertura: a contagem recomeça. */
function BotaoComEspera({
  texto,
  executando,
  onConfirmar,
}: {
  texto: string
  executando: boolean
  onConfirmar: () => void
}) {
  const [restante, setRestante] = useState(SEGUNDOS_ESPERA)
  useEffect(() => {
    if (restante === 0) return
    const t = setTimeout(() => setRestante((r) => r - 1), 1000)
    return () => clearTimeout(t)
  }, [restante])

  return (
    <AlertDialogAction
      disabled={restante > 0 || executando}
      onClick={(e) => {
        // O diálogo só fecha depois de salvar.
        e.preventDefault()
        onConfirmar()
      }}
      className="tabular-nums"
    >
      {restante > 0 ? `${texto} (${restante})` : texto}
    </AlertDialogAction>
  )
}

/** Recebe o foco quando o botão que abriu o diálogo some depois de salvar. */
export const ID_TITULO_DIVISAO = 'titulo-divisao-aposta'

/**
 * Estado do diálogo. Ação e pessoas ficam fixas ao abrir: uma releitura com o diálogo aberto
 * não troca "Confirmar" por "Desfazer" nem muda quem será gravado.
 */
export function useDialogoPagamento() {
  const [aberto, setAberto] = useState(false)
  const [acao, setAcao] = useState<'confirmar' | 'desfazer'>('confirmar')
  const [pessoas, setPessoas] = useState<PessoaPagamento[]>([])
  return {
    abrir(novaAcao: 'confirmar' | 'desfazer', quem: PessoaPagamento[]) {
      setAcao(novaAcao)
      setPessoas(quem)
      setAberto(true)
    },
    props: { aberto, setAberto, acao, pessoas },
  }
}

/** Uma confirmação para todas as pessoas selecionadas, com a espera e o dia do pagamento. */
export function DialogoPagamento({
  apostaId,
  dataAposta,
  aberto,
  setAberto,
  acao,
  pessoas,
  onSalvo,
}: {
  apostaId: string
  dataAposta: string
  aberto: boolean
  setAberto: (aberto: boolean) => void
  acao: 'confirmar' | 'desfazer'
  pessoas: PessoaPagamento[]
  onSalvo: (ids: string[]) => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [erroData, setErroData] = useState<string | null>(null)
  const campoData = useRef<HTMLInputElement>(null)
  const origem = useRef<HTMLElement | null>(null)
  const desfazer = acao === 'desfazer'
  const varias = pessoas.length > 1
  const primeiro = pessoas[0]?.nome ?? ''
  const total = formatarBRL(pessoas.reduce((s, p) => s + p.valorCentavos, 0))

  const marcar = useMutation({
    mutationFn: (data: string | null) =>
      marcarPagamentos(
        pessoas.map((p) => p.id),
        !desfazer,
        data,
      ),
    onSuccess: async () => {
      // "Falta receber", na aba Mega da Virada, lê os mesmos pagamentos.
      void queryClient.invalidateQueries({ queryKey: chaves.viradaApostas })
      // Espera a releitura: o diálogo fecha já com a situação nova na tela.
      await queryClient.invalidateQueries({ queryKey: chaves.aposta(apostaId) })
      onSalvo(pessoas.map((p) => p.id))
      setAberto(false)
      toast.success(
        desfazer
          ? 'Confirmação desfeita.'
          : varias
            ? `${pessoas.length} pagamentos confirmados.`
            : `Pagamento de ${primeiro} confirmado.`,
      )
    },
    onError: (e) => toast.error(e.message),
  })

  function confirmar() {
    const campo = campoData.current // só existe no diálogo de confirmar
    const data = campo?.value || null
    let erro: string | null = null
    // Data pela metade deixa value vazio: sem isto, seria gravada como em branco.
    if (campo?.validity.badInput) erro = 'Data incompleta. Preencha dia, mês e ano, ou apague.'
    else if (data && (data < dataAposta || data > hojeIso()))
      erro = `Use uma data entre ${formatarData(dataAposta)} e ${formatarData(hojeIso())}.`
    setErroData(erro)
    if (erro) campo?.focus()
    else marcar.mutate(data)
  }

  return (
    <AlertDialog open={aberto} onOpenChange={(v) => !marcar.isPending && setAberto(v)}>
      <AlertDialogContent
        onOpenAutoFocus={() => {
          origem.current = document.activeElement as HTMLElement | null
          marcar.reset()
          setErroData(null)
        }}
        onCloseAutoFocus={(e) => {
          // Sem AlertDialogTrigger, o foco do teclado se perderia ao fechar. Depois de salvar, o
          // botão de origem pode ter sumido: o foco vai para o título da divisão.
          e.preventDefault()
          const alvo = origem.current
          if (alvo?.isConnected && !alvo.matches(':disabled')) alvo.focus()
          else document.getElementById(ID_TITULO_DIVISAO)?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="[overflow-wrap:anywhere]">
            {desfazer
              ? `Desfazer o pagamento de ${primeiro}?`
              : varias
                ? `${pessoas.length} pessoas pagaram a parte?`
                : `${primeiro} pagou a parte?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {desfazer
              ? 'O pagamento volta a ficar pendente e as datas são apagadas.'
              : `Confirme só se você já recebeu ${total}.`}{' '}
            O botão libera em {SEGUNDOS_ESPERA} segundos.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {varias && (
          <ul
            aria-label="Pessoas selecionadas"
            tabIndex={0}
            className="max-h-40 divide-y overflow-y-auto rounded-xl border px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {pessoas.map((p) => (
              <li key={p.id} className="flex justify-between gap-4 py-2">
                <span className="min-w-0 [overflow-wrap:anywhere]">{p.nome}</span>
                <span className="shrink-0 tabular-nums">{formatarBRL(p.valorCentavos)}</span>
              </li>
            ))}
          </ul>
        )}
        {!desfazer && (
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-data`}>Detalhar data (opcional)</Label>
            <Input
              ref={campoData}
              id={`${id}-data`}
              type="date"
              min={dataAposta}
              max={hojeIso()}
              disabled={marcar.isPending}
              aria-invalid={erroData !== null}
              aria-describedby={`${id}-ajuda${erroData ? ` ${id}-erro` : ''}`}
              onChange={() => setErroData(null)}
              className="dark:[color-scheme:dark]"
            />
            <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">
              Em branco, vale o dia da aposta ({formatarData(dataAposta)}).
              {varias && ' A mesma data vale para todas.'}
            </p>
            {erroData && (
              <p id={`${id}-erro`} role="alert" className="text-xs text-destructive">
                {erroData}
              </p>
            )}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={marcar.isPending}>Cancelar</AlertDialogCancel>
          <BotaoComEspera
            texto={desfazer ? 'Desfazer' : 'Confirmar'}
            executando={marcar.isPending || marcar.isSuccess}
            onConfirmar={confirmar}
          />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
