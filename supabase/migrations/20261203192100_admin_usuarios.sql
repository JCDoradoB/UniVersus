BEGIN;

DROP FUNCTION IF EXISTS public.listar_usuarios_registrados();

CREATE FUNCTION public.listar_usuarios_registrados()
RETURNS TABLE (
  id uuid,
  nombre text,
  correo text,
  programa text,
  rol text,
  estado text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.perfiles AS perfil_admin
    WHERE perfil_admin.id = (SELECT auth.uid())
      AND lower(btrim(perfil_admin.rol)) IN ('administrador', 'admin')
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede consultar la lista de usuarios.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    usuario.id,
    coalesce(
      nullif(btrim(perfil.nombre), ''),
      nullif(btrim(usuario.raw_user_meta_data ->> 'nombre'), ''),
      'Sin nombre'
    ),
    usuario.email::text,
    coalesce(
      nullif(btrim(perfil.programa), ''),
      nullif(btrim(usuario.raw_user_meta_data ->> 'programa'), ''),
      'Sin especificar'
    ),
    coalesce(nullif(btrim(perfil.rol), ''), 'participante'),
    CASE
      WHEN usuario.banned_until IS NOT NULL AND usuario.banned_until > now()
        THEN 'Inactivo'
      ELSE 'Activo'
    END
  FROM auth.users AS usuario
  LEFT JOIN public.perfiles AS perfil
    ON perfil.id = usuario.id
  ORDER BY usuario.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_usuarios_registrados()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_usuarios_registrados()
  TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
