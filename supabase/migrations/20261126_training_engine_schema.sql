-- ============================================================================
-- VertiCam Training Engine Schema & Curated Exercise Catalog
-- Migration: 20261126_training_engine_schema.sql
-- ============================================================================

-- 1. EXTENSÃO DA TABELA PROFILES (sincronização na nuvem do estado do atleta)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS leg_length_cm NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS workout_days SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
  ADD COLUMN IF NOT EXISTS has_completed_initial_evaluation BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS next_evaluation_date DATE,
  ADD COLUMN IF NOT EXISTS baseline_cmj_cm NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS baseline_sj_cm NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS current_eur_ratio NUMERIC(4,2),
  ADD COLUMN IF NOT EXISTS calibrated_opl_kg NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS completed_sessions_count INTEGER NOT NULL DEFAULT 0;

-- 2. TABELA DE CATÁLOGO DE EXERCÍCIOS (100% IMPULSÃO + PROTEÇÃO PATELAR)
CREATE TABLE IF NOT EXISTS public.training_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  block_type TEXT NOT NULL CHECK (block_type IN ('activation', 'opl_main', 'eur_complement', 'knee_isometric')),
  eur_profile TEXT NOT NULL CHECK (eur_profile IN ('elastic', 'balanced', 'strength', 'all')),
  equipment TEXT NOT NULL CHECK (equipment IN ('barbell', 'dumbbells', 'homemade', 'none')),
  min_level TEXT NOT NULL DEFAULT 'beginner' CHECK (min_level IN ('beginner', 'intermediate', 'advanced')),
  knee_impact TEXT NOT NULL CHECK (knee_impact IN ('zero', 'low', 'medium', 'high')),
  rotation_group TEXT NOT NULL DEFAULT 'A' CHECK (rotation_group IN ('A', 'B', 'C')),
  uses_camera BOOLEAN NOT NULL DEFAULT FALSE,
  default_sets SMALLINT NOT NULL DEFAULT 3 CHECK (default_sets BETWEEN 1 AND 8),
  default_reps SMALLINT NOT NULL DEFAULT 5 CHECK (default_reps BETWEEN 1 AND 60),
  default_rest_sec SMALLINT NOT NULL DEFAULT 120 CHECK (default_rest_sec BETWEEN 15 AND 300),
  i18n_key TEXT NOT NULL,
  demo_video_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_training_exercises_filter
  ON public.training_exercises (block_type, eur_profile, equipment)
  WHERE is_active = TRUE;

ALTER TABLE public.training_exercises ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read active training exercises" ON public.training_exercises;
CREATE POLICY "Authenticated users can read active training exercises"
  ON public.training_exercises
  FOR SELECT
  TO authenticated, anon
  USING (is_active = TRUE);

-- 3. TABELA DE AVALIAÇÕES OFICIAIS (30 DIAS — GRÁFICO CMJ + SJ)
CREATE TABLE IF NOT EXISTS public.official_evaluations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cmj_best_cm NUMERIC(5,1) NOT NULL CHECK (cmj_best_cm > 0 AND cmj_best_cm < 160),
  sj_best_cm NUMERIC(5,1) NOT NULL CHECK (sj_best_cm > 0 AND sj_best_cm < 160),
  eur_ratio NUMERIC(4,2) NOT NULL CHECK (eur_ratio > 0 AND eur_ratio < 5),
  eur_profile TEXT NOT NULL CHECK (eur_profile IN ('elastic', 'balanced', 'strength')),
  cmj_attempts_cm JSONB NOT NULL DEFAULT '[]'::JSONB,
  sj_attempts_cm JSONB NOT NULL DEFAULT '[]'::JSONB,
  cmj_flight_sec NUMERIC(5,3),
  sj_flight_sec NUMERIC(5,3),
  is_recalibration BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_official_evals_user_active_date
  ON public.official_evaluations (user_id, evaluated_at ASC)
  WHERE is_active = TRUE;

ALTER TABLE public.official_evaluations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own official evaluations" ON public.official_evaluations;
CREATE POLICY "Users manage own official evaluations"
  ON public.official_evaluations
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 4. TABELA DE SESSÕES DE TREINO (PRÉ-TREINO + PRONTIDÃO + PRESCRIÇÃO)
CREATE TABLE IF NOT EXISTS public.workout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'aborted')),
  equipment_used TEXT NOT NULL CHECK (equipment_used IN ('barbell', 'dumbbells', 'homemade', 'none')),
  knee_pain_score SMALLINT NOT NULL DEFAULT 0 CHECK (knee_pain_score BETWEEN 0 AND 10),
  checkin_cmj_cm NUMERIC(5,1) CHECK (checkin_cmj_cm IS NULL OR (checkin_cmj_cm > 0 AND checkin_cmj_cm < 160)),
  reference_cmj_cm NUMERIC(5,1),
  readiness_pct NUMERIC(5,1),
  readiness_zone TEXT NOT NULL DEFAULT 'GREEN' CHECK (readiness_zone IN ('GREEN', 'YELLOW', 'RED')),
  foundation_mode BOOLEAN NOT NULL DEFAULT FALSE,
  eur_profile_snapshot TEXT CHECK (eur_profile_snapshot IN ('elastic', 'balanced', 'strength')),
  prescribed_opl_kg NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (prescribed_opl_kg >= 0),
  final_opl_kg NUMERIC(5,1) CHECK (final_opl_kg IS NULL OR final_opl_kg >= 0),
  total_valid_jumps INTEGER NOT NULL DEFAULT 0 CHECK (total_valid_jumps >= 0),
  prescription_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_date
  ON public.workout_sessions (user_id, started_at DESC);

ALTER TABLE public.workout_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own workout sessions" ON public.workout_sessions;
CREATE POLICY "Users manage own workout sessions"
  ON public.workout_sessions
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 5. TABELA DE SÉRIES E SALTOS REAIS (TELEMETRIA DA CÂMERA + AUTO-AJUSTE)
CREATE TABLE IF NOT EXISTS public.workout_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.workout_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exercise_id UUID NOT NULL REFERENCES public.training_exercises(id) ON DELETE RESTRICT,
  block_type TEXT NOT NULL CHECK (block_type IN ('activation', 'opl_main', 'eur_complement', 'knee_isometric')),
  set_number SMALLINT NOT NULL CHECK (set_number BETWEEN 1 AND 12),
  load_kg NUMERIC(5,1) NOT NULL DEFAULT 0 CHECK (load_kg >= 0),
  reps_completed SMALLINT NOT NULL DEFAULT 0 CHECK (reps_completed >= 0),
  best_jump_cm NUMERIC(5,1),
  avg_jump_cm NUMERIC(5,1),
  velocity_loss_pct NUMERIC(5,1),
  stopped_by_fatigue BOOLEAN NOT NULL DEFAULT FALSE,
  suggested_next_load_kg NUMERIC(5,1),
  adjustment_accepted BOOLEAN,
  reps_data JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workout_sets_session
  ON public.workout_sets (session_id, set_number);

CREATE INDEX IF NOT EXISTS idx_workout_sets_user_recent
  ON public.workout_sets (user_id, created_at DESC);

ALTER TABLE public.workout_sets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own workout sets" ON public.workout_sets;
CREATE POLICY "Users manage own workout sets"
  ON public.workout_sets
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 6. SEED INICIAL: CATÁLOGO CURADO DE EXERCÍCIOS (100% IMPULSÃO, ZERO MUSCULAÇÃO, ZERO BOX JUMP SUBINDO)
INSERT INTO public.training_exercises (
  slug, block_type, eur_profile, equipment, min_level, knee_impact,
  rotation_group, uses_camera, default_sets, default_reps, default_rest_sec, i18n_key
) VALUES
  -- Ativação rápida (pré-treino)
  ('ankle_hip_mobility_flow', 'activation', 'all', 'none', 'beginner', 'zero', 'A', FALSE, 1, 10, 30, 'ex.ankle_hip_mobility_flow'),
  ('submax_cmj_priming',      'activation', 'all', 'none', 'beginner', 'low',  'A', FALSE, 2, 4,  45, 'ex.submax_cmj_priming'),

  -- Núcleo Principal OPL (~20 cm) por equipamento + Modo Fundação (< 24 cm)
  ('barbell_jump_squat',      'opl_main', 'all', 'barbell',   'beginner', 'medium', 'A', TRUE, 4, 5, 150, 'ex.barbell_jump_squat'),
  ('dumbbell_jump_squat',     'opl_main', 'all', 'dumbbells', 'beginner', 'medium', 'A', TRUE, 4, 5, 150, 'ex.dumbbell_jump_squat'),
  ('homemade_jump_squat',     'opl_main', 'all', 'homemade',  'beginner', 'medium', 'A', TRUE, 4, 5, 150, 'ex.homemade_jump_squat'),
  ('foundation_cmj_free',     'opl_main', 'all', 'none',      'beginner', 'low',    'A', TRUE, 4, 5, 120, 'ex.foundation_cmj_free'),

  -- Complementar EUR < 1.10 (Déficit Elástico / Reativo)
  ('pogo_jumps',              'eur_complement', 'elastic', 'none', 'beginner',     'medium', 'A', FALSE, 3, 8,  90,  'ex.pogo_jumps'),
  ('drop_jump_low_step',      'eur_complement', 'elastic', 'none', 'intermediate', 'high',   'B', TRUE,  3, 4,  120, 'ex.drop_jump_low_step'),
  ('continuous_rebound_cmj',  'eur_complement', 'elastic', 'none', 'intermediate', 'high',   'C', TRUE,  3, 4,  120, 'ex.continuous_rebound_cmj'),

  -- Complementar 1.10 <= EUR <= 1.20 (Equilibrado — Contraste / PAPE)
  ('max_free_cmj_pape',       'eur_complement', 'balanced', 'none', 'beginner',     'medium', 'A', TRUE, 3, 4, 120, 'ex.max_free_cmj_pape'),
  ('approach_vertical_jump',  'eur_complement', 'balanced', 'none', 'intermediate', 'high',   'B', TRUE, 3, 4, 120, 'ex.approach_vertical_jump'),

  -- Complementar EUR > 1.20 (Déficit de Força Concêntrica)
  ('squat_jump_pause_2s',     'eur_complement', 'strength', 'none', 'beginner',     'low',    'A', TRUE, 3, 5, 120, 'ex.squat_jump_pause_2s'),
  ('split_squat_jump',        'eur_complement', 'strength', 'none', 'intermediate', 'medium', 'B', FALSE, 3, 4, 120, 'ex.split_squat_jump'),

  -- Proteção Patelar / Isometria Analgésica (dor 4-6 ou bloqueio 7-10)
  ('wall_sit_iso_60',         'knee_isometric', 'all', 'none', 'beginner', 'zero', 'A', FALSE, 3, 45, 90, 'ex.wall_sit_iso_60')
ON CONFLICT (slug) DO UPDATE SET
  block_type = EXCLUDED.block_type,
  eur_profile = EXCLUDED.eur_profile,
  equipment = EXCLUDED.equipment,
  min_level = EXCLUDED.min_level,
  knee_impact = EXCLUDED.knee_impact,
  rotation_group = EXCLUDED.rotation_group,
  uses_camera = EXCLUDED.uses_camera,
  default_sets = EXCLUDED.default_sets,
  default_reps = EXCLUDED.default_reps,
  default_rest_sec = EXCLUDED.default_rest_sec,
  i18n_key = EXCLUDED.i18n_key,
  is_active = TRUE;
