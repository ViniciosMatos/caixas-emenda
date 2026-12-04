-- ==============================================================================
-- Migration: Tabela os_localizacoes (1:N) para suportar múltiplas localizações
-- (ex: cabo_inicial e cabo_final no serviço de rompimento)
-- Execute este script no SQL Editor do Supabase.
-- ==============================================================================

-- 1. Tipo enumerado para tipo de localização
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'localizacao_tipo') THEN
    CREATE TYPE localizacao_tipo AS ENUM ('principal', 'cabo_inicial', 'cabo_final');
  END IF;
END
$$;

-- 2. Tabela os_localizacoes
CREATE TABLE IF NOT EXISTS public.os_localizacoes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  os_id        UUID NOT NULL REFERENCES public.ordens_servico(id) ON DELETE CASCADE,
  tipo         localizacao_tipo NOT NULL DEFAULT 'principal',
  lat          FLOAT8 NOT NULL,
  lng          FLOAT8 NOT NULL,
  precisao_gps FLOAT8,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_os_localizacoes_os_tipo UNIQUE (os_id, tipo)
);

CREATE INDEX IF NOT EXISTS idx_os_localizacoes_os_id ON public.os_localizacoes(os_id);

-- 3. Row Level Security (RLS)
ALTER TABLE public.os_localizacoes ENABLE ROW LEVEL SECURITY;

-- Função auxiliar SECURITY DEFINER para checar acesso à O.S. pai sem recursão/bloqueio de RLS
CREATE OR REPLACE FUNCTION public.can_access_os(p_os_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.get_my_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.ordens_servico os
      WHERE os.id = p_os_id
        AND (
          os.tecnico_id = auth.uid()
          OR (
            public.get_my_role() = 'coordenador'
            AND os.empresa_id = public.get_my_empresa_id()
          )
        )
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.can_access_os(UUID) TO authenticated;

DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'os_localizacoes'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.os_localizacoes', pol.policyname);
  END LOOP;
END
$$;

CREATE POLICY "Usuarios autorizados gerenciam localizacoes"
  ON public.os_localizacoes FOR ALL
  TO authenticated
  USING (public.can_access_os(os_id))
  WITH CHECK (public.can_access_os(os_id));

-- 4. Backfill idempotente das O.S. existentes (executa apenas se lat/lng ainda existirem)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ordens_servico' AND column_name = 'lat'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ordens_servico' AND column_name = 'lng'
  ) THEN
    EXECUTE $sql$
      INSERT INTO public.os_localizacoes (os_id, tipo, lat, lng)
      SELECT
        id,
        CASE
          WHEN lower(COALESCE(tipo_servico, '')) LIKE '%rompimento%' THEN 'cabo_inicial'::localizacao_tipo
          ELSE 'principal'::localizacao_tipo
        END,
        lat,
        lng
      FROM public.ordens_servico
      WHERE lat IS NOT NULL
        AND lng IS NOT NULL
      ON CONFLICT (os_id, tipo) DO NOTHING
    $sql$;
  END IF;
END
$$;

-- 5. (Opcional - após confirmar que todos os PWAs offline atualizaram)
-- ALTER TABLE public.ordens_servico DROP COLUMN IF EXISTS lat, DROP COLUMN IF EXISTS lng;
