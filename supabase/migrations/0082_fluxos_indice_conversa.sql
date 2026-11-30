-- Fluxos: a 0081 trocou o índice "uma execução ativa por conversa" pelo índice por pessoa
-- (conversa_chave). A chave de uma mesma conversa pode mudar com o tempo (o número do @lid aparece
-- depois), então os dois valem juntos: uma execução ativa por conversa E uma por pessoa.

create unique index if not exists fluxo_execucoes_uma_por_conversa on fluxo_execucoes (owner_id, conversa)
  where estado in ('rodando', 'esperando', 'aguardando', 'pausada');
