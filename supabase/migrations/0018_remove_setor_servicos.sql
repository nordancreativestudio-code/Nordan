-- 0018 · Remove o setor "Serviços e imobiliário" do CRM (idempotente).
delete from public.leads  where setor = 'Serviços e imobiliário' and cliente_id is null;
delete from public.opcoes where lista = 'lead_setor' and valor = 'Serviços e imobiliário';
