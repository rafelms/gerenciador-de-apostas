import { supabase } from '@/lib/supabase'
import type { ApostaRelatorio } from './relatorio'

// O PostgREST devolve no máximo 1000 linhas por chamada: pagina até acabar.
const PAGINA = 1000

/**
 * Todas as apostas do período (sem o corte de 20 da lista), com jogos e participantes,
 * do dia mais antigo ao mais novo. Só leitura: a RLS entrega apenas as do próprio usuário.
 * Não busca observação, valor, local da compra nem anexos: o relatório não os usa.
 */
export async function apostasDoRelatorio(de: string, ate: string): Promise<ApostaRelatorio[]> {
  const todas: ApostaRelatorio[] = []
  for (let inicio = 0; ; inicio += PAGINA) {
    const { data, error } = await supabase
      .from('apostas')
      .select(
        `id, tipo, data_aposta, concurso_inicial, qtd_concursos,
         bolao_cotas_usuario, bolao_total_cotas, bolao_numero_cota, modalidades (nome),
         aposta_jogos (ordem, dezenas),
         participantes (nome, eh_usuario, ordem, pago_em, data_pagamento)`,
      )
      .gte('data_aposta', de)
      .lte('data_aposta', ate)
      .order('data_aposta', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(inicio, inicio + PAGINA - 1)
    if (error) throw error
    for (const a of data) {
      todas.push({
        id: a.id,
        dia: a.data_aposta,
        modalidadeNome: a.modalidades?.nome ?? '',
        tipo: a.tipo,
        concursoInicial: a.concurso_inicial,
        qtdConcursos: a.qtd_concursos,
        jogos: [...a.aposta_jogos].sort((x, y) => x.ordem - y.ordem).map((j) => j.dezenas),
        cotasUsuario: a.bolao_cotas_usuario,
        totalCotas: a.bolao_total_cotas,
        numeroCota: a.bolao_numero_cota,
        participantes: [...a.participantes]
          .sort((x, y) => x.ordem - y.ordem)
          .map((p) => ({
            nome: p.nome,
            ehUsuario: p.eh_usuario,
            pagoEm: p.pago_em,
            dataPagamento: p.data_pagamento,
          })),
      })
    }
    if (data.length < PAGINA) break
  }
  return todas
}
