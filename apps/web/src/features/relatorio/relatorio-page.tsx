import { useQuery } from '@tanstack/react-query'
import { Check, Clock, FileText, RefreshCw, Share2, Ticket } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { BotaoCopiar } from '@/components/botao-copiar'
import { Campo } from '@/components/campo'
import { CabecalhoPagina } from '@/components/cabecalho-pagina'
import { EmptyState } from '@/components/empty-state'
import { SelectNativo } from '@/components/select-nativo'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { rotuloConcursos, textoDaAposta } from '@/features/apostas/texto-copia'
import { formatarData, hojeIso } from '@/lib/formatadores'
import { chaves } from '@/lib/query-keys'
import { apostasDoRelatorio } from './api'
import {
  agruparPorDia,
  alternarDia,
  diasAtras,
  DIVISOES,
  estadoDoDia,
  filtrarDivisao,
  paraCopiar,
  rotuloDoTipo,
  soMarcadas,
  textoDoRelatorio,
  type ApostaRelatorio,
  type DiaRelatorio,
  type FiltroDivisao,
  type OpcoesRelatorio,
} from './relatorio'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const rotulosDivisao: Record<FiltroDivisao, string> = {
  todas: 'Todas',
  divididas: 'Divididas',
  'nao-divididas': 'Não divididas',
}

/** "Gerar PDF" é a impressão do navegador ("Salvar como PDF"); o título vira o nome do arquivo. */
function imprimir() {
  const tituloAntes = document.title
  document.title = `apostas-${hojeIso()}`
  window.addEventListener('afterprint', () => (document.title = tituloAntes), { once: true })
  window.print()
}

export function RelatorioPage() {
  const [params, setParams] = useSearchParams()
  const hoje = hojeIso()
  const de = DATA.test(params.get('de') ?? '') ? params.get('de')! : diasAtras(hoje, 30)
  const ate = DATA.test(params.get('ate') ?? '') ? params.get('ate')! : hoje
  const divisaoParam = params.get('divisao')
  const divisao = DIVISOES.find((d) => d === divisaoParam) ?? 'todas'
  const periodoValido = de <= ate

  const [desmarcadas, setDesmarcadas] = useState<ReadonlySet<string>>(new Set())
  const [opcoes, setOpcoes] = useState<OpcoesRelatorio>({
    incluirNomes: false,
    incluirPagamento: false,
  })

  const consulta = useQuery({
    queryKey: chaves.relatorio(de, ate),
    queryFn: () => apostasDoRelatorio(de, ate),
    enabled: periodoValido,
  })

  const dias = useMemo(
    () => agruparPorDia(filtrarDivisao(consulta.data ?? [], divisao)),
    [consulta.data, divisao],
  )
  const marcados = useMemo(() => soMarcadas(dias, desmarcadas), [dias, desmarcadas])
  const qtdMarcadas = marcados.reduce((n, d) => n + d.apostas.length, 0)
  const qtdTotal = dias.reduce((n, d) => n + d.apostas.length, 0)
  const podeCompartilhar = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  function mudarParametro(nome: string, valor: string | undefined) {
    const novo = new URLSearchParams(params)
    if (valor) novo.set(nome, valor)
    else novo.delete(nome)
    setParams(novo, { replace: true })
  }

  const texto = () => textoDoRelatorio(marcados, opcoes)

  async function compartilhar() {
    try {
      await navigator.share({ text: texto() })
    } catch (e) {
      // Fechar a folha de compartilhamento não é erro.
      if (e instanceof DOMException && e.name === 'AbortError') return
      toast.error('Não foi possível compartilhar.')
    }
  }

  function alternarAposta(id: string, marcar: boolean) {
    const novo = new Set(desmarcadas)
    if (marcar) novo.delete(id)
    else novo.add(id)
    setDesmarcadas(novo)
  }

  return (
    <>
      <div id="relatorio-tela" className="print:hidden">
        <CabecalhoPagina
          titulo="Relatório"
          descricao="Escolha as apostas e envie os números ao grupo, em texto ou em PDF."
        />

        <div className="grid max-w-3xl gap-4">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Período</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <Campo label="De">
                <Input
                  type="date"
                  value={de}
                  onChange={(e) => mudarParametro('de', e.target.value || undefined)}
                />
              </Campo>
              <Campo
                label="Até"
                erro={periodoValido ? undefined : 'A data final não pode ser antes da inicial.'}
              >
                <Input
                  type="date"
                  value={ate}
                  onChange={(e) => mudarParametro('ate', e.target.value || undefined)}
                />
              </Campo>
              <Campo label="Divisão">
                <SelectNativo
                  value={divisao}
                  onChange={(e) =>
                    mudarParametro(
                      'divisao',
                      e.target.value === 'todas' ? undefined : e.target.value,
                    )
                  }
                >
                  {DIVISOES.map((d) => (
                    <option key={d} value={d}>
                      {rotulosDivisao[d]}
                    </option>
                  ))}
                </SelectNativo>
              </Campo>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>O que enviar</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <OpcoesDoEnvio opcoes={opcoes} onChange={setOpcoes} />
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {qtdMarcadas === 0
                  ? 'Nenhuma aposta marcada.'
                  : `${qtdMarcadas} ${qtdMarcadas === 1 ? 'aposta marcada' : 'apostas marcadas'} em ${marcados.length} ${marcados.length === 1 ? 'dia' : 'dias'}.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <BotaoCopiar
                  variant="default"
                  size="default"
                  texto="Copiar texto"
                  mensagemSucesso="Texto copiado."
                  disabled={qtdMarcadas === 0}
                  obterTexto={texto}
                />
                {podeCompartilhar && (
                  <Button
                    variant="outline"
                    disabled={qtdMarcadas === 0}
                    onClick={() => void compartilhar()}
                  >
                    <Share2 aria-hidden="true" />
                    Compartilhar
                  </Button>
                )}
                <Button variant="outline" disabled={qtdMarcadas === 0} onClick={imprimir}>
                  <FileText aria-hidden="true" />
                  Gerar PDF
                </Button>
              </div>
            </CardContent>
          </Card>

          {consulta.isPending && periodoValido && (
            <div className="grid gap-3" aria-busy="true">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          )}
          {consulta.isError && (
            <EmptyState
              icone={RefreshCw}
              titulo="Não foi possível carregar as apostas"
              acao={
                <Button variant="outline" onClick={() => void consulta.refetch()}>
                  Tentar de novo
                </Button>
              }
            />
          )}
          {consulta.isSuccess && qtdTotal === 0 && (
            <EmptyState
              icone={Ticket}
              titulo="Nenhuma aposta nesse período"
              descricao="Mude as datas ou a divisão para ver outras apostas."
            />
          )}
          {consulta.isSuccess &&
            dias.map((d) => (
              <DiaDoRelatorio
                key={d.dia}
                dia={d}
                desmarcadas={desmarcadas}
                onDia={(marcar) => setDesmarcadas(alternarDia(d, desmarcadas, marcar))}
                onAposta={alternarAposta}
              />
            ))}
        </div>
      </div>

      <VersaoImpressa dias={marcados} opcoes={opcoes} />
    </>
  )
}

function OpcoesDoEnvio({
  opcoes,
  onChange,
}: {
  opcoes: OpcoesRelatorio
  onChange: (o: OpcoesRelatorio) => void
}) {
  const idNomes = useId()
  const idPagou = useId()
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-sm font-medium">No que for enviado</legend>
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={idNomes}
          className="size-5"
          checked={opcoes.incluirNomes}
          onCheckedChange={(v) =>
            // Sem nomes não há quem pagou: desligar um desliga o outro.
            onChange({
              incluirNomes: v === true,
              incluirPagamento: v === true && opcoes.incluirPagamento,
            })
          }
        />
        <Label htmlFor={idNomes}>Incluir nomes</Label>
      </div>
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={idPagou}
          className="size-5"
          checked={opcoes.incluirPagamento}
          disabled={!opcoes.incluirNomes}
          onCheckedChange={(v) => onChange({ ...opcoes, incluirPagamento: v === true })}
        />
        <Label htmlFor={idPagou}>Incluir quem pagou</Label>
      </div>
    </fieldset>
  )
}

function DiaDoRelatorio({
  dia,
  desmarcadas,
  onDia,
  onAposta,
}: {
  dia: DiaRelatorio
  desmarcadas: ReadonlySet<string>
  onDia: (marcar: boolean) => void
  onAposta: (id: string, marcar: boolean) => void
}) {
  const estado = estadoDoDia(dia, desmarcadas)
  const data = formatarData(dia.dia)
  return (
    <section aria-label={`Apostas de ${data}`} className="rounded-2xl bg-card p-4">
      <div className="flex items-center gap-3 border-b pb-3">
        <Checkbox
          className="relative size-5 after:absolute after:-inset-3 after:content-['']"
          checked={estado}
          onCheckedChange={(v) => onDia(v === true)}
          aria-label={`Marcar o dia ${data}`}
        />
        <h2 className="text-base font-medium">{data}</h2>
      </div>
      <ul className="divide-y">
        {dia.apostas.map((a, i) => (
          <ApostaDoRelatorio
            key={a.id}
            aposta={a}
            posicao={i + 1}
            marcada={!desmarcadas.has(a.id)}
            onChange={(marcar) => onAposta(a.id, marcar)}
          />
        ))}
      </ul>
    </section>
  )
}

function ApostaDoRelatorio({
  aposta: a,
  posicao,
  marcada,
  onChange,
}: {
  aposta: ApostaRelatorio
  /** Posição no dia: apostas iguais precisam de rótulos diferentes. */
  posicao: number
  marcada: boolean
  onChange: (marcar: boolean) => void
}) {
  return (
    <li className="flex gap-3 py-3">
      <Checkbox
        className="relative mt-0.5 size-5 after:absolute after:-inset-3 after:content-['']"
        checked={marcada}
        onCheckedChange={(v) => onChange(v === true)}
        aria-label={`Incluir aposta ${posicao}, ${a.modalidadeNome}, ${rotuloConcursos(a)}`}
      />
      <div className="grid min-w-0 gap-1.5">
        <p className="font-medium">
          {a.modalidadeNome}
          <span className="font-normal text-muted-foreground">
            {' · '}
            {rotuloConcursos(a)}
            {' · '}
            {rotuloDoTipo(a)}
          </span>
        </p>
        <ul className="grid gap-0.5 text-sm tabular-nums" aria-label="Jogos">
          {a.jogos.map((j, i) => (
            <li key={i} className="break-words">
              Jogo {i + 1}: {j.map((d) => d.toString().padStart(2, '0')).join(' ')}
            </li>
          ))}
        </ul>
        {a.participantes.length > 0 && (
          <ul className="mt-1 grid gap-0.5 text-sm" aria-label="Divisão">
            {a.participantes.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-2">
                <span>{p.nome}</span>
                {!p.ehUsuario &&
                  (p.pagoEm ? (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Check className="size-3.5" aria-hidden="true" />
                      pagou em {formatarData(p.dataPagamento ?? a.dia)}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="size-3.5" aria-hidden="true" />
                      pendente
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

/**
 * O que a impressão (PDF) mostra: só as apostas marcadas, montadas pelas mesmas regras do
 * texto e com as mesmas opções. Fica fora da tela (`hidden`), então nome e pagamento que não
 * foram pedidos nem existem no DOM. As cores são fixas (claro) em `index.css`.
 */
function VersaoImpressa({ dias, opcoes }: { dias: DiaRelatorio[]; opcoes: OpcoesRelatorio }) {
  return (
    <div id="relatorio-impresso" className="relatorio-impresso hidden print:block">
      {dias.map((d) => (
        <section key={d.dia}>
          <h2>Apostas de {formatarData(d.dia)}</h2>
          {d.apostas.map((a) => (
            <div key={a.id} className="aposta">
              {textoDaAposta(paraCopiar(a, opcoes))
                .split('\n')
                .map((linha, i) => (
                  <p key={i} className={i === 0 ? 'titulo' : undefined}>
                    {linha}
                  </p>
                ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
