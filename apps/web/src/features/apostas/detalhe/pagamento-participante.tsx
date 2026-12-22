import { formatarBRL } from '@shared/dinheiro.ts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import { useOnline } from '@/components/aviso-offline'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarData, formatarDataHora, hojeIso } from '@/lib/formatadores'
import { chaves } from '@/lib/query-keys'
import { marcarPagamento } from '../api'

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

/** Nome da pessoa na divisão, com a marca de pagamento e as datas. */
export function PagamentoParticipante({
  apostaId,
  dataAposta,
  participante,
  valorCentavos,
}: {
  apostaId: string
  dataAposta: string
  participante: { id: string; nome: string; pagoEm: string | null; dataPagamento: string | null }
  valorCentavos: number
}) {
  const id = useId()
  const online = useOnline()
  const queryClient = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const [erroData, setErroData] = useState<string | null>(null)
  const campoData = useRef<HTMLInputElement>(null)
  const caixa = useRef<HTMLButtonElement>(null)
  const { nome } = participante
  // O cache offline de versões antigas não tem as datas (undefined): valem como null.
  const pagoEm = participante.pagoEm ?? null
  const dataPagamento = participante.dataPagamento ?? null
  const pago = pagoEm !== null
  // O diálogo usa o que valia ao abrir: uma releitura não troca "Confirmar" por "Desfazer".
  const [pagoEmAoAbrir, setPagoEmAoAbrir] = useState<string | null>(null)
  const desfazer = pagoEmAoAbrir !== null

  const marcar = useMutation({
    mutationFn: (data: string | null) => marcarPagamento(participante.id, !desfazer, data),
    onSuccess: async () => {
      // Espera a releitura: o diálogo fecha já com a marca e a data na tela.
      await queryClient.invalidateQueries({ queryKey: chaves.aposta(apostaId) })
      setAberto(false)
      toast.success(desfazer ? 'Confirmação desfeita.' : `Pagamento de ${nome} confirmado.`)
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
    if (erro) {
      setErroData(erro)
      campo?.focus()
      return
    }
    setErroData(null)
    marcar.mutate(data)
  }

  function abrir() {
    marcar.reset()
    setPagoEmAoAbrir(pagoEm)
    setErroData(null)
    setAberto(true)
  }

  return (
    <>
      <div className="flex min-h-11 items-center gap-2">
        <Checkbox
          ref={caixa}
          id={id}
          checked={pago}
          onCheckedChange={abrir}
          disabled={!online}
          aria-describedby={`${id}-estado`}
          className="size-5"
        />
        <div className="min-w-0">
          <label
            htmlFor={id}
            className="block cursor-pointer py-1 font-medium [overflow-wrap:anywhere]"
          >
            {nome}
          </label>
          <div id={`${id}-estado`} className="text-xs text-muted-foreground">
            {pago ? (
              <>
                <p>Pago em {formatarData(dataPagamento ?? dataAposta)}</p>
                <p className="text-[0.6875rem]">Confirmado em {formatarDataHora(pagoEm)}</p>
              </>
            ) : (
              <p>Pagamento pendente</p>
            )}
          </div>
        </div>
      </div>

      <AlertDialog open={aberto} onOpenChange={(v) => !marcar.isPending && setAberto(v)}>
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            // Sem AlertDialogTrigger, o foco do teclado se perderia ao fechar.
            e.preventDefault()
            caixa.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="[overflow-wrap:anywhere]">
              {desfazer ? `Desfazer o pagamento de ${nome}?` : `${nome} pagou a parte?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {desfazer
                ? `A confirmação de ${formatarDataHora(pagoEmAoAbrir)} será apagada e o pagamento volta a ficar pendente.`
                : `Confirme só se você já recebeu ${formatarBRL(valorCentavos)}. O momento desta confirmação fica registrado, junto com o dia do pagamento.`}{' '}
              O botão libera em {SEGUNDOS_ESPERA} segundos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!desfazer && (
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-data`}>Detalhar data (opcional)</Label>
              <Input
                ref={campoData}
                id={`${id}-data`}
                type="date"
                className="dark:[color-scheme:dark]" // ícone do calendário visível no escuro
                min={dataAposta}
                max={hojeIso()}
                disabled={marcar.isPending}
                aria-invalid={erroData !== null}
                aria-describedby={`${id}-ajuda${erroData ? ` ${id}-erro` : ''}`}
                onChange={() => setErroData(null)}
              />
              <p id={`${id}-ajuda`} className="text-xs text-muted-foreground">
                Em branco, vale o dia da aposta ({formatarData(dataAposta)}).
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
              // Após o sucesso, sem 2ª chamada enquanto o diálogo fecha.
              executando={marcar.isPending || marcar.isSuccess}
              onConfirmar={confirmar}
            />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
