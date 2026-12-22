import { formatarBRL } from '@shared/dinheiro.ts'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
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
import { formatarDataHora } from '@/lib/formatadores'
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

/** Nome da pessoa na divisão, com a marca de pagamento confirmado e a data. */
export function PagamentoParticipante({
  apostaId,
  participante,
  valorCentavos,
}: {
  apostaId: string
  participante: { id: string; nome: string; pagoEm: string | null }
  valorCentavos: number
}) {
  const id = useId()
  const online = useOnline()
  const queryClient = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const { nome } = participante
  // O cache offline de versões antigas não tem a data (undefined): conta como pendente.
  const pagoEm = participante.pagoEm ?? null
  const pago = pagoEm !== null

  const marcar = useMutation({
    mutationFn: () => marcarPagamento(participante.id, !pago),
    onSuccess: async () => {
      // Espera a releitura: o diálogo fecha já com a marca e a data na tela.
      await queryClient.invalidateQueries({ queryKey: chaves.aposta(apostaId) })
      setAberto(false)
      toast.success(pago ? 'Confirmação desfeita.' : `Pagamento de ${nome} confirmado.`)
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <>
      <div className="flex min-h-11 items-center gap-2">
        <Checkbox
          id={id}
          checked={pago}
          onCheckedChange={() => setAberto(true)}
          disabled={!online}
          aria-describedby={`${id}-estado`}
          className="size-5"
        />
        <div className="min-w-0">
          <label htmlFor={id} className="block cursor-pointer py-1 font-medium break-words">
            {nome}
          </label>
          <p id={`${id}-estado`} className="text-xs text-muted-foreground">
            {pago ? `Pago em ${formatarDataHora(pagoEm)}` : 'Pagamento pendente'}
          </p>
        </div>
      </div>

      <AlertDialog open={aberto} onOpenChange={(v) => !marcar.isPending && setAberto(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {pago ? `Desfazer o pagamento de ${nome}?` : `${nome} pagou a parte?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pago
                ? `A confirmação de ${formatarDataHora(pagoEm)} será apagada e o pagamento volta a ficar pendente.`
                : `Confirme só se você já recebeu ${formatarBRL(valorCentavos)}. A data de hoje fica registrada.`}{' '}
              O botão libera em {SEGUNDOS_ESPERA} segundos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={marcar.isPending}>Cancelar</AlertDialogCancel>
            <BotaoComEspera
              texto={pago ? 'Desfazer' : 'Confirmar'}
              executando={marcar.isPending}
              onConfirmar={() => marcar.mutate()}
            />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
