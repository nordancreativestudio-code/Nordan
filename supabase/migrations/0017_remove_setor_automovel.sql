-- 0017 · Remove o setor "Automóvel e mecânica" do CRM (idempotente).
delete from public.leads  where setor = 'Automóvel e mecânica' and cliente_id is null;
delete from public.opcoes where lista = 'lead_setor' and valor = 'Automóvel e mecânica';
