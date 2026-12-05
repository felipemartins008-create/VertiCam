-- ============================================================================
-- VertiCam — Ajustes de segurança e limpeza de políticas (aplicada em 05/12/2026)
-- ============================================================================
ALTER FUNCTION public.protect_profile_subscription_columns() SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.is_active_subscriber() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_collective_strategy_ranking(text, text) FROM anon;

-- Políticas antigas idênticas às atuais (criadas fora das migrations)
DROP POLICY IF EXISTS "Acesso próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Acesso próprios testes de salto" ON public.jump_tests;
DROP POLICY IF EXISTS "Acesso próprios treinos concluidos" ON public.user_workouts;
DROP POLICY IF EXISTS "Acesso própria assinatura" ON public.subscriptions;

-- Índice duplicado (a constraint UNIQUE profiles_user_id_key já cobre user_id)
DROP INDEX IF EXISTS public.idx_profiles_user_id_unique;

CREATE INDEX IF NOT EXISTS idx_jump_tests_user_id ON public.jump_tests (user_id);
CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise_id ON public.workout_sets (exercise_id);
CREATE INDEX IF NOT EXISTS idx_user_workouts_user_id ON public.user_workouts (user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions (user_id);
