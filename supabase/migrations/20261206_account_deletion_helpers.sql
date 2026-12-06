-- Exclusão de conta: apaga as amostras de treino da IA enviadas pelo usuário e devolve
-- os caminhos das imagens (o servidor apaga os arquivos pela API do Storage).
CREATE OR REPLACE FUNCTION public.purge_user_training_samples(p_user uuid)
RETURNS SETOF text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  paths text[];
BEGIN
  SELECT coalesce(array_agg(o.name), '{}') INTO paths
    FROM storage.objects o
   WHERE o.bucket_id = 'jump-training-crops' AND o.owner = p_user;
  DELETE FROM public.jump_training_samples WHERE strip_path = ANY(paths);
  RETURN QUERY SELECT unnest(paths);
END;
$$;
REVOKE ALL ON FUNCTION public.purge_user_training_samples(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_user_training_samples(uuid) TO service_role;
