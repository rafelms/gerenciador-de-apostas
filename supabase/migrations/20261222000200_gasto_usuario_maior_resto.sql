-- Correção: a parte do usuário no gasto era arredondada sozinha e podia ficar 1 centavo diferente
-- da tabela "Divisão" (R$ 10,00 por 3 → R$ 3,33 em vez de R$ 3,34). Só muda gasto_usuario_centavos
-- (e o saldo); dashboard, calendário, orçamento e métricas leem desta view.
create or replace view public.vw_apostas_resumo
with (security_invoker = true) as
with pesos as (
  select
    p.id, p.aposta_id, p.ordem, p.peso, p.eh_usuario, p.contribuicao_centavos,
    a.valor_pago_centavos as valor,
    sum(p.peso) over (partition by p.aposta_id) as soma
  from public.participantes p
  join public.apostas a on a.id = p.aposta_id
),
-- Maior resto (seção 9.1): cada um leva a parte inteira; os centavos que sobram vão para os
-- maiores restos (empate: ordem de cadastro). Igual a `ratearMaiorResto` do shared.
partes as (
  select
    *,
    div(valor * peso, soma) as parte,
    valor - sum(div(valor * peso, soma)) over (partition by aposta_id) as sobra,
    row_number() over (partition by aposta_id order by mod(valor * peso, soma) desc, ordem, id) as posicao
  from pesos
),
divisao as (
  select
    aposta_id,
    count(*) as qtd_participantes,
    bool_and(contribuicao_centavos is not null) as tem_contribuicoes,
    max(soma) as soma_pesos,
    max(peso) filter (where eh_usuario) as peso_usuario,
    max(contribuicao_centavos) filter (where eh_usuario) as contribuicao_usuario,
    max(parte + case when posicao <= sobra then 1 else 0 end) filter (where eh_usuario) as parte_usuario
  from partes
  group by aposta_id
),
jogos as (
  select aposta_id, count(*) as qtd_jogos, max(cardinality(dezenas)) as max_dezenas
  from public.aposta_jogos
  group by aposta_id
),
premiacao as (
  select
    pr.aposta_id,
    count(*)::int as qtd_premios,
    sum(pr.bruto_usuario_centavos)::bigint as bruto_usuario,
    sum(pr.liquido_usuario_centavos)::bigint as liquido_usuario,
    bool_or(pr.status = 'a_resgatar' and pr.liquido_usuario_centavos > 0) as tem_a_resgatar,
    bool_or(cardinality(pr.faixas_sem_valor) > 0 and not pr.valor_informado_manual) as valor_pendente
  from public.premios pr
  group by pr.aposta_id
),
divisoes_usuario as (
  select pr.aposta_id, sum(pd.liquido_centavos)::bigint as liquido
  from public.premio_divisoes pd
  join public.premios pr on pr.id = pd.premio_id
  join public.participantes pa on pa.id = pd.participante_id and pa.eh_usuario
  group by pr.aposta_id
),
conferido as (
  select cf.aposta_id, max(cf.acertos)::smallint as melhor_acerto, count(distinct cf.concurso_id)::int as concursos_conferidos
  from public.conferencias cf
  group by cf.aposta_id
),
base as (
  select
    -- Colunas listadas: `create or replace` exige a mesma ordem, e `apostas` ganhou
    -- `importacao_id` depois da view.
    a.id, a.user_id, a.modalidade_id, a.tipo, a.origem, a.concurso_inicial, a.qtd_concursos,
    a.data_aposta, a.bolao_total_cotas, a.bolao_cotas_usuario, a.bolao_numero_cota,
    a.valor_cota_centavos, a.tarifa_centavos, a.valor_pago_centavos, a.comprovante_hash,
    a.local_compra, a.observacao, a.status, a.created_at, a.updated_at,
    m.slug as modalidade_slug,
    m.nome as modalidade_nome,
    m.cor_hex as modalidade_cor,
    a.concurso_inicial + a.qtd_concursos - 1 as concurso_final,
    coalesce(j.qtd_jogos, 0)::int as qtd_jogos,
    j.max_dezenas,
    coalesce(d.qtd_participantes, 0)::int as qtd_participantes,
    case
      when d.aposta_id is null then a.valor_pago_centavos
      when d.tem_contribuicoes then d.contribuicao_usuario
      else d.parte_usuario::bigint
    end as gasto_usuario_centavos,
    case
      when pr.aposta_id is null then 0::bigint
      when d.aposta_id is null then pr.liquido_usuario
      else coalesce(du.liquido, round(pr.liquido_usuario * d.peso_usuario / d.soma_pesos)::bigint)
    end as recuperado_usuario_centavos,
    cf.melhor_acerto,
    coalesce(cf.concursos_conferidos, 0) as concursos_conferidos,
    coalesce(pr.qtd_premios, 0) as qtd_premios,
    coalesce(pr.bruto_usuario, 0::bigint) as premio_bruto_usuario_centavos,
    coalesce(pr.liquido_usuario, 0::bigint) as premio_liquido_usuario_centavos,
    coalesce(pr.tem_a_resgatar, false) as premio_a_resgatar,
    coalesce(pr.valor_pendente, false) as premio_valor_pendente
  from public.apostas a
  join public.modalidades m on m.id = a.modalidade_id
  left join jogos j on j.aposta_id = a.id
  left join divisao d on d.aposta_id = a.id
  left join premiacao pr on pr.aposta_id = a.id
  left join divisoes_usuario du on du.aposta_id = a.id
  left join conferido cf on cf.aposta_id = a.id
)
select
  base.*,
  (recuperado_usuario_centavos - gasto_usuario_centavos) as saldo_centavos
from base;
