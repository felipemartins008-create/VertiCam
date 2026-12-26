-- Segurança (26/12/2026): a pasta de recortes de salto só aceita JPEG de até 2 MB,
-- no formato <pasta-da-data>/<arquivo>.jpg que o app usa (src/services/jumpTrainingCollector.ts).
UPDATE storage.buckets
SET file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg']
WHERE id = 'jump-training-crops';

DROP POLICY IF EXISTS "Allow app to upload feet crop strips" ON storage.objects;
CREATE POLICY "Allow app to upload feet crop strips"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'jump-training-crops'
    AND public.is_active_subscriber()
    AND lower(name) LIKE '%.jpg'
    AND array_length(storage.foldername(name), 1) = 1
  );
