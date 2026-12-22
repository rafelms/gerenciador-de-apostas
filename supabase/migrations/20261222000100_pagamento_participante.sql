-- Divisão da aposta: confirmar que a pessoa pagou a parte dela, com o momento da confirmação
-- e, se detalhado, o dia em que ela pagou.

alter table public.participantes
  add column pago_em timestamptz, -- null = pagamento ainda não confirmado
  add column data_pagamento date, -- null = pagou no dia da aposta
  add constraint participantes_pago_em_so_outros check (pago_em is null or not eh_usuario),
  add constraint participantes_data_pagamento_so_pago
    check (data_pagamento is null or pago_em is not null);

-- Confirma (ou desfaz) o pagamento. pago_em é a hora do servidor; p_data é o dia em que a pessoa
-- pagou (nulo ou o dia da aposta = gravado como nulo). Confirmar de novo não muda nada.
-- `security invoker`: a RLS do dono decide quem pode alterar.
create function public.marcar_pagamento(p_participante_id uuid, p_pago boolean, p_data date default null)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_pago_em timestamptz;
  v_data_aposta date;
begin
  select p.pago_em, a.data_aposta into v_pago_em, v_data_aposta
  from public.participantes p
  join public.apostas a on a.id = p.aposta_id
  where p.id = p_participante_id and not p.eh_usuario
  for update of p;
  if not found then
    raise exception 'Participante não encontrado' using errcode = 'P0002';
  end if;

  if not p_pago then
    update public.participantes set pago_em = null, data_pagamento = null
    where id = p_participante_id;
    return null;
  end if;

  if v_pago_em is not null then
    return v_pago_em;
  end if;

  if p_data < v_data_aposta or p_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data do pagamento deve ficar entre o dia da aposta e hoje'
      using errcode = '22023';
  end if;

  update public.participantes
  set pago_em = now(), data_pagamento = nullif(p_data, v_data_aposta)
  where id = p_participante_id
  returning pago_em into v_pago_em;
  return v_pago_em;
end $$;

revoke all on function public.marcar_pagamento(uuid, boolean, date) from public, anon;
grant execute on function public.marcar_pagamento(uuid, boolean, date) to authenticated;

-- salvar_aposta: editar a aposta não pode apagar os pagamentos já confirmados.
create or replace function public.salvar_aposta(p_aposta jsonb, p_id uuid default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_modalidade_id smallint;
  v_jogo jsonb;
  v_ordem int := 0;
  v_part jsonb;
  v_part_id uuid;
  v_pagamentos jsonb := '{}'::jsonb; -- id do participante → pagamento, antes da edição
  v_data_aposta date := (p_aposta->>'data_aposta')::date;
begin
  select id into v_modalidade_id from public.modalidades
  where slug = p_aposta->>'modalidade_slug' and ativa;
  if v_modalidade_id is null then
    raise exception 'Modalidade inválida' using errcode = '22023';
  end if;

  if jsonb_typeof(p_aposta->'jogos') <> 'array' or jsonb_array_length(p_aposta->'jogos') = 0 then
    raise exception 'Adicione pelo menos um jogo' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.apostas (
      modalidade_id, tipo, origem, concurso_inicial, qtd_concursos, data_aposta,
      bolao_total_cotas, bolao_cotas_usuario, bolao_numero_cota, valor_cota_centavos, tarifa_centavos,
      valor_pago_centavos, comprovante_hash, local_compra, observacao
    ) values (
      v_modalidade_id,
      (p_aposta->>'tipo')::public.tipo_aposta,
      coalesce((p_aposta->>'origem')::public.origem_aposta, 'manual'),
      (p_aposta->>'concurso_inicial')::int,
      coalesce((p_aposta->>'qtd_concursos')::smallint, 1),
      (p_aposta->>'data_aposta')::date,
      (p_aposta->>'bolao_total_cotas')::smallint,
      (p_aposta->>'bolao_cotas_usuario')::smallint,
      (p_aposta->>'bolao_numero_cota')::smallint,
      (p_aposta->>'valor_cota_centavos')::bigint,
      coalesce((p_aposta->>'tarifa_centavos')::bigint, 0),
      (p_aposta->>'valor_pago_centavos')::bigint,
      nullif(p_aposta->>'comprovante_hash', ''),
      nullif(trim(p_aposta->>'local_compra'), ''),
      nullif(trim(p_aposta->>'observacao'), '')
    )
    returning id into v_id;
  else
    update public.apostas set
      modalidade_id = v_modalidade_id,
      tipo = (p_aposta->>'tipo')::public.tipo_aposta,
      concurso_inicial = (p_aposta->>'concurso_inicial')::int,
      qtd_concursos = coalesce((p_aposta->>'qtd_concursos')::smallint, 1),
      data_aposta = (p_aposta->>'data_aposta')::date,
      bolao_total_cotas = (p_aposta->>'bolao_total_cotas')::smallint,
      bolao_cotas_usuario = (p_aposta->>'bolao_cotas_usuario')::smallint,
      bolao_numero_cota = (p_aposta->>'bolao_numero_cota')::smallint,
      valor_cota_centavos = (p_aposta->>'valor_cota_centavos')::bigint,
      tarifa_centavos = coalesce((p_aposta->>'tarifa_centavos')::bigint, 0),
      valor_pago_centavos = (p_aposta->>'valor_pago_centavos')::bigint,
      local_compra = nullif(trim(p_aposta->>'local_compra'), ''),
      observacao = nullif(trim(p_aposta->>'observacao'), ''),
      -- Editar refaz a conferência: volta a aguardar até o front pedir a nova conferência.
      status = 'aguardando'
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'Aposta não encontrada' using errcode = 'P0002';
    end if;

    -- Jogos e participantes são regravados por inteiro (as conferências caem em cascata).
    -- O participante que volta com o mesmo id mantém o id e o pagamento confirmado.
    -- Ler e apagar num comando só, para não perder uma confirmação feita entre os dois.
    delete from public.aposta_jogos where aposta_id = v_id;
    with removidos as (
      delete from public.participantes where aposta_id = v_id
      returning id, pago_em, data_pagamento
    )
    select coalesce(jsonb_object_agg(
      id, jsonb_build_object('pago_em', pago_em, 'data_pagamento', data_pagamento)
    ), '{}'::jsonb) into v_pagamentos
    from removidos;
    perform public.fn_limpar_conferencia(v_id);
  end if;

  for v_jogo in select * from jsonb_array_elements(p_aposta->'jogos') loop
    v_ordem := v_ordem + 1;
    insert into public.aposta_jogos (aposta_id, ordem, dezenas)
    values (v_id, v_ordem, array(select (jsonb_array_elements_text(v_jogo))::smallint));
  end loop;

  v_ordem := 0;
  for v_part in select * from jsonb_array_elements(coalesce(p_aposta->'participantes', '[]'::jsonb)) loop
    v_ordem := v_ordem + 1;
    -- Só vale id que já era desta aposta; qualquer outro vira uma pessoa nova, sem pagamento.
    v_part_id := case when v_pagamentos ? (v_part->>'id') then (v_part->>'id')::uuid end;
    insert into public.participantes
      (id, aposta_id, nome, peso, eh_usuario, contribuicao_centavos, ordem, pago_em, data_pagamento)
    values (
      coalesce(v_part_id, gen_random_uuid()),
      v_id,
      trim(v_part->>'nome'),
      coalesce((v_part->>'peso')::numeric, 1),
      coalesce((v_part->>'eh_usuario')::boolean, false),
      (v_part->>'contribuicao_centavos')::bigint,
      v_ordem,
      case when not coalesce((v_part->>'eh_usuario')::boolean, false)
        then (v_pagamentos->(v_part_id::text)->>'pago_em')::timestamptz end,
      -- Se a aposta passou para o dia do pagamento (ou depois), vale o dia da aposta.
      case when not coalesce((v_part->>'eh_usuario')::boolean, false)
          and (v_pagamentos->(v_part_id::text)->>'data_pagamento')::date > v_data_aposta
        then (v_pagamentos->(v_part_id::text)->>'data_pagamento')::date end
    );
  end loop;

  return v_id;
end $$;
