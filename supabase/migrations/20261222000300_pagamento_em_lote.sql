-- Divisão: confirmar (ou desfazer) o pagamento de várias pessoas de uma vez, tudo ou nada.
-- As regras (dono, data, quem já está pago) são as de `marcar_pagamento`, pessoa a pessoa.
create function public.marcar_pagamentos(p_participante_ids uuid[], p_pago boolean, p_data date default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  -- Ordem fixa: duas confirmações simultâneas não travam uma à outra.
  for v_id in select distinct x from unnest(p_participante_ids) as x order by x loop
    perform public.marcar_pagamento(v_id, p_pago, p_data);
  end loop;
end $$;

revoke all on function public.marcar_pagamentos(uuid[], boolean, date) from public, anon;
grant execute on function public.marcar_pagamentos(uuid[], boolean, date) to authenticated;
