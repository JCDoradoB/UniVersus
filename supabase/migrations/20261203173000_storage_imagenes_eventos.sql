BEGIN;

DROP POLICY IF EXISTS gestores_subir_imagenes_eventos ON storage.objects;
CREATE POLICY gestores_subir_imagenes_eventos
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'imagenes-eventos'
    AND public.es_gestor_inscripciones()
  );

COMMIT;
