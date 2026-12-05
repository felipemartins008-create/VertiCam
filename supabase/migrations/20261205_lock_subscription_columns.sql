-- ============================================================================
-- VertiCam — Trava de assinatura (perfil, dados de treino e coletor de ML)
-- Migration: 20261205_lock_subscription_columns.sql
--
-- Problema corrigido: a política RLS "Users manage own profile" (FOR ALL) deixava
-- o próprio usuário fazer  update profiles set is_subscribed = true  pelo console
-- do navegador e liberar o PRO sem pagar.
--
-- Solução: um trigger BEFORE INSERT/UPDATE que, quando a escrita vem do app
-- (roles anon/authenticated), ignora qualquer valor enviado nas colunas de
-- assinatura. Só o servidor (service_role: webhook do Stripe e
-- /api/sync-subscription) ou o SQL Editor (postgres) conseguem alterá-las.
-- O app continua salvando normalmente o resto do perfil.
--
-- Cole e execute no SQL Editor do Supabase.
-- ============================================================================

-- 1. Colunas usadas pelo servidor (idempotente; já existem se a migration de 01/12 rodou)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS subscription_status TEXT DEFAULT 'inactive',
  ADD COLUMN IF NOT EXISTS subscription_plan TEXT,
  ADD COLUMN IF NOT EXISTS subscription_currency TEXT,
  ADD COLUMN IF NOT EXISTS subscription_current_period_end TIMESTAMPTZ;

-- 2. Novo perfil nasce SEM assinatura (antes o padrão era true)
ALTER TABLE public.profiles ALTER COLUMN is_subscribed SET DEFAULT false;

-- 3. Trigger de proteção
CREATE OR REPLACE FUNCTION public.protect_profile_subscription_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- current_user é o role da requisição PostgREST (função SECURITY INVOKER)
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_subscribed := false;
      NEW.subscription_status := 'inactive';
      NEW.stripe_customer_id := NULL;
      NEW.stripe_subscription_id := NULL;
      NEW.subscription_plan := NULL;
      NEW.subscription_currency := NULL;
      NEW.subscription_current_period_end := NULL;
      -- O e-mail do perfil é usado pelo webhook para achar o cliente: vem sempre do login
      NEW.email := COALESCE(auth.email(), NEW.email);
    ELSE
      NEW.is_subscribed := OLD.is_subscribed;
      NEW.subscription_status := OLD.subscription_status;
      NEW.stripe_customer_id := OLD.stripe_customer_id;
      NEW.stripe_subscription_id := OLD.stripe_subscription_id;
      NEW.subscription_plan := OLD.subscription_plan;
      NEW.subscription_currency := OLD.subscription_currency;
      NEW.subscription_current_period_end := OLD.subscription_current_period_end;
      -- Impede trocar o dono da linha ou o e-mail usado no vínculo com o Stripe
      NEW.user_id := OLD.user_id;
      NEW.email := COALESCE(auth.email(), OLD.email);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_subscription ON public.profiles;
CREATE TRIGGER trg_protect_profile_subscription
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_subscription_columns();

-- 4. A tabela de eventos do webhook continua só para o servidor (RLS sem políticas)
ALTER TABLE IF EXISTS public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. Só assinante ativo grava dados de treino
--    Mesmo que alguém force as telas pagas pelo navegador, o banco recusa salvar
--    avaliações, sessões, séries, saltos e auditorias. Leitura do próprio histórico
--    continua liberada (ex-assinante não perde os dados).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_active_subscriber()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND is_subscribed = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_subscriber() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_subscriber() TO authenticated, anon;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'official_evaluations',
    'workout_sessions',
    'workout_sets',
    'jump_tests',
    'athlete_adaptation_logs',
    'user_workouts'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Subscribers only insert" ON public.%I', t);
      EXECUTE format(
        'CREATE POLICY "Subscribers only insert" ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.is_active_subscriber())',
        t
      );
      EXECUTE format('DROP POLICY IF EXISTS "Subscribers only update" ON public.%I', t);
      EXECUTE format(
        'CREATE POLICY "Subscribers only update" ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.is_active_subscriber()) WITH CHECK (public.is_active_subscriber())',
        t
      );
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- 6. Coletor de ML: nada de envio anônimo
--    Antes qualquer pessoa (até sem login) podia encher a tabela e o bucket.
--    Agora só assinante logado (e o app só envia se o atleta deu permissão).
-- ============================================================================
REVOKE INSERT ON TABLE public.jump_training_samples FROM anon;

DROP POLICY IF EXISTS "Allow app to submit feet crop training samples" ON public.jump_training_samples;
CREATE POLICY "Allow app to submit feet crop training samples"
  ON public.jump_training_samples
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_subscriber() AND approved = false AND exported_at IS NULL);

DROP POLICY IF EXISTS "Allow app to upload feet crop strips" ON storage.objects;
CREATE POLICY "Allow app to upload feet crop strips"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'jump-training-crops' AND public.is_active_subscriber());

-- ============================================================================
-- 7. (OPCIONAL — leia antes de rodar) Zerar quem ganhou o PRO sem pagar.
--    Até hoje TODO cadastro nascia com is_subscribed = true. Não é obrigatório
--    rodar isto: o app novo chama /api/sync-subscription a cada abertura e
--    corrige sozinho o status de quem tem e-mail confirmado, consultando o Stripe.
--    Se quiser zerar já, rode o bloco abaixo (quem pagou volta a ter acesso
--    na próxima abertura do app, via Stripe).
--
-- UPDATE public.profiles
--    SET is_subscribed = false, subscription_status = 'inactive'
--  WHERE stripe_customer_id IS NULL
--    AND lower(email) NOT IN ('felipemartins008@gmail.com', 'feh97@hotmail.com', 'minakauan4@gmail.com');
-- ============================================================================
