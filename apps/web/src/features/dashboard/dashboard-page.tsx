import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus, RefreshCw, Ticket } from 'lucide-react'
import { lazy, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { CabecalhoPagina } from '@/components/cabecalho-pagina'
import { Campo } from '@/components/campo'
import { EmptyState } from '@/components/empty-state'
import { ModalidadeChip } from '@/components/modalidade-chip'
import { MoneyText } from '@/components/money-text'
import { SelectNativo } from '@/components/select-nativo'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/auth-provider'
import { ApostaLinha, ListaApostas } from '@/features/apostas/aposta-card'
import { rotuloMes } from '@/features/calendario/calendario'
import { useModalidades } from '@/features/modalidades/use-modalidades'
import { ResumoOrcamento } from '@/features/orcamento/barra-orcamento'
import { hojeIso } from '@/lib/formatadores'
import { chaves } from '@/lib/query-keys'
import {
  filtrosDashboardDaUrl,
  filtrosDashboardParaUrl,
  intervaloDoPeriodo,
  mesesParaEscolher,
  mesVizinho,
  PERIODOS,
  rotulosPeriodo,
  serieMensal,
  type FiltrosDashboard,
} from './periodo'
import { calcularTotais, carregarDashboard, ultimasApostas, type DadosDashboard } from './resumo'
import { linhasPorModalidade, linhasPorTipo, porcentagem } from './linhas'
import { CartaoGrafico, Destaques, Legenda, ProximosSorteios, TabelaRoi } from './secoes'
import { SERIES_MENSAL } from './series'

const graficos = () => import('./graficos')
const GraficoMensal = lazy(async () => ({ default: (await graficos()).GraficoMensal }))
const GraficoAcertos = lazy(async () => ({ default: (await graficos()).GraficoAcertos }))

/** Dashboard (seção 11.7): indicadores, gráficos e destaques do período escolhido. */
export function DashboardPage() {
  const { perfil } = useAuth()
  const [params, setParams] = useSearchParams()
  const filtros = filtrosDashboardDaUrl(params)
  const hoje = hojeIso()
  const intervalo = intervaloDoPeriodo(filtros, hoje)
  // O card de orçamento segue o mês escolhido; nos outros períodos, o mês atual.
  const mesOrcamento =
    filtros.periodo === 'escolher' ? intervalo.inicio!.slice(0, 7) : hoje.slice(0, 7)
  const { data: modalidades } = useModalidades()
  const modalidade = modalidades?.find((m) => m.slug === filtros.modalidade)

  const dados = useQuery({
    queryKey: chaves.dashboard(intervalo.inicio, intervalo.fim, modalidade?.id ?? null),
    queryFn: () => carregarDashboard(intervalo.inicio, intervalo.fim, modalidade?.id),
    // Com filtro de modalidade, espera o catálogo para saber o id.
    enabled: !filtros.modalidade || !!modalidades,
    placeholderData: keepPreviousData,
  })
  const ultimas = useQuery({
    queryKey: [...chaves.apostas, 'ultimas'],
    queryFn: () => ultimasApostas(5),
  })

  function mudar(f: Partial<FiltrosDashboard>) {
    setParams(filtrosDashboardParaUrl({ ...filtros, ...f }), { replace: true })
  }

  const primeiroNome = perfil?.nome.split(' ')[0]
  const totais = dados.data && calcularTotais(dados.data.totais)
  const linkLista = `/apostas?${new URLSearchParams({
    ...(intervalo.inicio && { de: intervalo.inicio }),
    ...(intervalo.fim && { ate: intervalo.fim }),
    ...(filtros.modalidade && { modalidade: filtros.modalidade }),
  })}`

  return (
    <>
      <CabecalhoPagina
        titulo={primeiroNome ? `Olá, ${primeiroNome}` : 'Início'}
        descricao={`Resumo de ${intervalo.rotulo}${modalidade ? ` · ${modalidade.nome}` : ''}`}
        acoes={
          <Button asChild className="hidden lg:inline-flex">
            <Link to="/apostas/nova">
              <Plus aria-hidden="true" /> Nova aposta
            </Link>
          </Button>
        }
      />

      <div
        className="mb-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end lg:mb-8"
        role="group"
        aria-label="Filtros do resumo"
      >
        <Campo label="Período" className="sm:w-48">
          <SelectNativo
            value={filtros.periodo}
            onChange={(e) => {
              const periodo = e.target.value as FiltrosDashboard['periodo']
              // Ao escolher um mês, começa no mês atual.
              mudar({ periodo, ...(periodo === 'escolher' && { mes: hoje.slice(0, 7) }) })
            }}
          >
            {PERIODOS.map((p) => (
              <option key={p} value={p}>
                {rotulosPeriodo[p]}
              </option>
            ))}
          </SelectNativo>
        </Campo>
        <Campo label="Modalidade" className="sm:w-48">
          <SelectNativo
            value={filtros.modalidade ?? ''}
            onChange={(e) => mudar({ modalidade: e.target.value || undefined })}
          >
            <option value="">Todas</option>
            {modalidades?.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.nome}
              </option>
            ))}
          </SelectNativo>
        </Campo>
        {filtros.periodo === 'escolher' && (
          <SeletorMes
            mes={intervalo.inicio!.slice(0, 7)}
            rotulo={intervalo.rotulo}
            hoje={hoje}
            onMudar={(mes) => mudar({ mes })}
          />
        )}
        {filtros.periodo === 'personalizado' && (
          <>
            <Campo label="De" className="sm:w-44">
              <Input
                type="date"
                value={filtros.de ?? ''}
                onChange={(e) => mudar({ de: e.target.value || undefined })}
              />
            </Campo>
            <Campo label="Até" className="sm:w-44">
              <Input
                type="date"
                value={filtros.ate ?? ''}
                onChange={(e) => mudar({ ate: e.target.value || undefined })}
              />
            </Campo>
          </>
        )}
      </div>

      <section aria-labelledby="titulo-indicadores" className="mb-8" aria-busy={dados.isFetching}>
        <h2 id="titulo-indicadores" className="sr-only">
          Indicadores do período
        </h2>
        {dados.isPending && <Skeleton className="h-52 rounded-2xl" />}
        {dados.isError && (
          <EmptyState
            icone={RefreshCw}
            titulo="Não foi possível carregar o resumo"
            acao={
              <Button variant="outline" onClick={() => void dados.refetch()}>
                Tentar de novo
              </Button>
            }
          />
        )}
        {totais && (
          <Card className="gap-6 p-5 lg:p-6">
            <div className="grid gap-6">
              {/* O número principal, como num extrato; os que o explicam vêm na linha de baixo. */}
              <dl>
                <div data-indicador>
                  <dt className="text-sm text-muted-foreground">Saldo</dt>
                  <dd className="font-display text-5xl font-light tracking-tight sm:text-6xl">
                    <MoneyText centavos={totais.saldo} comSinal centavosSuaves />
                  </dd>
                </div>
              </dl>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-t pt-5 sm:grid-cols-5">
                <Numero titulo="Gasto">
                  <MoneyText centavos={totais.gasto} />
                </Numero>
                <Numero titulo="Recuperado">
                  <MoneyText centavos={totais.recuperado} />
                </Numero>
                <Numero titulo="ROI">{porcentagem(totais.roi, true)}</Numero>
                <Numero titulo="Apostas">{totais.qtdApostas.toLocaleString('pt-BR')}</Numero>
                <Numero titulo="Premiadas">{porcentagem(totais.taxaPremiadas)}</Numero>
              </dl>
            </div>
            {totais.qtdApostas > 0 && (
              <Link
                to={linkLista}
                className="-my-3 inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
              >
                Ver {totais.qtdApostas === 1 ? 'a aposta' : `as ${totais.qtdApostas} apostas`} do
                período
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </Card>
        )}
      </section>

      <div className="mb-10 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="titulo-ultimas" className="min-w-0">
          <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
            <h2 id="titulo-ultimas" className="text-lg font-medium">
              Últimas apostas
            </h2>
            {!!ultimas.data?.length && (
              <Button asChild variant="link" className="px-0 text-sm">
                <Link to="/apostas">Ver todas</Link>
              </Button>
            )}
          </div>
          {ultimas.isPending && <Skeleton className="h-36 w-full rounded-2xl" />}
          {ultimas.isError && (
            <EmptyState
              icone={RefreshCw}
              titulo="Não foi possível carregar as apostas"
              acao={
                <Button variant="outline" onClick={() => void ultimas.refetch()}>
                  Tentar de novo
                </Button>
              }
            />
          )}
          {ultimas.data?.length === 0 && (
            <EmptyState
              icone={Ticket}
              titulo="Nenhuma aposta ainda"
              descricao="Registre sua primeira aposta para acompanhar gastos e resultados."
              acao={
                <Button asChild>
                  <Link to="/apostas/nova">
                    <Plus aria-hidden="true" /> Nova aposta
                  </Link>
                </Button>
              }
            />
          )}
          {!!ultimas.data?.length && (
            <ListaApostas>
              {ultimas.data.map((a) => (
                <ApostaLinha key={a.id} aposta={a} />
              ))}
            </ListaApostas>
          )}
        </section>
        <div className="grid min-w-0 content-start gap-4 lg:pt-13">
          {dados.data && <ProximosSorteios dados={dados.data} hoje={hoje} />}
          <Card className="gap-3 p-5" role="region" aria-labelledby="titulo-orcamento">
            <div className="flex items-center justify-between gap-2">
              <h2 id="titulo-orcamento" className="text-lg font-medium first-letter:uppercase">
                Orçamento de {rotuloMes(mesOrcamento)}
              </h2>
              <Button asChild variant="link" className="h-auto px-0 text-sm">
                <Link to="/orcamento">Ajustar</Link>
              </Button>
            </div>
            <ResumoOrcamento mes={mesOrcamento} convite />
          </Card>
        </div>
      </div>

      {dados.data && totais && totais.qtdApostas > 0 && (
        <Graficos dados={dados.data} intervalo={intervalo} hoje={hoje} />
      )}
      {dados.data && totais?.qtdApostas === 0 && (
        <div>
          <EmptyState
            icone={Ticket}
            titulo="Nenhuma aposta neste período"
            descricao="Escolha outro período ou registre uma aposta."
          />
        </div>
      )}
    </>
  )
}

function Numero({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div data-indicador className="min-w-0">
      <dt className="text-sm text-muted-foreground">{titulo}</dt>
      <dd className="mt-0.5 font-display text-xl font-medium tabular-nums">{children}</dd>
    </div>
  )
}

function Graficos({
  dados,
  intervalo,
  hoje,
}: {
  dados: DadosDashboard
  intervalo: { inicio: string | null; fim: string | null }
  hoje: string
}) {
  const serie = useMemo(() => {
    const meses = serieMensal(dados.mensal, intervalo, hoje)
    // Começa no primeiro mês com movimento: "Este ano" não mostra meses zerados antes dele.
    const inicio = meses.findIndex((m) => m.gasto !== 0 || m.recuperado !== 0)
    return inicio > 0 ? meses.slice(inicio) : meses
  }, [dados, intervalo, hoje])
  const modalidades = useMemo(() => linhasPorModalidade(dados), [dados])
  const tipos = useMemo(() => linhasPorTipo(dados), [dados])

  return (
    <div className="mb-8 grid gap-4">
      {serie.length >= 2 && (
        <CartaoGrafico
          id="titulo-evolucao"
          titulo="Evolução mês a mês"
          legenda={<Legenda series={SERIES_MENSAL} />}
          grafico={<GraficoMensal serie={serie} />}
          tabela={
            <div
              className="-mx-4 overflow-x-auto px-4 focus-visible:outline-2 focus-visible:outline-ring"
              tabIndex={0}
              role="region"
              aria-label="Evolução mês a mês, role para os lados"
            >
              <table className="w-full min-w-[26rem] text-sm" aria-label="Evolução mês a mês">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Mês
                    </th>
                    {SERIES_MENSAL.map((s) => (
                      <th key={s.chave} scope="col" className="px-3 py-2 text-right font-medium">
                        {s.nome}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {serie.map((p) => (
                    <tr key={p.mes} className="border-b last:border-0">
                      <th scope="row" className="py-2 pr-3 text-left font-medium">
                        {p.rotulo}
                      </th>
                      <td className="px-3 py-2 text-right">
                        <MoneyText centavos={p.gasto} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MoneyText centavos={p.recuperado} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MoneyText centavos={p.saldoAcumulado} comSinal />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          }
        />
      )}

      <Card className="min-w-0 gap-3 p-5 lg:p-6" role="region" aria-labelledby="titulo-grupos">
        <h2 id="titulo-grupos" className="text-lg font-medium">
          Gasto e retorno
        </h2>
        <TabelaRoi rotulo="ROI por modalidade" coluna="Modalidade" linhas={modalidades} />
        <TabelaRoi rotulo="ROI por tipo" coluna="Tipo" linhas={tipos} />
      </Card>

      <DistribuicaoAcertos dados={dados} />
      <Destaques dados={dados} />
    </div>
  )
}

/** Quantos jogos fizeram cada número de acertos, uma modalidade por vez. */
function DistribuicaoAcertos({ dados }: { dados: DadosDashboard }) {
  const grupos = useMemo(() => {
    const porSlug = new Map<
      string,
      { nome: string; cor: string | null; max: number; qtd: Map<number, number> }
    >()
    for (const a of dados.acertos) {
      const g = porSlug.get(a.slug) ?? {
        nome: a.nome,
        cor: a.cor,
        max: a.max_acertos,
        qtd: new Map(),
      }
      g.qtd.set(a.acertos, a.qtd)
      porSlug.set(a.slug, g)
    }
    return [...porSlug.entries()].map(([slug, g]) => {
      // Do menor número de acertos visto até a faixa máxima, com zero onde não houve jogo.
      const menor = Math.min(...g.qtd.keys())
      const itens = Array.from({ length: g.max - menor + 1 }, (_, i) => ({
        acertos: menor + i,
        qtd: g.qtd.get(menor + i) ?? 0,
      }))
      return { slug, nome: g.nome, cor: g.cor, itens }
    })
  }, [dados])
  const [escolhida, setEscolhida] = useState<string>()
  const atual = grupos.find((g) => g.slug === escolhida) ?? grupos[0]
  if (!atual) return null

  return (
    <CartaoGrafico
      id="titulo-acertos"
      titulo="Distribuição de acertos"
      descricao={`Quantos jogos conferidos fizeram cada número de acertos na ${atual.nome}.`}
      legenda={
        grupos.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Modalidade do gráfico">
            {grupos.map((g) => (
              <ModalidadeChip
                key={g.slug}
                nome={g.nome}
                cor={g.cor ?? '#6A6F9E'}
                selecionado={g.slug === atual.slug}
                onClick={() => setEscolhida(g.slug)}
              />
            ))}
          </div>
        )
      }
      grafico={<GraficoAcertos itens={atual.itens} />}
      tabela={
        <table className="w-full text-sm" aria-label={`Acertos na ${atual.nome}`}>
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">
                Acertos
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Jogos
              </th>
            </tr>
          </thead>
          <tbody>
            {atual.itens.map((i) => (
              <tr key={i.acertos} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-medium tabular-nums">
                  {i.acertos}
                </th>
                <td className="py-2 pl-3 text-right tabular-nums">{i.qtd}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    />
  )
}

/** Mês do "escolher mês": setas para o anterior/próximo e a lista dos últimos 3 anos. */
function SeletorMes({
  mes,
  rotulo,
  hoje,
  onMudar,
}: {
  mes: string
  rotulo: string
  hoje: string
  onMudar: (mes: string) => void
}) {
  const meses = mesesParaEscolher(hoje)
  // Um mês mais antigo vindo da URL continua aparecendo na lista.
  const opcoes = meses.some((m) => m.valor === mes) ? meses : [...meses, { valor: mes, rotulo }]
  const atual = hoje.slice(0, 7)
  const maisAntigo = meses.at(-1)!.valor
  return (
    <div className="col-span-2 grid gap-2">
      <Label htmlFor="dashboard-mes">Mês</Label>
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Mês anterior"
          disabled={mes <= maisAntigo}
          onClick={() => onMudar(mesVizinho(mes, -1))}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1 sm:w-52 sm:flex-none">
          <SelectNativo id="dashboard-mes" value={mes} onChange={(e) => onMudar(e.target.value)}>
            {opcoes.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.rotulo}
              </option>
            ))}
          </SelectNativo>
        </div>
        <Button
          variant="outline"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Próximo mês"
          disabled={mes >= atual}
          onClick={() => onMudar(mesVizinho(mes, 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
