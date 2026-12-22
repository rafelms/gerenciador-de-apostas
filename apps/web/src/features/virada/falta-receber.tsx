import { formatarBRL } from '@shared/dinheiro.ts'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import { Card } from '@/components/ui/card'
import { formatarData } from '@/lib/formatadores'
import type { Devedor } from './virada'

/** Quem ainda não pagou a parte nas apostas da Virada. O pagamento é confirmado na aposta. */
export function FaltaReceber({
  devedores,
  datas,
}: {
  devedores: Devedor[]
  datas: Record<string, string>
}) {
  const total = devedores.reduce((s, d) => s + d.totalCentavos, 0)
  return (
    <section aria-labelledby="titulo-receber" className="grid gap-4">
      <div>
        <h2 id="titulo-receber" className="text-xl font-medium">
          Falta receber
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {formatarBRL(total)} de quem divide as apostas com você. Abra a aposta para confirmar o
          pagamento.
        </p>
      </div>
      <Card className="gap-0 px-4 py-1 sm:px-5">
        <ul aria-labelledby="titulo-receber" className="divide-y">
          {devedores.map((d) => (
            <li key={d.nome} className="py-3">
              <div className="flex justify-between gap-4 font-medium">
                <span className="min-w-0 [overflow-wrap:anywhere]">{d.nome}</span>
                <span className="shrink-0 tabular-nums">{formatarBRL(d.totalCentavos)}</span>
              </div>
              <ul aria-label={`Apostas de ${d.nome}`}>
                {d.apostas.map((a) => (
                  <li key={a.id}>
                    <Link
                      to={`/apostas/${a.id}`}
                      className="flex min-h-11 items-center justify-between gap-4 rounded-md text-sm text-muted-foreground tabular-nums outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <span>Aposta de {formatarData(datas[a.id]!)}</span>
                      <span className="flex items-center gap-1">
                        {formatarBRL(a.valorCentavos)}
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
