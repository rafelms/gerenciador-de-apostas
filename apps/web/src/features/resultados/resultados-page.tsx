import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Clock, RefreshCw, Ticket, Trophy } from 'lucide-react'
import { Link } from 'react-router'

import { BolaDezena } from '@/components/bola-dezena'
import { CabecalhoPagina } from '@/components/cabecalho-pagina'
import { EmptyState } from '@/components/empty-state'
import { ModalidadeChip } from '@/components/modalidade-chip'
import { MoneyText } from '@/components/money-text'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useModalidades, type Modalidade } from '@/features/modalidades/use-modalidades'
import { formatarData } from '@/lib/formatadores'
import { chaves } from '@/lib/query-keys'
import { concursosDoUsuario, ultimosResultados, type UltimoResultado } from './api'

function LinhaUltimo({
  modalidade,
  r,
}: {
  modalidade: Modalidade
  r: UltimoResultado | undefined
}) {
  return (
    <li className="grid gap-x-6 gap-y-3 p-5 lg:grid-cols-[11rem_minmax(0,1fr)_16rem] lg:items-center">
      <div>
        <h3 className="flex flex-wrap items-center gap-x-2 font-sans text-base">
          <ModalidadeChip nome={modalidade.nome} cor={modalidade.cor} />
          {r && <span className="text-sm font-semibold tabular-nums">{r.numero}</span>}
        </h3>
        {r && (
          <p className="text-sm text-muted-foreground">
            {formatarData(r.dataSorteio)}
            {r.fonte === 'usuario' && ' · não oficial'}
          </p>
        )}
      </div>
      {r ? (
        <>
          <ul
            className="flex flex-wrap gap-1.5"
            aria-label={`Dezenas sorteadas no concurso ${r.numero}`}
          >
            {r.dezenas.map((d) => (
              <li key={d}>
                <BolaDezena numero={d} estado="sorteada" tamanho="sm" />
              </li>
            ))}
          </ul>
          {(r.dataProximo || r.valorEstimadoProximoCentavos || r.acumulado) && (
            <p className="text-sm text-muted-foreground lg:text-right">
              {r.valorEstimadoProximoCentavos ? (
                <>
                  <MoneyText
                    centavos={r.valorEstimadoProximoCentavos}
                    className="block font-medium text-foreground"
                  />{' '}
                </>
              ) : null}
              {r.dataProximo ? `Próximo em ${formatarData(r.dataProximo)}` : 'Próximo concurso'}
              {r.acumulado && ' · acumulou'}
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum resultado sincronizado ainda.</p>
      )}
    </li>
  )
}

/** Página "Resultados" (seção 11.5): último concurso de cada modalidade e concursos com apostas suas. */
export function ResultadosPage() {
  const modalidades = useModalidades()
  const ids = modalidades.data?.map((m) => m.id) ?? []
  const ultimos = useQuery({
    queryKey: [...chaves.resultados, ids],
    queryFn: () => ultimosResultados(ids),
    enabled: ids.length > 0,
  })
  const meus = useQuery({
    queryKey: chaves.concursosDoUsuario,
    queryFn: () => concursosDoUsuario(),
  })
  const porId = new Map(modalidades.data?.map((m) => [m.id, m]))

  const erro = modalidades.isError || ultimos.isError || meus.isError
  return (
    <>
      <CabecalhoPagina
        titulo="Resultados"
        descricao="Atualizados sozinhos, várias vezes por dia."
      />

      {erro && (
        <EmptyState
          icone={RefreshCw}
          titulo="Não foi possível carregar os resultados"
          acao={
            <Button
              variant="outline"
              onClick={() =>
                void Promise.all([modalidades.refetch(), ultimos.refetch(), meus.refetch()])
              }
            >
              Tentar de novo
            </Button>
          }
        />
      )}

      <section aria-labelledby="titulo-ultimos" className="mb-8">
        <h2 id="titulo-ultimos" className="mb-3 text-lg font-medium">
          Últimos sorteios
        </h2>
        {modalidades.isPending || ultimos.isPending ? (
          <Skeleton className="h-72 rounded-2xl" />
        ) : (
          <ul className="divide-y rounded-2xl bg-card shadow-card dark:border">
            {modalidades.data?.map((m) => (
              <LinhaUltimo
                key={m.id}
                modalidade={m}
                r={ultimos.data?.find((r) => r.modalidadeId === m.id)}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-meus">
        <h2 id="titulo-meus" className="mb-3 text-lg font-medium">
          Concursos com apostas suas
        </h2>
        {meus.isPending && <Skeleton className="h-40 w-full rounded-2xl" />}
        {meus.data?.length === 0 && (
          <EmptyState
            icone={Ticket}
            titulo="Nenhuma aposta ainda"
            descricao="Os concursos das suas apostas aparecem aqui, com o resultado assim que sair."
            acao={
              <Button asChild>
                <Link to="/apostas/nova">Nova aposta</Link>
              </Button>
            }
          />
        )}
        {!!meus.data?.length && (
          <ul className="divide-y overflow-hidden rounded-2xl bg-card shadow-card dark:border">
            {meus.data.map((c) => {
              const m = porId.get(c.modalidadeId)
              if (!m) return null
              return (
                <li key={`${c.modalidadeId}:${c.numero}`}>
                  <Link
                    to={
                      c.ate
                        ? `/apostas?modalidade=${m.slug}&status=aguardando`
                        : `/apostas?modalidade=${m.slug}&concurso=${c.numero}`
                    }
                    className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2">
                        <ModalidadeChip nome={m.nome} cor={m.cor} />
                        <span className="text-sm font-semibold tabular-nums">
                          {c.numero}
                          {c.ate && `–${c.ate}`}
                        </span>
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {c.qtdApostas} {c.qtdApostas === 1 ? 'aposta' : 'apostas'}
                        {c.dataSorteio && ` · sorteio ${formatarData(c.dataSorteio)}`}
                      </span>
                    </span>
                    {c.premiado ? (
                      <span className="flex items-center gap-1 text-sm font-semibold text-destaque-texto">
                        <Trophy className="size-4" aria-hidden="true" />
                        {c.liquidoCentavos > 0 ? (
                          <MoneyText centavos={c.liquidoCentavos} />
                        ) : (
                          'Premiado'
                        )}
                      </span>
                    ) : c.sorteado ? (
                      <span className="text-sm text-muted-foreground">Conferido</span>
                    ) : (
                      <span className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Clock className="size-4" aria-hidden="true" /> Aguardando
                      </span>
                    )}
                    <ChevronRight
                      className="size-5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
