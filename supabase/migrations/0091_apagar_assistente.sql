-- O assistente no WhatsApp foi removido do produto (decisão do dono). Apaga as tabelas e as
-- funções que só ele usava. A extensão do WhatsApp não é afetada.
-- Rodar na produção só depois que o código sem o assistente estiver no ar.
drop table if exists whatsapp_acoes;
drop table if exists whatsapp_conversas;
drop table if exists whatsapp_codigos;
drop table if exists whatsapp_liberados;
drop table if exists whatsapp_vinculos;

drop function if exists buscar_produtos_parecidos(uuid, text, integer);
drop function if exists receber_parcela_como(uuid, uuid, numeric, date);
drop function if exists registrar_entrada_estoque_como(uuid, uuid, uuid, integer, numeric, date, text, boolean);
drop function if exists registrar_saida_estoque_como(uuid, uuid, uuid, integer, text, date, text);
drop function if exists resumo_caixa_como(uuid, date, date);
drop function if exists saldo_caixa_como(uuid, date);
