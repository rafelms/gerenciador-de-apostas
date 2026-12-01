-- "Aposta certa, concurso errado" (admin): confere as N apostas mais recentes de um usuário
-- numa modalidade contra TODOS os outros concursos já guardados, para ver qual chegou mais
-- perto (ou teria ganhado) se tivesse sido jogada em outro sorteio.
--
-- Mesma regra de privacidade das métricas (seção 8.3): security definer com checagem de
-- admin + MFA primeiro, e o retorno traz só números de acertos e de concursos — nunca as
-- dezenas, observações, participantes ou anexos do usuário.
--
-- Cálculo: cada jogo e cada sorteio viram duas máscaras de bits (dezenas 0–63 e 64–127);
-- acertos = bit_count(jogo & sorteio). Pior caso medido (200 apostas × 3 jogos × 3 mil
-- concursos da Lotofácil): ~1,5 s. As CTEs são "materialized" para as máscaras não serem
-- recalculadas a cada par jogo × concurso (sem isso: ~13 s).
-- Em cada concurso vale o melhor jogo da aposta (o maior nº de acertos).

create function public.fn_admin_aposta_certa(
  p_user_id uuid,
  p_modalidade_id smallint,
  p_limite int default 50
)
returns table (
  aposta_id uuid,
  data_aposta date,
  tipo public.tipo_aposta,
  concurso_inicial int,
  qtd_concursos smallint,
  qtd_jogos int,
  -- melhor acerto no(s) concurso(s) em que a aposta foi feita (null se nenhum foi sorteado)
  acertos_proprio int,
  -- melhor acerto em qualquer OUTRO concurso guardado (null se não há outros)
  melhor_acertos int,
  -- em quantos outros concursos ela chegou ao melhor acerto, e os 10 mais recentes deles
  qtd_concursos_melhor int,
  concursos_melhor int[],
  -- só acertos que dão prêmio: { "nº de acertos": em quantos outros concursos }
  faixas jsonb,
  concursos_comparados int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (privado.eh_admin() and privado.aal2()) then
    raise exception 'acesso negado' using errcode = '42501';
  end if;
  if p_limite is null or p_limite not between 20 and 200 then
    raise exception 'Escolha entre 20 e 200 apostas' using errcode = '22023';
  end if;

  return query
    with
    faixas_mod as (
      select coalesce(array_agg((f->>'acertos')::int), '{}') as acertos
      from public.modalidades m, jsonb_array_elements(m.faixas) f
      where m.id = p_modalidade_id
    ),
    escolhidas as (
      select a.id, a.data_aposta, a.tipo, a.concurso_inicial, a.qtd_concursos, a.created_at
      from public.apostas a
      where a.user_id = p_user_id
        and a.modalidade_id = p_modalidade_id
        and exists (select 1 from public.aposta_jogos j where j.aposta_id = a.id)
      order by a.data_aposta desc, a.created_at desc
      limit p_limite
    ),
    jogos as materialized (
      select j.aposta_id,
             (select coalesce(bit_or(1::bigint << d), 0) from unnest(j.dezenas) d where d < 64) as lo,
             (select coalesce(bit_or(1::bigint << (d - 64)), 0) from unnest(j.dezenas) d where d >= 64) as hi
      from public.aposta_jogos j
      join escolhidas e on e.id = j.aposta_id
    ),
    sorteios as materialized (
      select c.numero,
             (select coalesce(bit_or(1::bigint << d), 0) from unnest(c.dezenas) d where d < 64) as lo,
             (select coalesce(bit_or(1::bigint << (d - 64)), 0) from unnest(c.dezenas) d where d >= 64) as hi
      from public.concursos c
      where c.modalidade_id = p_modalidade_id
        and c.dezenas is not null
    ),
    cruzado as materialized (
      select e.id as aposta_id,
             s.numero,
             s.numero between e.concurso_inicial and e.concurso_inicial + e.qtd_concursos - 1 as proprio,
             max(bit_count((j.lo & s.lo)::bit(64)) + bit_count((j.hi & s.hi)::bit(64)))::int as acertos
      from escolhidas e
      join jogos j on j.aposta_id = e.id
      cross join sorteios s
      group by e.id, s.numero, e.concurso_inicial, e.qtd_concursos
    ),
    proprios as (
      select c.aposta_id, max(c.acertos) as acertos
      from cruzado c
      where c.proprio
      group by c.aposta_id
    ),
    por_acerto as (
      select c.aposta_id,
             c.acertos,
             count(*)::int as qtd,
             (array_agg(c.numero order by c.numero desc))[1:10] as numeros
      from cruzado c
      where not c.proprio
      group by c.aposta_id, c.acertos
    ),
    resumo as (
      select pa.aposta_id,
             max(pa.acertos) as melhor,
             sum(pa.qtd)::int as comparados,
             coalesce(jsonb_object_agg(pa.acertos::text, pa.qtd)
                        filter (where pa.acertos = any (fm.acertos)), '{}'::jsonb) as faixas
      from por_acerto pa
      cross join faixas_mod fm
      group by pa.aposta_id
    )
    select e.id,
           e.data_aposta,
           e.tipo,
           e.concurso_inicial,
           e.qtd_concursos,
           (select count(*)::int from jogos j where j.aposta_id = e.id),
           p.acertos,
           r.melhor,
           coalesce(m.qtd, 0),
           coalesce(m.numeros, '{}'),
           coalesce(r.faixas, '{}'::jsonb),
           coalesce(r.comparados, 0)
    from escolhidas e
    left join proprios p on p.aposta_id = e.id
    left join resumo r on r.aposta_id = e.id
    left join por_acerto m on m.aposta_id = e.id and m.acertos = r.melhor
    order by r.melhor desc nulls last, coalesce(m.qtd, 0) desc, e.data_aposta desc, e.created_at desc;
end $$;

revoke all on function public.fn_admin_aposta_certa(uuid, smallint, int) from public, anon;
grant execute on function public.fn_admin_aposta_certa(uuid, smallint, int) to authenticated;
