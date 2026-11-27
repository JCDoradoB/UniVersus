CREATE TABLE IF NOT EXISTS public.notificaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  evento_id uuid NOT NULL REFERENCES public.torneos(id) ON DELETE CASCADE,
  mensaje text NOT NULL CHECK (length(btrim(mensaje)) > 0),
  leida boolean NOT NULL DEFAULT false,
  fecha_creacion timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notificaciones_usuario_no_leidas_idx
  ON public.notificaciones (usuario_id, fecha_creacion DESC)
  WHERE leida = false;

ALTER TABLE public.notificaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notificaciones FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.notificaciones TO authenticated;
GRANT UPDATE (leida) ON public.notificaciones TO authenticated;

DROP POLICY IF EXISTS notificaciones_ver_propias ON public.notificaciones;
CREATE POLICY notificaciones_ver_propias
  ON public.notificaciones
  FOR SELECT
  TO authenticated
  USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notificaciones_insertar_gestor_inscritos ON public.notificaciones;
CREATE POLICY notificaciones_insertar_gestor_inscritos
  ON public.notificaciones
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.es_gestor_inscripciones()
    AND EXISTS (
      SELECT 1
      FROM public.inscripciones AS inscripcion
      WHERE inscripcion.torneo_id = notificaciones.evento_id
        AND inscripcion.usuario_id = notificaciones.usuario_id
    )
  );

DROP POLICY IF EXISTS notificaciones_marcar_propias_leidas ON public.notificaciones;
CREATE POLICY notificaciones_marcar_propias_leidas
  ON public.notificaciones
  FOR UPDATE
  TO authenticated
  USING (usuario_id = (SELECT auth.uid()) AND leida = false)
  WITH CHECK (usuario_id = (SELECT auth.uid()) AND leida = true);
