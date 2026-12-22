import { supabase } from '@/lib/supabase'
import { apostasFiltradas } from '@/features/apostas/api'
import { VIRADA, type JogoVirada, type ParticipanteVirada } from './virada'

/** Apostas da Mega-Sena que cobrem o concurso da Virada, com os jogos e quem divide cada uma. */
export async function apostasDaVirada() {
  const { data, error } = await apostasFiltradas({
    modalidade: VIRADA.modalidadeSlug,
    concurso: VIRADA.concurso,
    ordem: 'data',
    direcao: 'desc',
  }).order('created_at', { ascending: false })
  if (error) throw error

  const ids = data.flatMap((a) => (a.id ? [a.id] : []))
  if (ids.length === 0)
    return { apostas: data, jogos: [] as JogoVirada[], participantes: [] as ParticipanteVirada[] }

  const [jogos, participantes] = await Promise.all([
    supabase
      .from('aposta_jogos')
      .select('aposta_id, ordem, dezenas')
      .in('aposta_id', ids)
      .order('ordem'),
    supabase
      .from('participantes')
      .select('aposta_id, nome, peso, eh_usuario, contribuicao_centavos, pago_em')
      .in('aposta_id', ids)
      .order('ordem'),
  ])
  if (jogos.error) throw jogos.error
  if (participantes.error) throw participantes.error

  return {
    apostas: data,
    jogos: jogos.data.map((j): JogoVirada => ({
      apostaId: j.aposta_id,
      ordem: j.ordem,
      dezenas: j.dezenas,
    })),
    participantes: participantes.data.map((p): ParticipanteVirada => ({
      apostaId: p.aposta_id,
      nome: p.nome,
      peso: Number(p.peso),
      ehUsuario: p.eh_usuario,
      contribuicaoCentavos: p.contribuicao_centavos,
      pagoEm: p.pago_em,
    })),
  }
}

/** Dezenas do concurso da Virada, quando o resultado já chegou ao app; senão, null. */
export async function resultadoDaVirada(): Promise<number[] | null> {
  const { data, error } = await supabase
    .from('concursos')
    .select('dezenas, modalidades!inner (slug)')
    .eq('modalidades.slug', VIRADA.modalidadeSlug)
    .eq('numero', VIRADA.concurso)
    .maybeSingle()
  if (error) throw error
  return data?.dezenas ?? null
}
