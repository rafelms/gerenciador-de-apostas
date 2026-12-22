-- Confirmação de pagamento na divisão: hora do servidor, dia do pagamento, só o dono, e
-- sobrevive à edição.
begin;
create extension if not exists pgtap with schema extensions;

create schema tests;

create function tests.criar_usuario(p_email text, p_nome text)
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, jsonb_build_object('nome', p_nome));
  return v_id;
end $$;

create function tests.autenticar(p_id uuid)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.aposta(p_participantes jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'modalidade_slug', 'megasena', 'tipo', 'simples', 'concurso_inicial', 3070,
    'data_aposta', '2026-10-14', 'valor_pago_centavos', 600,
    'jogos', '[[1,2,3,4,5,6]]'::jsonb, 'participantes', p_participantes)
$$;

grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

select tests.criar_usuario('a@teste.local', 'Usuária A') as a_id \gset
select tests.criar_usuario('b@teste.local', 'Usuário B') as b_id \gset

select plan(37);

select tests.autenticar(:'a_id');
-- Dois "João": o pagamento é da pessoa (id), não do nome.
select public.salvar_aposta(tests.aposta('[
  {"nome":"Eu","eh_usuario":true},{"nome":"João"},{"nome":"João"},{"nome":"Ana"}]')) as aposta \gset
select id as eu from public.participantes where aposta_id = :'aposta' and ordem = 1 \gset
select id as joao1 from public.participantes where aposta_id = :'aposta' and ordem = 2 \gset
select id as joao2 from public.participantes where aposta_id = :'aposta' and ordem = 3 \gset
select id as ana from public.participantes where aposta_id = :'aposta' and ordem = 4 \gset

select is((select count(pago_em)::int from public.participantes), 0, 'a divisão nasce sem pagamentos');

select is(public.marcar_pagamento(:'joao2', true), now(), 'confirmar grava a data do servidor');
select is((select array_agg(ordem::int) from public.participantes where pago_em is not null),
  array[3], 'só a pessoa escolhida fica paga');

update public.participantes set pago_em = '2026-10-15 12:00+00' where id = :'joao2';
select is(public.marcar_pagamento(:'joao2', true), '2026-10-15 12:00+00'::timestamptz,
  'confirmar de novo mantém a primeira data');

select throws_ok(format('select public.marcar_pagamento(%L, true)', :'eu'), 'P0002', null,
  'o próprio usuário não tem pagamento a confirmar');
select throws_ok(format('update public.participantes set pago_em = now() where id = %L', :'eu'),
  '23514', null, 'a constraint recusa pagamento na linha do usuário');

-- Edição: Ana renomeada, um João removido, uma pessoa nova com o mesmo nome.
select public.salvar_aposta(tests.aposta(jsonb_build_array(
  jsonb_build_object('id', :'eu', 'nome', 'Eu', 'eh_usuario', true),
  jsonb_build_object('id', :'joao2', 'nome', 'João Silva'),
  jsonb_build_object('nome', 'João'),
  jsonb_build_object('id', :'ana', 'nome', 'Ana'))), :'aposta');
select is((select pago_em from public.participantes where id = :'joao2'),
  '2026-10-15 12:00+00'::timestamptz, 'editar mantém o pagamento, mesmo com o nome corrigido');
select is((select count(pago_em)::int from public.participantes), 1,
  'pessoa nova não herda o pagamento de ninguém');
select is((select count(*)::int from public.participantes where id = :'joao1'), 0,
  'quem saiu da divisão é removido');
select is((select count(*)::int from public.participantes where id in (:'eu', :'ana')), 2,
  'quem continua mantém o id');

-- Quem estava pago e passa a ser o próprio usuário perde a marca, sem erro.
select lives_ok(format($$ select public.salvar_aposta(tests.aposta(jsonb_build_array(
  jsonb_build_object('id', %L, 'nome', 'Eu', 'eh_usuario', true),
  jsonb_build_object('id', %L, 'nome', 'Ana'))), %L) $$, :'joao2', :'ana', :'aposta'),
  'pago que vira "eu" não derruba a edição');
select is((select count(pago_em)::int from public.participantes), 0, 'e a linha do usuário fica sem pagamento');

select isnt(public.marcar_pagamento(:'ana', true), null, 'Ana paga');
select is(public.marcar_pagamento(:'ana', false), null, 'desfazer apaga a data');
select public.marcar_pagamento(:'ana', true);

-- Dia do pagamento (nulo = dia da aposta, 2026-10-14). Aposta à parte.
select public.salvar_aposta(tests.aposta('[
  {"nome":"Eu","eh_usuario":true},{"nome":"Bia"},{"nome":"Caio"}]')) as datada \gset
select id as eu2 from public.participantes where aposta_id = :'datada' and ordem = 1 \gset
select id as bia from public.participantes where aposta_id = :'datada' and ordem = 2 \gset
select id as caio from public.participantes where aposta_id = :'datada' and ordem = 3 \gset

select public.marcar_pagamento(:'bia', true);
select is((select data_pagamento from public.participantes where id = :'bia'), null::date,
  'sem data detalhada fica nulo');
select public.marcar_pagamento(:'bia', false);
select public.marcar_pagamento(:'bia', true, '2026-10-14');
select is((select data_pagamento from public.participantes where id = :'bia'), null::date,
  'data igual à da aposta vira nulo');
select public.marcar_pagamento(:'bia', false);
select throws_ok(format('select public.marcar_pagamento(%L, true, %L)', :'bia', '2026-10-13'),
  '22023', null, 'data antes da aposta é recusada');
select throws_ok(format('select public.marcar_pagamento(%L, true, %L)', :'bia',
  (now() at time zone 'America/Sao_Paulo')::date + 1), '22023', null, 'data futura é recusada');
select is((select count(pago_em)::int from public.participantes where id = :'bia'), 0,
  'data recusada não confirma o pagamento');
select throws_ok(format('select public.marcar_pagamento(%L, true, %L)', gen_random_uuid(),
  '2026-10-13'), 'P0002', null, 'participante inexistente vem antes da checagem de data');

select public.marcar_pagamento(:'bia', true, '2026-10-20');
select is((select data_pagamento from public.participantes where id = :'bia'), '2026-10-20'::date,
  'data depois da aposta é gravada');
select public.marcar_pagamento(:'bia', true, '2026-10-13');
select is((select data_pagamento from public.participantes where id = :'bia'), '2026-10-20'::date,
  'quem já está pago não muda, nem com data inválida');

select public.salvar_aposta(tests.aposta(jsonb_build_array(
  jsonb_build_object('id', :'eu2', 'nome', 'Eu', 'eh_usuario', true),
  jsonb_build_object('id', :'bia', 'nome', 'Bia'),
  jsonb_build_object('id', :'caio', 'nome', 'Caio')))
  || jsonb_build_object('data_aposta', '2026-10-15'), :'datada');
select is((select data_pagamento from public.participantes where id = :'bia'), '2026-10-20'::date,
  'editar mantém o dia do pagamento');

select public.salvar_aposta(tests.aposta(jsonb_build_array(
  jsonb_build_object('id', :'eu2', 'nome', 'Eu', 'eh_usuario', true),
  jsonb_build_object('id', :'bia', 'nome', 'Bia'),
  jsonb_build_object('id', :'caio', 'nome', 'Caio')))
  || jsonb_build_object('data_aposta', '2026-10-20'), :'datada');
select ok((select data_pagamento is null and pago_em is not null
  from public.participantes where id = :'bia'),
  'aposta movida para o dia do pagamento zera a data e mantém o pago');

select public.marcar_pagamento(:'caio', true, '2026-10-22');
select public.salvar_aposta(tests.aposta(jsonb_build_array(
  jsonb_build_object('id', :'eu2', 'nome', 'Eu', 'eh_usuario', true),
  jsonb_build_object('id', :'bia', 'nome', 'Bia'),
  jsonb_build_object('id', :'caio', 'nome', 'Caio')))
  || jsonb_build_object('data_aposta', '2026-10-25'), :'datada');
select ok((select data_pagamento is null and pago_em is not null
  from public.participantes where id = :'caio'),
  'aposta movida para depois do pagamento zera a data');

select public.marcar_pagamento(:'caio', false);
select public.marcar_pagamento(:'caio', true, '2026-10-26');
select public.marcar_pagamento(:'caio', false);
select ok((select data_pagamento is null and pago_em is null
  from public.participantes where id = :'caio'), 'desfazer limpa as duas colunas');
select throws_ok(format('update public.participantes set data_pagamento = %L where id = %L',
  '2026-10-26', :'caio'), '23514', null, 'a constraint recusa data sem pagamento');

-- Várias pessoas de uma vez
select public.marcar_pagamentos(array[:'bia', :'caio']::uuid[], false);
select public.marcar_pagamentos(array[:'bia', :'caio', :'bia']::uuid[], true, '2026-10-26');
select is((select count(*)::int from public.participantes
  where aposta_id = :'datada' and pago_em is not null and data_pagamento = '2026-10-26'), 2,
  'lote confirma todas com a mesma data');
select public.marcar_pagamentos(array[:'bia', :'caio']::uuid[], false);
select is((select count(pago_em)::int from public.participantes where aposta_id = :'datada'), 0,
  'lote desfaz todas');
select throws_ok(format('select public.marcar_pagamentos(array[%L, %L]::uuid[], true)', :'bia', :'eu2'),
  'P0002', null, 'uma pessoa inválida recusa o lote');
select is((select count(pago_em)::int from public.participantes where aposta_id = :'datada'), 0,
  'e nada do lote é gravado');

-- Isolamento
select tests.autenticar(:'b_id');
select throws_ok(format('select public.marcar_pagamento(%L, false)', :'ana'), 'P0002', null,
  'B não altera o pagamento na aposta de A');
select throws_ok(format('select public.marcar_pagamentos(array[%L]::uuid[], false)', :'ana'), 'P0002', null,
  'B não altera em lote o pagamento na aposta de A');
select public.salvar_aposta(tests.aposta(jsonb_build_array(
  jsonb_build_object('nome', 'Eu', 'eh_usuario', true),
  jsonb_build_object('id', :'ana', 'nome', 'Intrusa')))) as aposta_b \gset
select is((select count(*)::int from public.participantes where id = :'ana' or pago_em is not null), 0,
  'id de participante de outra aposta é ignorado');

reset role;
select isnt((select pago_em from public.participantes where id = :'ana'), null, 'o pagamento de A segue intacto');
set local role anon;
select throws_ok(format('select public.marcar_pagamento(%L, true)', :'ana'), '42501', null,
  'anon não executa a função');
select throws_ok(format('select public.marcar_pagamentos(array[%L]::uuid[], true)', :'ana'), '42501', null,
  'anon não executa a função em lote');
reset role;

select * from finish();
rollback;
