-- Menu do app: o item WhatsApp aparece para quem já tem algum item da área (a regra de quem vê é a
-- mesma da 0077; só a consulta muda). Uma chamada só, com três "exists" pelo índice do dono, no lugar
-- de três consultas em toda navegação. Roda com a RLS de quem chama: só olha o que é dele.

create or replace function tem_itens_whatsapp() returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (select 1 from respostas_prontas where owner_id = auth.uid())
    or exists (select 1 from midias where owner_id = auth.uid())
    or exists (select 1 from sequencias where owner_id = auth.uid())
  )
$$;

revoke execute on function tem_itens_whatsapp() from public, anon;
grant execute on function tem_itens_whatsapp() to authenticated;
