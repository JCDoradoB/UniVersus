ALTER TABLE public.torneos ADD COLUMN IF NOT EXISTS formato text NOT NULL DEFAULT 'Llaves (Eliminación Directa)';
