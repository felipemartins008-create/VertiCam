-- ============================================================================
-- VertiCam Adaptive Intelligence, Security Hardening & Forensic Audit Schema
-- Migration: 20261126_adaptive_intelligence.sql (FINAL BLINDADO)
-- ============================================================================

-- 0. HARDENING DE SEGURANÇA E INTEGRIDADE (CORRIGE POLÍTICAS ANTIGAS + UPSERT)
-- Remove eventuais duplicatas antigas de profiles por user_id mantendo a mais recente
DELETE FROM public.profiles p
USING (
  SELECT id,
         ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC) AS rn
  FROM public.profiles
  WHERE user_id IS NOT NULL
) dup
WHERE p.id = dup.id AND dup.rn > 1;

-- Índice único NÃO-parcial (obrigatório para PostgREST upsert onConflict: 'user_id')
DROP INDEX IF EXISTS public.idx_profiles_user_id_unique;
CREATE UNIQUE INDEX idx_profiles_user_id_unique
  ON public.profiles (user_id);

DROP POLICY IF EXISTS "Profili utente" ON public.profiles;
DROP POLICY IF EXISTS "Users manage own profile" ON public.profiles;
CREATE POLICY "Users manage own profile"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Jump tests utente" ON public.jump_tests;
DROP POLICY IF EXISTS "Users manage own jump tests" ON public.jump_tests;
CREATE POLICY "Users manage own jump tests"
  ON public.jump_tests
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Workouts utente" ON public.user_workouts;
DROP POLICY IF EXISTS "Users manage own user workouts" ON public.user_workouts;
CREATE POLICY "Users manage own user workouts"
  ON public.user_workouts
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Sottoscrizioni utente" ON public.subscriptions;
DROP POLICY IF EXISTS "Users read own subscriptions" ON public.subscriptions;
CREATE POLICY "Users read own subscriptions"
  ON public.subscriptions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- RLS mais estrita em workout_sets: garante que session_id também pertence ao usuário
DROP POLICY IF EXISTS "Users manage own workout sets" ON public.workout_sets;
CREATE POLICY "Users manage own workout sets"
  ON public.workout_sets
  FOR ALL
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.workout_sessions ws
      WHERE ws.id = session_id AND ws.user_id = (SELECT auth.uid())
    )
  );

-- 1. EXTENSÃO ADAPTATIVA EM PROFILES (ESTRATÉGIA + EXPIRAÇÃO + OPL POR EQUIPAMENTO)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_strategy TEXT NOT NULL DEFAULT 'opl_standard'
    CHECK (active_strategy IN (
      'opl_standard',
      'opl_heavy_strength',
      'opl_light_velocity',
      'contrast_pape',
      'deload_supercomp',
      'tendon_rebuild'
    )),
  ADD COLUMN IF NOT EXISTS strategy_params JSONB NOT NULL DEFAULT '{}'::JSONB,
  ADD COLUMN IF NOT EXISTS strategy_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS opl_by_equipment JSONB NOT NULL DEFAULT '{}'::JSONB,
  ADD COLUMN IF NOT EXISTS last_audit_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_session_completed_at TIMESTAMPTZ;

-- 2. COLUNAS EXTRAS EM WORKOUT_SESSIONS E WORKOUT_SETS (48H OVERRIDE + REPS MANUAIS)
ALTER TABLE public.workout_sessions
  ADD COLUMN IF NOT EXISTS rest_48h_override BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.workout_sets
  ADD COLUMN IF NOT EXISTS has_manual_reps BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS camera_fps_detected NUMERIC(5,1);

-- 3. MEMÓRIA ADAPTATIVA (RAIO-X FORENSE DE CADA CICLO OU MICROAUDITORIA)
CREATE TABLE IF NOT EXISTS public.athlete_adaptation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  previous_strategy TEXT NOT NULL CHECK (previous_strategy IN (
    'opl_standard',
    'opl_heavy_strength',
    'opl_light_velocity',
    'contrast_pape',
    'deload_supercomp',
    'tendon_rebuild'
  )),
  next_strategy TEXT NOT NULL CHECK (next_strategy IN (
    'opl_standard',
    'opl_heavy_strength',
    'opl_light_velocity',
    'contrast_pape',
    'deload_supercomp',
    'tendon_rebuild'
  )),
  outcome TEXT NOT NULL CHECK (outcome IN ('responder', 'plateau', 'regressed')),
  root_cause_code TEXT NOT NULL,
  is_micro_audit BOOLEAN NOT NULL DEFAULT FALSE,
  cmj_start_cm NUMERIC(5,1),
  cmj_end_cm NUMERIC(5,1),
  cmj_delta_cm NUMERIC(5,1) NOT NULL DEFAULT 0,
  sj_delta_cm NUMERIC(5,1) NOT NULL DEFAULT 0,
  eur_profile TEXT CHECK (eur_profile IN ('elastic', 'balanced', 'strength')),
  sessions_completed INTEGER NOT NULL DEFAULT 0,
  total_sets_analyzed INTEGER NOT NULL DEFAULT 0,
  avg_readiness_pct NUMERIC(5,1),
  avg_knee_pain NUMERIC(4,2),
  pct_sets_in_opl_zone NUMERIC(5,1),
  pct_sets_stopped_fatigue NUMERIC(5,1),
  forensic_report JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (period_end >= period_start)
);

CREATE INDEX IF NOT EXISTS idx_adaptation_logs_user_date
  ON public.athlete_adaptation_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_adaptation_logs_collective
  ON public.athlete_adaptation_logs (eur_profile, root_cause_code, previous_strategy, outcome);

ALTER TABLE public.athlete_adaptation_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own adaptation logs" ON public.athlete_adaptation_logs;
CREATE POLICY "Users manage own adaptation logs"
  ON public.athlete_adaptation_logs
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 4. FUNÇÃO SEGURA DE INTELIGÊNCIA COLETIVA (ANONIMIZADA, SEM VIÉS DE SELEÇÃO)
-- Compara apenas estratégias usadas em atletas do MESMO perfil EUR e MESMA causa raiz,
-- exigindo no mínimo 10 ciclos reais por estratégia para garantir privacidade e rigor estatístico.
DROP VIEW IF EXISTS public.strategy_effectiveness_stats;

CREATE OR REPLACE FUNCTION public.get_collective_strategy_ranking(
  p_eur_profile TEXT,
  p_root_cause TEXT DEFAULT NULL
)
RETURNS TABLE (
  strategy TEXT,
  sample_size BIGINT,
  avg_cmj_gain_cm NUMERIC,
  avg_sj_gain_cm NUMERIC,
  responder_rate_pct NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    previous_strategy AS strategy,
    COUNT(*) AS sample_size,
    ROUND(AVG(cmj_delta_cm)::NUMERIC, 2) AS avg_cmj_gain_cm,
    ROUND(AVG(sj_delta_cm)::NUMERIC, 2) AS avg_sj_gain_cm,
    ROUND(
      (COUNT(*) FILTER (WHERE outcome = 'responder')::NUMERIC / NULLIF(COUNT(*), 0)) * 100,
      1
    ) AS responder_rate_pct
  FROM public.athlete_adaptation_logs
  WHERE sessions_completed >= 4
    AND is_micro_audit = FALSE
    AND eur_profile = p_eur_profile
    AND (p_root_cause IS NULL OR root_cause_code = p_root_cause)
  GROUP BY previous_strategy
  HAVING COUNT(*) >= 10
  ORDER BY AVG(cmj_delta_cm) DESC;
$$;

REVOKE ALL ON FUNCTION public.get_collective_strategy_ranking(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_collective_strategy_ranking(TEXT, TEXT) TO authenticated;
