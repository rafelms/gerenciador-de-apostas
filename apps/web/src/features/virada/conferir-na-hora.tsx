import { megasena } from '@shared/regras/megasena.ts'
import { useState } from 'react'
import { Link } from 'react-router'

import { ListaDezenas } from '@/components/bola-dezena'
import { Card } from '@/components/ui/card'
import { VolanteNumerico } from '@/components/volante-numerico'
import { formatarData } from '@/lib/formatadores'
import { conferirNaHora, type JogoVirada } from './virada'

/** Volante do sorteio: exatamente as 6 dezenas que saem, sem custo. */
const REGRA_SORTEIO = { ...megasena, maxMarcadas: megasena.qtdSorteadas }
/** Quantos jogos aparecem sempre; os premiados aparecem todos. */
const MAX_JOGOS = 5

/**
 * Prévia dos acertos enquanto as dezenas saem. Não grava nada: a conferência que vale é a
 * automática, quando o resultado chega (aí as dezenas dele já vêm marcadas).
 */
export function ConferirNaHora({
  jogos,
  datas,
  resultado,
}: {
  jogos: JogoVirada[]
  /** Data de cada aposta (id → yyyy-mm-dd), para identificar o jogo. */
  datas: Record<string, string>
  resultado: number[] | null
}) {
  const [marcadas, setMarcadas] = useState<number[]>([])
  const sorteadas = resultado ?? marcadas
  const conferidos = conferirNaHora(jogos, sorteadas)
  const visiveis = conferidos.filter((j, i) => i < MAX_JOGOS || j.faixa)
  const premiados = conferidos.filter((j) => j.faixa).length

  return (
    <section aria-labelledby="titulo-conferir" className="grid gap-4">
      <div>
        <h2 id="titulo-conferir" className="text-xl font-medium">
          Conferir na hora
        </h2>
        <p className="text-sm text-muted-foreground">
          {resultado
            ? 'Resultado do concurso comparado com todos os seus jogos.'
            : 'No sorteio, marque as dezenas conforme saírem e veja os acertos dos seus jogos.'}
        </p>
      </div>
      <Card className="gap-5 p-4 sm:p-5">
        {resultado ? (
          <ListaDezenas dezenas={resultado} tamanho="md" />
        ) : (
          <VolanteNumerico
            regra={REGRA_SORTEIO}
            selecionadas={marcadas}
            onChange={setMarcadas}
            precoSimples={null}
            rotulo="Dezenas sorteadas"
          />
        )}

        {sorteadas.length > 0 && (
          <div className="grid gap-1 border-t pt-4">
            <p className="font-medium" aria-live="polite">
              {premiados > 0
                ? `${premiados} ${premiados === 1 ? 'jogo premiado' : 'jogos premiados'}`
                : conferidos.length > 0
                  ? `Melhor jogo: ${conferidos[0]!.acertos} ${conferidos[0]!.acertos === 1 ? 'acerto' : 'acertos'}`
                  : 'Nenhum acerto'}
            </p>
            {visiveis.length > 0 && (
              <ul aria-label="Melhores jogos" className="divide-y">
                {visiveis.map((j) => (
                  <li key={`${j.apostaId}-${j.ordem}`} className="grid gap-2 py-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <Link
                        to={`/apostas/${j.apostaId}`}
                        className="-my-2 inline-flex min-h-11 items-center underline underline-offset-4 hover:no-underline"
                      >
                        Jogo {j.ordem} da aposta de {formatarData(datas[j.apostaId]!)}
                      </Link>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {j.faixa ?? `${j.acertos} ${j.acertos === 1 ? 'acerto' : 'acertos'}`}
                      </span>
                    </div>
                    <ListaDezenas dezenas={j.dezenas} sorteadas={sorteadas} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {!resultado && (
          <p className="text-xs text-muted-foreground">
            É só uma prévia, nada fica salvo. A conferência das apostas sai sozinha quando o
            resultado chegar ao app.
          </p>
        )}
      </Card>
    </section>
  )
}
