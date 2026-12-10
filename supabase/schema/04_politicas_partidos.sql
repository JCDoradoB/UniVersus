ALTER TABLE public.partidos ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.partidos TO authenticated;
GRANT SELECT ON public.partidos TO anon;

DROP POLICY IF EXISTS partidos_gestores_select ON public.partidos;
DROP POLICY IF EXISTS partidos_ver_publicos ON public.partidos;
CREATE POLICY partidos_ver_publicos
  ON public.partidos
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS partidos_gestores_insert ON public.partidos;
CREATE POLICY partidos_gestores_insert
  ON public.partidos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );

DROP POLICY IF EXISTS partidos_gestores_update ON public.partidos;
CREATE POLICY partidos_gestores_update
  ON public.partidos
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );

DROP POLICY IF EXISTS partidos_gestores_delete ON public.partidos;
CREATE POLICY partidos_gestores_delete
  ON public.partidos
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );
