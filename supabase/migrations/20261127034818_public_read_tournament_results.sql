GRANT SELECT ON public.torneos TO anon, authenticated;
GRANT SELECT ON public.partidos TO anon, authenticated;

DROP POLICY IF EXISTS partidos_gestores_select ON public.partidos;
DROP POLICY IF EXISTS partidos_ver_publicos ON public.partidos;
CREATE POLICY partidos_ver_publicos
  ON public.partidos
  FOR SELECT
  TO anon, authenticated
  USING (true);
