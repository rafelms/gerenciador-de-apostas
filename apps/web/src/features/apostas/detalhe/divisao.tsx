import { formatarBRL, partesDaDivisao } from '@shared/dinheiro.ts'
import { dividirPremio } from '@shared/premio.ts'
import { CheckCircle2 } from 'lucide-react'
import { useId, useState } from 'react'

import { useOnline } from '@/components/aviso-offline'
import { MoneyText } from '@/components/money-text'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import type { ConcursoDaAposta } from '@/features/conferencia/api'
import { formatarData, formatarDataHora } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import type { ApostaCompleta } from '../api'
import { DialogoPagamento, ID_TITULO_DIVISAO, useDialogoPagamento } from './dialogo-pagamento'

/** Caixa de 20 px com área de toque de 44 px. */
const classeCaixa = "relative size-5 after:absolute after:-inset-3 after:content-['']"

/** Pendente: caixa para selecionar. Pago: ícone, datas e "Desfazer" (a caixa nunca é status). */
function Pessoa({
  pessoa,
  dataAposta,
  marcada,
  online,
  onMarcar,
  onDesfazer,
}: {
  pessoa: { nome: string; pagoEm: string | null; dataPagamento: string | null }
  dataAposta: string
  marcada: boolean
  online: boolean
  onMarcar: (marcada: boolean) => void
  onDesfazer: () => void
}) {
  const id = useId()
  const { nome, pagoEm } = pessoa
  if (!pagoEm) {
    return (
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={id}
          checked={marcada}
          onCheckedChange={(v) => onMarcar(v === true)}
          disabled={!online}
          aria-describedby={`${id}-estado`}
          className={classeCaixa}
        />
        <div className="min-w-0">
          <label
            htmlFor={id}
            className="block cursor-pointer py-1 font-medium [overflow-wrap:anywhere]"
          >
            {nome}
          </label>
          <p id={`${id}-estado`} className="text-xs text-muted-foreground">
            Pagamento pendente
          </p>
        </div>
      </div>
    )
  }
  return (
    <div className="flex min-h-11 items-start gap-3 py-1">
      <CheckCircle2 className="size-5 shrink-0 text-lucro" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-medium [overflow-wrap:anywhere]">{nome}</p>
        <div className="text-xs text-muted-foreground">
          <p>Pago em {formatarData(pessoa.dataPagamento ?? dataAposta)}</p>
          <p>Confirmado em {formatarDataHora(pagoEm)}</p>
        </div>
        <button
          type="button"
          onClick={onDesfazer}
          disabled={!online}
          aria-label={`Desfazer pagamento de ${nome}`}
          className="-mb-2 inline-flex min-h-11 items-center rounded-md text-xs font-medium underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
        >
          Desfazer
        </button>
      </div>
    </div>
  )
}

/** Quem divide a aposta, com a parte de cada um e a confirmação de quem já pagou. */
export function Divisao({
  aposta,
  concurso,
}: {
  aposta: ApostaCompleta
  concurso: ConcursoDaAposta | undefined
}) {
  const online = useOnline()
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set())
  const pagamento = useDialogoPagamento()
  const participantes = aposta.participantes.map((p) => ({
    id: p.id,
    nome: p.nome,
    peso: Number(p.peso),
    ehUsuario: p.eh_usuario,
    contribuicaoCentavos: p.contribuicao_centavos,
    pagoEm: p.pago_em,
    dataPagamento: p.data_pagamento,
  }))
  const soma = participantes.reduce((a, p) => a + p.peso, 0)
  // Peso e percentual só ajudam quando as partes são diferentes.
  const pesosIguais = new Set(participantes.map((p) => p.peso)).size === 1
  const partes = partesDaDivisao(aposta.valor_pago_centavos, participantes)

  // Prêmio do concurso selecionado, dividido pelos pesos (seção 9.6). O líquido gravado
  // (premio_divisoes) é o oficial; bruto e IR proporcionais são calculados para exibir.
  const premio = concurso?.premio ?? null
  const linhasPremio = premio
    ? dividirPremio(
        { bruto: premio.bruto_usuario_centavos, liquido: premio.liquido_usuario_centavos },
        participantes,
      )
    : []
  const liquidoGravado = (id: string) =>
    premio?.premio_divisoes.find((d) => d.participante_id === id)?.liquido_centavos
  // Com prêmio não cabe tudo no celular: o gasto vai para baixo do líquido.
  const ocultaNoCelular = premio && 'hidden sm:table-cell'

  const pessoas = participantes.flatMap((p, i) =>
    p.ehUsuario ? [] : [{ ...p, valorCentavos: partes[i] ?? 0 }],
  )
  const pendentes = pessoas.filter((p) => !p.pagoEm)
  const selecionadas = pendentes.filter((p) => marcadas.has(p.id))
  const totalSelecionado = selecionadas.reduce((s, p) => s + p.valorCentavos, 0)

  function marcar(ids: string[], marcada: boolean) {
    setMarcadas((atual) => {
      const novo = new Set(atual)
      for (const id of ids)
        if (marcada) novo.add(id)
        else novo.delete(id)
      return novo
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 id={ID_TITULO_DIVISAO} tabIndex={-1} className="outline-none">
            Divisão{premio ? ` · prêmio do concurso ${concurso!.numero}` : ''}
          </h2>
        </CardTitle>
        <p className="text-sm text-muted-foreground tabular-nums">
          {pessoas.length - pendentes.length} de {pessoas.length}{' '}
          {pessoas.length === 1 ? 'pessoa pagou' : 'pessoas pagaram'}
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">
              Divisão do valor pago{premio ? ' e do prêmio' : ''} entre os participantes
            </caption>
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th scope="col" className="py-2 font-medium">
                  <span className="flex items-center gap-3">
                    {pendentes.length > 0 && (
                      <Checkbox
                        checked={
                          selecionadas.length === pendentes.length ||
                          (selecionadas.length > 0 && 'indeterminate')
                        }
                        onCheckedChange={(v) =>
                          marcar(
                            pendentes.map((p) => p.id),
                            v === true,
                          )
                        }
                        disabled={!online}
                        aria-label="Selecionar todas as pessoas pendentes"
                        className={classeCaixa}
                      />
                    )}
                    Participante
                  </span>
                </th>
                {!pesosIguais && (
                  <>
                    <th
                      scope="col"
                      className="hidden py-2 pl-3 text-right font-medium sm:table-cell"
                    >
                      Peso
                    </th>
                    <th
                      scope="col"
                      className={cn('py-2 pl-3 text-right font-medium', ocultaNoCelular)}
                    >
                      %
                    </th>
                  </>
                )}
                <th scope="col" className={cn('py-2 pl-3 text-right font-medium', ocultaNoCelular)}>
                  Gasto
                </th>
                {premio && (
                  <>
                    <th
                      scope="col"
                      className="hidden py-2 pl-3 text-right font-medium sm:table-cell"
                    >
                      Bruto
                    </th>
                    <th
                      scope="col"
                      className="hidden py-2 pl-3 text-right font-medium sm:table-cell"
                    >
                      IR
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">
                      Líquido
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {participantes.map((p, i) => (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="py-2">
                    {p.ehUsuario ? (
                      <span className="[overflow-wrap:anywhere]">
                        {p.nome}
                        <span className="text-muted-foreground"> (você)</span>
                      </span>
                    ) : (
                      <Pessoa
                        pessoa={p}
                        dataAposta={aposta.data_aposta}
                        marcada={marcadas.has(p.id)}
                        online={online}
                        onMarcar={(v) => marcar([p.id], v)}
                        onDesfazer={() =>
                          pagamento.abrir('desfazer', [{ ...p, valorCentavos: partes[i] ?? 0 }])
                        }
                      />
                    )}
                  </td>
                  {!pesosIguais && (
                    <>
                      <td className="hidden py-2 pl-3 text-right tabular-nums sm:table-cell">
                        {p.peso.toLocaleString('pt-BR')}
                      </td>
                      <td className={cn('py-2 pl-3 text-right tabular-nums', ocultaNoCelular)}>
                        {((p.peso / soma) * 100).toLocaleString('pt-BR', {
                          maximumFractionDigits: 1,
                        })}
                        %
                      </td>
                    </>
                  )}
                  <td className={cn('py-2 pl-3 text-right', ocultaNoCelular)}>
                    <MoneyText centavos={partes[i] ?? 0} />
                  </td>
                  {premio && (
                    <>
                      <td className="hidden py-2 pl-3 text-right sm:table-cell">
                        <MoneyText centavos={linhasPremio[i]?.bruto ?? 0} />
                      </td>
                      <td className="hidden py-2 pl-3 text-right sm:table-cell">
                        <MoneyText centavos={linhasPremio[i]?.ir ?? 0} />
                      </td>
                      <td className="py-2 pl-3 text-right font-semibold">
                        <MoneyText
                          centavos={liquidoGravado(p.id) ?? linhasPremio[i]?.liquido ?? 0}
                        />
                        <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                          Gasto <MoneyText centavos={partes[i] ?? 0} />
                        </span>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pendentes.length > 0 && (
          <div
            role="group"
            aria-label="Confirmar pagamentos"
            className={cn(
              'mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl',
              // Lista comprida: com alguém marcado, a ação fica à vista (acima da barra do celular).
              selecionadas.length > 0 &&
                'sticky bottom-(--base-fixa) z-10 border bg-card p-3 shadow-card',
            )}
          >
            <p className="text-sm tabular-nums" aria-live="polite">
              {selecionadas.length === 0 ? (
                <span className="text-muted-foreground">Marque quem já pagou.</span>
              ) : (
                <>
                  <strong className="font-semibold">
                    {selecionadas.length === 1
                      ? '1 selecionada'
                      : `${selecionadas.length} selecionadas`}
                  </strong>{' '}
                  · {formatarBRL(totalSelecionado)}
                </>
              )}
            </p>
            {selecionadas.length > 0 && (
              <Button
                className="grow sm:grow-0"
                disabled={!online}
                onClick={() => pagamento.abrir('confirmar', selecionadas)}
              >
                Confirmar pagamento
              </Button>
            )}
          </div>
        )}
      </CardContent>
      <DialogoPagamento
        {...pagamento.props}
        apostaId={aposta.id}
        dataAposta={aposta.data_aposta}
        onSalvo={(ids) => marcar(ids, false)}
      />
    </Card>
  )
}
