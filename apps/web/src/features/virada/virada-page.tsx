import { formatarBRL } from '@shared/dinheiro.ts'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, PartyPopper, Plus, RefreshCw, Target, Ticket } from 'lucide-react'
import { Link } from 'react-router'

import { CabecalhoPagina } from '@/components/cabecalho-pagina'
import { EmptyState } from '@/components/empty-state'
import { KpiCard } from '@/components/kpi-card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ApostaCard } from '@/features/apostas/aposta-card'
import { formatarData, hojeIso } from '@/lib/formatadores'
import { chaves } from '@/lib/query-keys'
import { cn } from '@/lib/utils'
import { apostasDaVirada, resultadoDaVirada } from './api'
import { ConferirNaHora } from './conferir-na-hora'
import { FaltaReceber } from './falta-receber'
import { chanceDeSena, dezenasCobertas, faltaReceber, textoContagem, VIRADA } from './virada'

const filtro = `modalidade=${VIRADA.modalidadeSlug}&concurso=${VIRADA.concurso}`
const linkLista = `/apostas?${filtro}`
const linkNova = `/apostas/nova?${filtro}`

/** Aba temporária da Mega da Virada: os jogos registrados, quem falta pagar e a conferência. */
export function ViradaPage() {
  const registradas = useQuery({ queryKey: chaves.viradaApostas, queryFn: apostasDaVirada })
  const resultado = useQuery({ queryKey: chaves.viradaResultado, queryFn: resultadoDaVirada })

  const apostas = registradas.data?.apostas ?? []
  const gasto = apostas.reduce((s, a) => s + (a.gasto_usuario_centavos ?? 0), 0)
  const qtdJogos = apostas.reduce((s, a) => s + (a.qtd_jogos ?? 0), 0)

  // Aposta cancelada continua na lista, mas não concorre nem tem valor a receber.
  const validas = apostas.flatMap((a) =>
    a.id && a.status !== 'cancelada'
      ? [{ id: a.id, valorPagoCentavos: a.valor_pago_centavos ?? 0 }]
      : [],
  )
  const idsValidos = new Set(validas.map((a) => a.id))
  const jogos = (registradas.data?.jogos ?? []).filter((j) => idsValidos.has(j.apostaId))
  const chance = chanceDeSena(jogos.map((j) => j.dezenas.length))
  const devedores = faltaReceber(validas, registradas.data?.participantes ?? [])
  const datas = Object.fromEntries(apostas.map((a) => [a.id, a.data_aposta ?? '']))

  return (
    <>
      <CabecalhoPagina
        titulo="Mega da Virada"
        descricao={`Mega-Sena, concurso ${VIRADA.concurso} · sorteio em ${formatarData(VIRADA.data)}`}
        acoes={
          <Button asChild className="min-h-11">
            <Link to={linkNova}>
              <Plus aria-hidden="true" /> Nova aposta
            </Link>
          </Button>
        }
      />

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          titulo="Prêmio estimado"
          icone={PartyPopper}
          valor={VIRADA.premio}
          detalhe="Estimativa divulgada pela CAIXA"
          destaque
          className="col-span-2 lg:col-span-1"
        />
        <KpiCard
          titulo="Sorteio"
          icone={CalendarClock}
          valor={formatarData(VIRADA.data)}
          detalhe={textoContagem(hojeIso())}
        />
        <KpiCard
          titulo="Seus jogos"
          icone={Ticket}
          valor={registradas.data ? jogos.length : '—'}
          detalhe={
            jogos.length > 0
              ? `Cobrem ${dezenasCobertas(jogos)} das 60 dezenas`
              : 'Nenhum jogo registrado'
          }
        />
        <KpiCard
          titulo="Chance de sena"
          icone={Target}
          valor={
            chance.umEm ? (
              <span className="text-2xl">1 em {chance.umEm.toLocaleString('pt-BR')}</span>
            ) : (
              '—'
            )
          }
          detalhe="Somando os jogos registrados"
          className="col-span-2 lg:col-span-1"
        />
      </div>

      <div className={cn('grid gap-8 lg:items-start', jogos.length > 0 && 'lg:grid-cols-2')}>
        {jogos.length > 0 && (
          <div className="grid min-w-0 gap-8">
            {devedores.length > 0 && <FaltaReceber devedores={devedores} datas={datas} />}
            <ConferirNaHora jogos={jogos} datas={datas} resultado={resultado.data ?? null} />
          </div>
        )}

        <section aria-labelledby="titulo-registradas" className="grid gap-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="titulo-registradas" className="text-xl font-medium">
                Registradas no app
              </h2>
              <p className="text-sm text-muted-foreground">
                {apostas.length === 0
                  ? `Apostas da Mega-Sena que valem para o concurso ${VIRADA.concurso}.`
                  : `${apostas.length} ${apostas.length === 1 ? 'aposta' : 'apostas'}, ${qtdJogos} ${qtdJogos === 1 ? 'jogo' : 'jogos'} · sua parte: ${formatarBRL(gasto)}`}
              </p>
            </div>
            {apostas.length > 0 && (
              <Button asChild variant="outline" size="sm" className="min-h-11">
                <Link to={linkLista}>Ver na lista</Link>
              </Button>
            )}
          </div>

          {registradas.isPending && <Skeleton className="h-32 w-full rounded-2xl" />}
          {registradas.isError && (
            <EmptyState
              icone={RefreshCw}
              titulo="Não foi possível carregar as apostas"
              acao={
                <Button variant="outline" onClick={() => void registradas.refetch()}>
                  Tentar de novo
                </Button>
              }
            />
          )}
          {registradas.data && apostas.length === 0 && (
            <EmptyState
              icone={Ticket}
              titulo="Nenhuma aposta registrada ainda"
              descricao={`Ao registrar uma aposta da Mega-Sena no concurso ${VIRADA.concurso}, ela aparece aqui.`}
              acao={
                <Button asChild className="min-h-11">
                  <Link to={linkNova}>
                    <Plus aria-hidden="true" /> Registrar aposta
                  </Link>
                </Button>
              }
            />
          )}
          {apostas.length > 0 && (
            <div className="grid gap-3">
              {apostas.map((a) => (
                <ApostaCard key={a.id} aposta={a} />
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
