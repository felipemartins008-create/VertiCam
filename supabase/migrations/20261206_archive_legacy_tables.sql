-- Tabelas antigas sem uso pelo app (vazias, exceto workout_programs com 4 linhas de exemplo).
-- Movidas para o schema "archive", que não é exposto pela API. Reverter:
--   ALTER TABLE archive.<tabela> SET SCHEMA public;
CREATE SCHEMA IF NOT EXISTS archive;
REVOKE ALL ON SCHEMA archive FROM anon, authenticated;
ALTER TABLE public.user_workouts SET SCHEMA archive;
ALTER TABLE public.exercises SET SCHEMA archive;
ALTER TABLE public.workout_programs SET SCHEMA archive;
ALTER TABLE public.subscriptions SET SCHEMA archive;
