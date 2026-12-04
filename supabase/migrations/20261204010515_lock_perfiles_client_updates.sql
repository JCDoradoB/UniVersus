BEGIN;

DROP POLICY IF EXISTS perfiles_update_own ON public.perfiles;
REVOKE UPDATE, DELETE ON TABLE public.perfiles FROM anon, authenticated;
REVOKE UPDATE (id, nombre, programa, rol) ON TABLE public.perfiles
  FROM anon, authenticated;

COMMIT;
