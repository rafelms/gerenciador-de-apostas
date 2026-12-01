import type { Faixa } from '@shared/regras/tipos.ts'
import { useQuery } from '@tanstack/react-query'
import { Crosshair, Hash, Loader2, RefreshCw, Sparkles, Target, Trophy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'

import { CabecalhoPagina } from '@/components/cabecalho-pagina'
import { Campo } from '@/components/campo'
import { EmptyState } from '@/components/empty-state'
import { KpiCard } from '@/components/kpi-card'
import { ModalidadeChip } from '@/components/modalidade-chip'
import { SelectNativo } from '@/components/select-nativo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { rotulosTipo } from '@/features/apostas/filtros'
import { useModalidades, type Modalidade } from '@/features/modalidades/use-modalidades'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { carregarApostaCerta, chavesAdmin, listarUsuarios } from './api'
import {
  faixaDosAcertos,
  faixasAlcancadas,
  filtrar,
  LIMITE_MAX,
  LIMITE_MIN,
  LIMITE_PADRAO,
  limiteValido,
  nivelDoMelhor,
  plural,
  resumir,
  textoConcursos,
  type FiltroExibicao,
  type Nivel,
  type ResultadoApostaCerta,
} from './aposta-certa'

/** Abaixo disso, a comparação diz pouco: sugere importar o histórico. */
const POUCOS_CONCURSOS = 100

const rotulosFiltro: Record<FiltroExibicao, string> = {
  todas: 'Todas',
  premiadas: 'Só as que teriam prêmio',
  maximo: 'Só prêmio máximo',
}

/**
 * "Aposta certa, concurso errado" (admin): as N apostas mais recentes de um usuário numa
 * modalidade, conferidas contra todos os outros concursos guardados. Mostra só acertos e
 * números de concurso, nunca as dezenas do usuário.
 */
export function AdminApostaCertaPage() {
  const [params, setParams] = useSearchParams()
  const usuarios = useQuery({ queryKey: chavesAdmin.usuarios, queryFn: listarUsuarios })
  const modalidades = useModalidades()

  const userId = params.get('usuario') ?? ''
  const modalidade = modalidades.data?.find((m) => m.slug === params.get('modalidade'))
  const limite = limiteValido(params.get('qtd') ?? LIMITE_PADRAO)
  const pronto = Boolean(userId && modalidade)

  const resultado = useQuery({
    queryKey: chavesAdmin.apostaCerta(userId, modalidade?.id ?? 0, limite),
    queryFn: () => carregarApostaCerta(userId, modalidade!.id, limite),
    enabled: pronto,
    staleTime: 5 * 60 * 1000,
  })

  const nomeUsuario = usuarios.data?.find((u) => u.id === userId)?.nome

  return (
    <>
      <CabecalhoPagina
        titulo="Aposta certa, concurso errado"
        descricao="E se a aposta tivesse sido jogada em outro sorteio? Confere as apostas de um usuário contra todos os outros concursos guardados. Só aparecem acertos e números de concurso, nunca as dezenas."
      />

      <Filtros
        key={params.toString()}
        usuarios={usuarios.data ?? []}
        modalidades={modalidades.data ?? []}
        carregando={usuarios.isPending || modalidades.isPending}
        inicial={{ userId, slug: modalidade?.slug ?? '', limite }}
        conferindo={resultado.isFetching}
        onConferir={(f) =>
          setParams({ usuario: f.userId, modalidade: f.slug, qtd: String(f.limite) })
        }
      />

      {!pronto && (
        <EmptyState
          icone={Crosshair}
          titulo="Escolha um usuário e uma modalidade"
          descricao={`Depois, quantas apostas recentes conferir (de ${LIMITE_MIN} a ${LIMITE_MAX}).`}
        />
      )}

      {pronto && resultado.isPending && (
        <div className="grid gap-3" aria-busy="true" aria-label="Conferindo as apostas">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      )}

      {pronto && resultado.isError && (
        <EmptyState
          icone={RefreshCw}
          titulo="Não foi possível conferir as apostas"
          acao={
            <Button variant="outline" onClick={() => void resultado.refetch()}>
              Tentar de novo
            </Button>
          }
        />
      )}

      {pronto && resultado.data && modalidade && (
        <Resultado
          lista={resultado.data}
          modalidade={modalidade}
          nomeUsuario={nomeUsuario ?? 'o usuário'}
          limite={limite}
        />
      )}
    </>
  )
}

interface ValoresFiltro {
  userId: string
  slug: string
  limite: number
}

function Filtros({
  usuarios,
  modalidades,
  carregando,
  inicial,
  conferindo,
  onConferir,
}: {
  usuarios: { id: string; nome: string; ativo: boolean }[]
  modalidades: Modalidade[]
  carregando: boolean
  inicial: ValoresFiltro
  conferindo: boolean
  onConferir: (f: ValoresFiltro) => void
}) {
  const [userId, setUserId] = useState(inicial.userId)
  const [slug, setSlug] = useState(inicial.slug)
  const [qtd, setQtd] = useState(String(inicial.limite))

  const numero = Number(qtd)
  const erroQtd =
    qtd !== '' && (!Number.isInteger(numero) || numero < LIMITE_MIN || numero > LIMITE_MAX)
      ? `Use um número de ${LIMITE_MIN} a ${LIMITE_MAX}.`
      : undefined

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!userId || !slug || erroQtd) return
    onConferir({ userId, slug, limite: limiteValido(qtd) })
  }

  return (
    <form
      onSubmit={enviar}
      className="mb-6 grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-start"
      aria-label="O que conferir"
    >
      <Campo label="Usuário" className="lg:w-56">
        <SelectNativo
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          disabled={carregando}
          required
        >
          <option value="">Escolha…</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nome}
              {u.ativo ? '' : ' (desativado)'}
            </option>
          ))}
        </SelectNativo>
      </Campo>
      <Campo label="Modalidade" className="lg:w-48">
        <SelectNativo
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          disabled={carregando}
          required
        >
          <option value="">Escolha…</option>
          {modalidades.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.nome}
            </option>
          ))}
        </SelectNativo>
      </Campo>
      <Campo
        label="Apostas mais recentes"
        className="lg:w-48"
        erro={erroQtd}
        ajuda={erroQtd ? undefined : `De ${LIMITE_MIN} a ${LIMITE_MAX}.`}
      >
        <Input
          type="number"
          inputMode="numeric"
          min={LIMITE_MIN}
          max={LIMITE_MAX}
          step={1}
          value={qtd}
          onChange={(e) => setQtd(e.target.value)}
          required
        />
      </Campo>
      <div className="sm:col-span-2 lg:pt-[1.625rem]">
        <Button
          type="submit"
          className="w-full lg:w-auto"
          disabled={!userId || !slug || Boolean(erroQtd) || conferindo}
        >
          {conferindo ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Crosshair aria-hidden="true" />
          )}
          Conferir
        </Button>
      </div>
    </form>
  )
}

function Resultado({
  lista,
  modalidade,
  nomeUsuario,
  limite,
}: {
  lista: ResultadoApostaCerta[]
  modalidade: Modalidade
  nomeUsuario: string
  limite: number
}) {
  const [filtro, setFiltro] = useState<FiltroExibicao>('todas')
  const faixas = modalidade.regra.faixas
  const resumo = resumir(faixas, lista)
  const visiveis = filtrar(faixas, lista, filtro)
  const topo = faixas.reduce((a, f) => (f.acertos > a.acertos ? f : a), faixas[0]!)

  if (lista.length === 0) {
    return (
      <EmptyState
        icone={Target}
        titulo={`${nomeUsuario} não tem apostas na ${modalidade.nome}`}
        descricao="Escolha outra modalidade ou outro usuário."
      />
    )
  }

  return (
    <div className="grid gap-6">
      <section aria-labelledby="titulo-resumo">
        <h2 id="titulo-resumo" className="sr-only">
          Resumo
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard
            titulo="Apostas conferidas"
            icone={Hash}
            valor={resumo.analisadas.toLocaleString('pt-BR')}
            detalhe={
              resumo.analisadas < limite
                ? `Todas as de ${nomeUsuario} na ${modalidade.nome}`
                : `As ${limite} mais recentes`
            }
          />
          <KpiCard
            destaque
            titulo={`Prêmio máximo · ${topo.nome}`}
            icone={Trophy}
            valor={plural(resumo.comPremioMaximo, 'aposta', 'apostas')}
            detalhe={
              resumo.comPremioMaximo > 0
                ? `em ${plural(resumo.concursosPremioMaximo, 'concurso', 'concursos')}`
                : 'Prêmio máximo em nenhum outro concurso'
            }
          />
          <KpiCard
            titulo="Teriam algum prêmio"
            icone={Sparkles}
            valor={plural(resumo.comPremio, 'aposta', 'apostas')}
            detalhe="Em pelo menos um outro concurso"
          />
          <KpiCard
            titulo="Melhor acerto"
            icone={Target}
            valor={
              resumo.melhorAcerto === null ? '—' : plural(resumo.melhorAcerto, 'acerto', 'acertos')
            }
            detalhe={`Contra ${plural(resumo.concursosComparados, 'concurso guardado', 'concursos guardados')}`}
          />
        </div>
        {resumo.concursosComparados < POUCOS_CONCURSOS && (
          <p className="mt-3 text-sm text-muted-foreground">
            Poucos concursos da {modalidade.nome} guardados para comparar.{' '}
            <Link to="/admin/resultados" className="font-medium text-foreground underline">
              Importe o histórico em Resultados
            </Link>{' '}
            para conferir contra mais sorteios.
          </p>
        )}
      </section>

      <section aria-labelledby="titulo-apostas" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="titulo-apostas" className="font-display text-lg font-medium">
            Da que chegou mais perto à mais distante
          </h2>
          <Campo label="Mostrar" className="w-full sm:w-60">
            <SelectNativo
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as FiltroExibicao)}
            >
              {(Object.keys(rotulosFiltro) as FiltroExibicao[]).map((f) => (
                <option key={f} value={f}>
                  {rotulosFiltro[f]}
                </option>
              ))}
            </SelectNativo>
          </Campo>
        </div>
        {visiveis.length === 0 ? (
          <EmptyState
            icone={Target}
            titulo="Nenhuma aposta neste filtro"
            acao={
              <Button variant="outline" onClick={() => setFiltro('todas')}>
                Mostrar todas
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-3" aria-label="Apostas conferidas em outros concursos">
            {visiveis.map((r) => (
              <li key={r.apostaId}>
                <CartaoAposta r={r} faixas={faixas} modalidade={modalidade} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

const badgeDoNivel: Record<Nivel, { texto: string; variant: 'menta' | 'default' | 'outline' }> = {
  maximo: { texto: 'Prêmio máximo', variant: 'menta' },
  premio: { texto: 'Teria prêmio', variant: 'default' },
  nada: { texto: 'Sem prêmio', variant: 'outline' },
  sem_dados: { texto: 'Sem outros concursos', variant: 'outline' },
}

function textoAcertos(faixas: Faixa[], acertos: number | null): string {
  if (acertos === null) return '—'
  const faixa = faixaDosAcertos(faixas, acertos)
  const base = plural(acertos, 'acerto', 'acertos')
  return faixa && faixa.nome !== base ? `${base} · ${faixa.nome}` : base
}

function CartaoAposta({
  r,
  faixas,
  modalidade,
}: {
  r: ResultadoApostaCerta
  faixas: Faixa[]
  modalidade: Modalidade
}) {
  const nivel = nivelDoMelhor(faixas, r)
  const badge = badgeDoNivel[nivel]
  const alcancadas = faixasAlcancadas(faixas, r)
  const outros = r.qtdConcursosMelhor - r.concursosMelhor.length

  return (
    <Card className={cn('gap-3 p-4 sm:p-5', nivel === 'maximo' && 'border-menta')}>
      <div className="flex flex-wrap items-center gap-2">
        <ModalidadeChip nome={modalidade.nome} cor={modalidade.cor} />
        <span className="text-sm text-muted-foreground">
          {formatarData(r.dataAposta)} · {textoConcursos(r.concursoInicial, r.qtdConcursos)} ·{' '}
          {rotulosTipo[r.tipo]} · {plural(r.qtdJogos, 'jogo', 'jogos')}
        </span>
        <Badge variant={badge.variant} className="ml-auto">
          {badge.texto}
        </Badge>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">No concurso em que foi jogada</dt>
          <dd className="font-medium tabular-nums">
            {r.acertosProprio === null
              ? 'Ainda não sorteado'
              : textoAcertos(faixas, r.acertosProprio)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Melhor em outro concurso</dt>
          <dd className="font-display text-lg font-medium tabular-nums">
            {textoAcertos(faixas, r.melhorAcertos)}
          </dd>
          {r.concursosMelhor.length > 0 && (
            <dd className="text-sm text-muted-foreground">
              {r.qtdConcursosMelhor === 1 ? 'No concurso ' : 'Nos concursos '}
              {r.concursosMelhor.join(', ')}
              {outros > 0 && ` e mais ${plural(outros, 'outro', 'outros')}`}
            </dd>
          )}
        </div>
      </dl>

      {alcancadas.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">
            Faixas que teria ganhado (entre{' '}
            {plural(r.concursosComparados, 'concurso comparado', 'concursos comparados')})
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {alcancadas.map(({ faixa, concursos }) => (
              <li key={faixa.acertos}>
                <Badge variant="outline" className="tabular-nums">
                  {faixa.nome}: {concursos.toLocaleString('pt-BR')}×
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}
