import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { BotaoCopiar } from '@/components/botao-copiar'
import { ModalidadeChip } from '@/components/modalidade-chip'
import { MoneyText } from '@/components/money-text'
import { StatusBadge } from '@/components/status-badge'
import { Checkbox } from '@/components/ui/checkbox'
import { formatarData } from '@/lib/formatadores'
import { cn } from '@/lib/utils'
import { apostasParaCopiar, type ResumoAposta } from './api'
import { rotulosTipo } from './filtros'
import { textoDaAposta } from './texto-copia'

interface ApostaLinhaProps {
  aposta: ResumoAposta
  /** A lista por dia já traz a data no título do grupo. */
  mostrarData?: boolean
  selecionando?: boolean
  selecionada?: boolean
  onSelecionar?: (selecionada: boolean) => void
}

function textoConcursos(a: ResumoAposta) {
  return a.qtd_concursos && a.qtd_concursos > 1
    ? `${a.concurso_inicial}–${a.concurso_final}`
    : String(a.concurso_inicial)
}

/** Superfície única para as linhas de aposta, separadas por fios. */
export function ListaApostas({ children, rotulo }: { children: ReactNode; rotulo?: string }) {
  return (
    <ul
      aria-label={rotulo}
      className="divide-y overflow-hidden rounded-2xl bg-card shadow-card dark:border"
    >
      {children}
    </ul>
  )
}

/** O que importa embaixo do valor pago: o prêmio, os acertos ou a sua parte. */
function Desfecho({ aposta: a }: { aposta: ResumoAposta }) {
  if (a.premio_valor_pendente) return <span className="text-alerta">prêmio a confirmar</span>
  if ((a.recuperado_usuario_centavos ?? 0) > 0)
    return (
      <>
        <MoneyText centavos={a.recuperado_usuario_centavos ?? 0} comSinal className="font-medium" />
        {a.premio_a_resgatar && (
          <span className="block text-destaque-texto sm:inline"> a resgatar</span>
        )}
      </>
    )
  if (a.melhor_acerto !== null)
    return (
      <span className="tabular-nums">
        {a.melhor_acerto} {a.melhor_acerto === 1 ? 'acerto' : 'acertos'}
      </span>
    )
  if (a.gasto_usuario_centavos !== null && a.gasto_usuario_centavos !== a.valor_pago_centavos)
    return (
      <>
        sua parte <MoneyText centavos={a.gasto_usuario_centavos} />
      </>
    )
  return null
}

/** Linha da lista de apostas: o que é à esquerda, dinheiro à direita (seção 11.2). */
export function ApostaLinha({
  aposta: a,
  mostrarData = true,
  selecionando,
  selecionada,
  onSelecionar,
}: ApostaLinhaProps) {
  const titulo = `${a.modalidade_nome} ${textoConcursos(a)}`
  // Celular: nome e valor, descrição inteira, estado e desfecho. A partir de sm, em duas linhas.
  const conteudo = (
    <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-2">
      <span className="flex items-center gap-x-2 whitespace-nowrap">
        <ModalidadeChip nome={a.modalidade_nome ?? ''} cor={a.modalidade_cor ?? '#6A6F9E'} />
        <span className="font-semibold tabular-nums">{textoConcursos(a)}</span>
      </span>
      <span className="order-4 flex sm:order-none">
        {a.status && <StatusBadge status={a.status} />}
      </span>
      <span className="text-right">
        <span className="sr-only">Pago </span>
        <MoneyText centavos={a.valor_pago_centavos ?? 0} className="font-medium" />
      </span>
      <span className="order-3 col-span-2 text-muted-foreground">
        {a.tipo && rotulosTipo[a.tipo]}
        {a.tipo === 'bolao' &&
          a.bolao_cotas_usuario &&
          ` (${a.bolao_cotas_usuario}/${a.bolao_total_cotas} cotas)`}
        {' · '}
        {a.qtd_jogos} {a.qtd_jogos === 1 ? 'jogo' : 'jogos'}
        {a.max_dezenas ? ` de ${a.max_dezenas}` : ''}
        {mostrarData && a.data_aposta && ` · ${formatarData(a.data_aposta)}`}
      </span>
      <span className="order-5 text-right text-muted-foreground">
        <Desfecho aposta={a} />
      </span>
    </span>
  )
  const classe = 'flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 sm:pl-5'

  if (selecionando) {
    return (
      <li>
        <label
          className={cn(
            classe,
            'cursor-pointer pr-4 transition-colors duration-150 hover:bg-accent/50 sm:pr-5',
            selecionada && 'bg-accent/60',
          )}
        >
          <Checkbox
            checked={selecionada}
            onCheckedChange={(v) => onSelecionar?.(v === true)}
            aria-label={`Selecionar ${titulo}`}
            className="size-5"
          />
          {conteudo}
        </label>
      </li>
    )
  }

  // O botão fica ao lado do link (não dentro dele: botão dentro de link é HTML inválido).
  return (
    <li className="flex items-center transition-colors duration-150 hover:bg-accent/50">
      <Link
        to={`/apostas/${a.id}`}
        className={cn(classe, 'rounded-lg focus-visible:-outline-offset-2')}
      >
        {conteudo}
      </Link>
      <BotaoCopiar
        className="mx-1 shrink-0 text-muted-foreground"
        aria-label={`Copiar jogos de ${titulo}`}
        mensagemSucesso="Jogos copiados."
        obterTexto={async () => {
          const [aposta] = await apostasParaCopiar([a.id!])
          if (!aposta) throw new Error('Aposta não encontrada.')
          return textoDaAposta(aposta)
        }}
      />
    </li>
  )
}
