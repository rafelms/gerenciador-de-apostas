import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface IndicadorProps {
  titulo: string
  valor: ReactNode
  detalhe?: ReactNode
  className?: string
}

/** Indicador: rótulo, número e um detalhe opcional. Vive dentro de `Indicadores`. */
export function Indicador({ titulo, valor, detalhe, className }: IndicadorProps) {
  return (
    <div className={cn('min-w-0 bg-card px-5 py-4', className)}>
      <dt className="text-sm text-muted-foreground">{titulo}</dt>
      <dd className="mt-1 font-display text-xl font-medium tracking-tight tabular-nums sm:text-2xl">
        {valor}
      </dd>
      {detalhe && <dd className="mt-0.5 text-sm text-muted-foreground">{detalhe}</dd>}
    </div>
  )
}

/** Faixa única de indicadores separados por fios, no lugar de um cartão para cada número. */
export function Indicadores({
  children,
  className,
  rotulo,
}: {
  children: ReactNode
  className?: string
  rotulo?: string
}) {
  return (
    <dl
      aria-label={rotulo}
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-card lg:grid-cols-4 dark:border',
        className,
      )}
    >
      {children}
    </dl>
  )
}
