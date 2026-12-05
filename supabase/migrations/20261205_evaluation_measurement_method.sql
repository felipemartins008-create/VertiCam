-- Método de cálculo da altura de cada avaliação oficial (aplicada em 05/12/2026).
-- 'flight_time' = método antigo (g·t²/8, superestima 2–4 cm); 'takeoff_velocity' = parábola do quadril.
ALTER TABLE public.official_evaluations
  ADD COLUMN IF NOT EXISTS measurement_method text NOT NULL DEFAULT 'flight_time'
  CHECK (measurement_method IN ('flight_time', 'takeoff_velocity'));
