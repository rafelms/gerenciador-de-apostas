-- fn_admin_aposta_certa: só admin com MFA; confere as apostas contra os OUTROS concursos
-- e devolve só números (nunca as dezenas do usuário).
begin;
create extension if not exists pgtap with schema extensions;

create schema tests;

create function tests.criar_usuario(p_email text, p_nome text, p_papel public.papel_usuario default 'membro')
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, jsonb_build_object('nome', p_nome));
  update public.profiles set papel = p_papel where id = v_id;
  return v_id;
end $$;

create function tests.autenticar(p_id uuid, p_aal text default 'aal1')
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.sair() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create function tests.aposta(p_slug text, p_concurso int, p_data date, p_dezenas int[])
returns jsonb language sql as $$
  select jsonb_build_object(
    'modalidade_slug', p_slug, 'tipo', 'simples',
    'concurso_inicial', p_concurso, 'qtd_concursos', 1, 'data_aposta', p_data,
    'valor_pago_centavos', 300, 'jogos', jsonb_build_array(to_jsonb(p_dezenas)),
    'participantes', '[]'::jsonb)
$$;

grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

select tests.criar_usuario('admin@teste.local', 'Admin', 'admin') as admin_id \gset
select tests.criar_usuario('a@teste.local', 'Usuária A') as a_id \gset
select tests.criar_usuario('b@teste.local', 'Usuário B') as b_id \gset
select id as lotomania_id from public.modalidades where slug = 'lotomania' \gset
select id as mega_id from public.modalidades where slug = 'megasena' \gset

-- Lotomania (0–99): o seed tem o 2989; aqui entram mais três concursos fictícios.
--   2990: 20 pares de 0 a 38      → o jogo 0..49 acerta 20 (prêmio máximo)
--   2991: 10 em 0..49 + 10 em 64+ → o jogo 0..49 acerta 10 (as dezenas 64+ não contam)
--   2992: 20 dezenas de 50 a 99   → o jogo 0..49 acerta 0 (faixa "nenhum acerto")
insert into public.concursos (modalidade_id, numero, data_sorteio, dezenas, fonte) values
  (:lotomania_id, 2990, '2026-10-13', (select array_agg(d)::smallint[] from generate_series(0, 38, 2) d), 'manual'),
  (:lotomania_id, 2991, '2026-10-15',
   (select array_agg(d)::smallint[] from (select generate_series(1, 19, 2) union all select generate_series(64, 82, 2)) x(d)), 'manual'),
  (:lotomania_id, 2992, '2026-10-17', (select array_agg(d)::smallint[] from generate_series(51, 89, 2) d), 'manual');

-- A1: jogo 0..49 no 2989 (acertou 11 lá). A2: jogo 50..99 no 2990 (acertou 0 lá).
select tests.autenticar(:'a_id');
select public.salvar_aposta(tests.aposta('lotomania', 2989, '2026-10-09',
  (select array_agg(d) from generate_series(0, 49) d)));
select public.salvar_aposta(tests.aposta('lotomania', 2990, '2026-10-12',
  (select array_agg(d) from generate_series(50, 99) d)));

-- B: 21 apostas na Mega, para testar o limite.
select tests.autenticar(:'b_id');
select public.salvar_aposta(tests.aposta('megasena', 3069, ('2026-09-01'::date + i), '{1,2,3,4,5,6}'))
from generate_series(1, 21) i;
select tests.sair();

select plan(14);

-- Acesso ----------------------------------------------------------------------
select tests.autenticar(:'a_id', 'aal2');
select throws_ok(format('select * from public.fn_admin_aposta_certa(%L, %s::smallint, 20)', :'a_id', :lotomania_id),
  '42501', 'acesso negado', 'membro chamando fn_admin_aposta_certa recebe 42501');

select tests.autenticar(:'admin_id', 'aal1');
select throws_ok(format('select * from public.fn_admin_aposta_certa(%L, %s::smallint, 20)', :'a_id', :lotomania_id),
  '42501', 'acesso negado', 'admin sem MFA (aal1) recebe 42501');

select tests.sair();
select ok(not has_function_privilege('anon', 'public.fn_admin_aposta_certa(uuid, smallint, int)', 'execute'),
  'anon não executa fn_admin_aposta_certa');
select ok(pg_get_function_result('public.fn_admin_aposta_certa(uuid, smallint, int)'::regprocedure) !~ 'dezenas',
  'o retorno não tem coluna de dezenas');

-- Limite ------------------------------------------------------------------------
select tests.autenticar(:'admin_id', 'aal2');
select throws_ok(format('select * from public.fn_admin_aposta_certa(%L, %s::smallint, 19)', :'a_id', :lotomania_id),
  '22023', 'Escolha entre 20 e 200 apostas', 'menos de 20 apostas é recusado');
select throws_ok(format('select * from public.fn_admin_aposta_certa(%L, %s::smallint, 201)', :'a_id', :lotomania_id),
  '22023', 'Escolha entre 20 e 200 apostas', 'mais de 200 apostas é recusado');
select is(
  (select count(*)::int from public.fn_admin_aposta_certa(:'b_id', :mega_id::smallint, 20)),
  20, 'devolve no máximo o limite pedido (B tem 21 apostas)');
select is(
  (select count(*)::int from public.fn_admin_aposta_certa(:'b_id', :lotomania_id::smallint, 20)),
  0, 'só a modalidade escolhida');

-- Cálculo ----------------------------------------------------------------------
create temp table r as
  select * from public.fn_admin_aposta_certa(:'a_id', :lotomania_id::smallint, 20);

select results_eq(
  'select concurso_inicial, qtd_jogos, acertos_proprio, melhor_acertos, qtd_concursos_melhor, concursos_melhor, concursos_comparados from r order by concurso_inicial',
  $$values (2989, 1, 11, 20, 1, '{2990}'::int[], 3),
           (2990, 1, 0, 20, 1, '{2992}'::int[], 3)$$,
  'acertos no próprio concurso e o melhor em outro');
select is((select faixas from r where concurso_inicial = 2989), '{"0": 1, "20": 1}'::jsonb,
  'faixas de prêmio por nº de concursos (jogo 0..49: 20 no 2990, 0 no 2992)');
select is((select faixas from r where concurso_inicial = 2990), '{"20": 1}'::jsonb,
  'dezenas acima de 63 contam certo (jogo 50..99: 20 no 2992)');

-- Mega: as apostas de B (1..6) acertam 1 no 3069 (o 3) e 1 no 3068 do seed (o 5).
select results_eq(
  format('select acertos_proprio, melhor_acertos, concursos_melhor, faixas from public.fn_admin_aposta_certa(%L, %s::smallint, 20) limit 1', :'b_id', :mega_id),
  $$values (1, 1, '{3068}'::int[], '{}'::jsonb)$$,
  'Mega: sem faixa de prêmio, as faixas vêm vazias');

-- Admin continua sem ler as tabelas do usuário direto.
select is((select count(*)::int from public.aposta_jogos), 0, 'admin (aal2) não lê aposta_jogos de outro usuário');

-- Usuário sem apostas na modalidade.
select is(
  (select count(*)::int from public.fn_admin_aposta_certa(:'admin_id', :lotomania_id::smallint, 200)),
  0, 'usuário sem apostas: lista vazia');

select * from finish();
rollback;
