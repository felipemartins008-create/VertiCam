-- Auditoria 2026-12-06
-- 1) Contas cortesia com estado coerente (ativo / comp)
-- 2) Permissões de tabela mínimas (RLS continua sendo a regra principal)
-- 3) profiles.user_id obrigatório

-- 1) Cortesia
UPDATE public.profiles
   SET subscription_status = 'active',
       subscription_plan = 'comp',
       updated_at = now()
 WHERE is_subscribed = true
   AND stripe_subscription_id IS NULL
   AND lower(email) IN ('felipemartins008@gmail.com', 'feh97@hotmail.com', 'minakauan4@gmail.com');

-- 2) Visitante sem login (anon): nenhuma escrita, só leitura do catálogo de exercícios
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.training_exercises TO anon;

-- Usuário logado: sem TRUNCATE / REFERENCES / TRIGGER
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Eventos do Stripe: só o servidor (service role)
REVOKE ALL ON public.stripe_webhook_events FROM anon, authenticated;

-- Tabelas novas criadas pelo postgres não nascem mais graváveis por anon
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon;

-- 3) user_id obrigatório no perfil
ALTER TABLE public.profiles ALTER COLUMN user_id SET NOT NULL;
