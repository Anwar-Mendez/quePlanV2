-- Administrador únicamente. El cron ejecuta esta misma función cada minuto.
-- Para reintento manual de un lugar agotado: SELECT public.invalidar_embedding('<UUID>'::uuid);
SELECT public.despachar_embeddings('https://trwzekuhympmhtqejwui.supabase.co/functions/v1/generar-embedding-lugar');
