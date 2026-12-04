BEGIN;

GRANT SELECT ON public.perfiles TO service_role;
GRANT UPDATE (rol) ON public.perfiles TO service_role;

COMMIT;
