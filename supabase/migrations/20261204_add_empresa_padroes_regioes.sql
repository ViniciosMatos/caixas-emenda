-- ==============================================================================
-- Migration: Regiões e Padrões de CTO/CEO isolados por Empresa (Multi-tenant)
-- Execute este script no SQL Editor do Supabase.
-- ==============================================================================

-- 1. Colunas de configuração de padronização em `empresas`
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS cto_padrao_ativo BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ceo_padrao_ativo BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ceo_sufixo       TEXT NOT NULL DEFAULT '-CD-1x16',
  ADD COLUMN IF NOT EXISTS cto_template     TEXT,
  ADD COLUMN IF NOT EXISTS ceo_template     TEXT;

-- 2. Tabela `empresa_regioes` (1:N com empresas)
CREATE TABLE IF NOT EXISTS public.empresa_regioes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id UUID NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  nome       TEXT NOT NULL,
  sigla_ceo  TEXT,
  ordem      INTEGER NOT NULL DEFAULT 0,
  ativa      BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_empresa_regioes_nome UNIQUE (empresa_id, nome)
);

CREATE INDEX IF NOT EXISTS idx_empresa_regioes_empresa_id
  ON public.empresa_regioes(empresa_id);

-- 3. Funções auxiliares RLS (garante criação caso ainda não existam no banco)
DO $$
BEGIN
  IF to_regprocedure('public.get_my_role()') IS NULL THEN
    CREATE FUNCTION public.get_my_role()
    RETURNS TEXT
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = ''
    AS $fn$
      SELECT role::TEXT FROM public.profiles WHERE id = auth.uid();
    $fn$;
  END IF;

  IF to_regprocedure('public.get_my_empresa_id()') IS NULL THEN
    CREATE FUNCTION public.get_my_empresa_id()
    RETURNS UUID
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = ''
    AS $fn$
      SELECT CASE
        WHEN (SELECT role::TEXT FROM public.profiles WHERE id = auth.uid()) = 'tecnico'
        THEN (
          SELECT empresa_id
          FROM public.tecnico_empresas
          WHERE tecnico_id = auth.uid() AND ativo = true
          ORDER BY created_at
          LIMIT 1
        )
        ELSE (
          SELECT empresa_id FROM public.profiles WHERE id = auth.uid()
        )
      END;
    $fn$;
  END IF;

  IF to_regprocedure('public.get_my_empresa_ids()') IS NULL THEN
    CREATE FUNCTION public.get_my_empresa_ids()
    RETURNS UUID[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path = ''
    AS $fn$
      SELECT CASE
        WHEN (SELECT role::TEXT FROM public.profiles WHERE id = auth.uid()) = 'tecnico'
        THEN ARRAY(
          SELECT empresa_id
          FROM public.tecnico_empresas
          WHERE tecnico_id = auth.uid() AND ativo = true
        )
        ELSE ARRAY[(SELECT empresa_id FROM public.profiles WHERE id = auth.uid())]
      END;
    $fn$;
  END IF;
END
$$;

-- 4. RLS de privacidade em `empresa_regioes`
ALTER TABLE public.empresa_regioes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuarios veem regioes de suas empresas" ON public.empresa_regioes;
CREATE POLICY "Usuarios veem regioes de suas empresas"
  ON public.empresa_regioes FOR SELECT
  TO authenticated
  USING (
    public.get_my_role()::TEXT = 'admin'
    OR empresa_id = ANY(public.get_my_empresa_ids())
    OR empresa_id = public.get_my_empresa_id()
  );

DROP POLICY IF EXISTS "Admins gerenciam regioes" ON public.empresa_regioes;
CREATE POLICY "Admins gerenciam regioes"
  ON public.empresa_regioes FOR ALL
  TO authenticated
  USING (public.get_my_role()::TEXT = 'admin')
  WITH CHECK (public.get_my_role()::TEXT = 'admin');

DROP POLICY IF EXISTS "Coordenadores gerenciam regioes da empresa" ON public.empresa_regioes;
CREATE POLICY "Coordenadores gerenciam regioes da empresa"
  ON public.empresa_regioes FOR ALL
  TO authenticated
  USING (
    public.get_my_role()::TEXT = 'coordenador'
    AND empresa_id = public.get_my_empresa_id()
  )
  WITH CHECK (
    public.get_my_role()::TEXT = 'coordenador'
    AND empresa_id = public.get_my_empresa_id()
  );

DROP POLICY IF EXISTS "Coordenadores atualizam propria empresa" ON public.empresas;
CREATE POLICY "Coordenadores atualizam propria empresa"
  ON public.empresas FOR UPDATE
  TO authenticated
  USING (
    public.get_my_role()::TEXT = 'coordenador'
    AND id = public.get_my_empresa_id()
  )
  WITH CHECK (
    public.get_my_role()::TEXT = 'coordenador'
    AND id = public.get_my_empresa_id()
  );

-- 5. Seed idempotente das empresas atuais (Digitotal e FMX)
-- Digitotal: padrão ativo em CTO ({N}-{N}-CTO-{N}) e CEO ({SIGLA}-{N}-{N}-CD-1x16)
UPDATE public.empresas
SET
  cto_padrao_ativo = true,
  ceo_padrao_ativo = true,
  ceo_sufixo = '-CD-1x16',
  cto_template = '{N}-{N}-CTO-{N}',
  ceo_template = '{SIGLA}-{N}-{N}-CD-1x16'
WHERE nome ILIKE '%digitotal%';

INSERT INTO public.empresa_regioes (empresa_id, nome, sigla_ceo, ordem)
SELECT e.id, r.nome, r.sigla_ceo, r.ordem
FROM public.empresas e
CROSS JOIN (
  VALUES
    ('Rondinha', 'RD', 1),
    ('Arroio do Sal', 'AKS', 2),
    ('Terra de Areia', 'TAE', 3)
) AS r(nome, sigla_ceo, ordem)
WHERE e.nome ILIKE '%digitotal%'
ON CONFLICT (empresa_id, nome) DO UPDATE
  SET sigla_ceo = EXCLUDED.sigla_ceo, ordem = EXCLUDED.ordem, ativa = true;

-- FMX: digitação livre em CTO e CEO + regiões Torres e Arroio do Sal
UPDATE public.empresas
SET
  cto_padrao_ativo = false,
  ceo_padrao_ativo = false,
  cto_template = NULL,
  ceo_template = NULL
WHERE nome ILIKE '%fmx%';

-- Backfill de templates para outras empresas que já tenham padrao_ativo = true sem template
UPDATE public.empresas
SET cto_template = '{N}-{N}-CTO-{N}'
WHERE cto_padrao_ativo = true AND cto_template IS NULL;

UPDATE public.empresas
SET ceo_template = '{SIGLA}-{N}-{N}' || COALESCE(NULLIF(ceo_sufixo, ''), '-CD-1x16')
WHERE ceo_padrao_ativo = true AND ceo_template IS NULL;

INSERT INTO public.empresa_regioes (empresa_id, nome, sigla_ceo, ordem)
SELECT e.id, r.nome, r.sigla_ceo, r.ordem
FROM public.empresas e
CROSS JOIN (
  VALUES
    ('Torres', NULL, 1),
    ('Arroio do Sal', NULL, 2)
) AS r(nome, sigla_ceo, ordem)
WHERE e.nome ILIKE '%fmx%'
ON CONFLICT (empresa_id, nome) DO UPDATE
  SET sigla_ceo = EXCLUDED.sigla_ceo, ordem = EXCLUDED.ordem, ativa = true;

-- 6. Recarrega schema cache do PostgREST para reconhecer novas colunas imediatamente
NOTIFY pgrst, 'reload schema';
