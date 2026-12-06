-- ==============================================================================
-- Migration: ENUM tipo_servico (padronizacao_caixa + lancamento) e 7 materiais
-- Execute este script no SQL Editor do Supabase ANTES do deploy do app.
-- ==============================================================================

-- 1. Garante que os valores 'lancamento' e 'padronizacao_caixa' existam no ENUM public.tipo_servico
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_servico') THEN
    CREATE TYPE public.tipo_servico AS ENUM (
      'abertura_cto',
      'abertura_ceo',
      'validacao',
      'rompimento',
      'lancamento',
      'padronizacao_caixa'
    );
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = 'tipo_servico' AND e.enumlabel = 'lancamento'
    ) THEN
      ALTER TYPE public.tipo_servico ADD VALUE 'lancamento';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = 'tipo_servico' AND e.enumlabel = 'padronizacao_caixa'
    ) THEN
      ALTER TYPE public.tipo_servico ADD VALUE 'padronizacao_caixa';
    END IF;
  END IF;
END
$$;

-- 2. Normaliza eventuais registros legados e converte a coluna para ENUM caso ainda seja TEXT
DO $$
DECLARE
  v_udt_name TEXT;
BEGIN
  SELECT udt_name INTO v_udt_name
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'ordens_servico'
    AND column_name = 'tipo_servico';

  IF v_udt_name <> 'tipo_servico' THEN
    UPDATE public.ordens_servico
    SET tipo_servico = CASE lower(trim(tipo_servico))
      WHEN 'abertura de cto' THEN 'abertura_cto'
      WHEN 'abertura de ceo' THEN 'abertura_ceo'
      WHEN 'validação' THEN 'validacao'
      WHEN 'validacao' THEN 'validacao'
      WHEN 'rompimento' THEN 'rompimento'
      WHEN 'lançamento' THEN 'lancamento'
      WHEN 'lancamento' THEN 'lancamento'
      WHEN 'padronização de caixa' THEN 'padronizacao_caixa'
      WHEN 'padronizacao de caixa' THEN 'padronizacao_caixa'
      WHEN 'padronizacao_caixa' THEN 'padronizacao_caixa'
      ELSE 'abertura_cto'
    END
    WHERE tipo_servico IS NOT NULL;

    ALTER TABLE public.ordens_servico
      ALTER COLUMN tipo_servico DROP DEFAULT,
      ALTER COLUMN tipo_servico TYPE public.tipo_servico USING tipo_servico::public.tipo_servico,
      ALTER COLUMN tipo_servico SET DEFAULT 'abertura_cto'::public.tipo_servico;
  END IF;
END
$$;

-- 3. Adiciona as 7 colunas numéricas inteiras (INTEGER) na tabela ordens_servico
-- Ficam NULL para outros tipos de serviço e preenchidas (>= 0) em 'lancamento'.
ALTER TABLE public.ordens_servico
  ADD COLUMN IF NOT EXISTS bap INTEGER CHECK (bap IS NULL OR bap >= 0),
  ADD COLUMN IF NOT EXISTS parafuso_j INTEGER CHECK (parafuso_j IS NULL OR parafuso_j >= 0),
  ADD COLUMN IF NOT EXISTS alca_pre_moldada INTEGER CHECK (alca_pre_moldada IS NULL OR alca_pre_moldada >= 0),
  ADD COLUMN IF NOT EXISTS olhal INTEGER CHECK (olhal IS NULL OR olhal >= 0),
  ADD COLUMN IF NOT EXISTS dieletrico INTEGER CHECK (dieletrico IS NULL OR dieletrico >= 0),
  ADD COLUMN IF NOT EXISTS fecho_dentado INTEGER CHECK (fecho_dentado IS NULL OR fecho_dentado >= 0),
  ADD COLUMN IF NOT EXISTS fita_aco INTEGER CHECK (fita_aco IS NULL OR fita_aco >= 0);

-- 4. Comentários de documentação no catálogo do banco
COMMENT ON COLUMN public.ordens_servico.bap IS 'Quantidade inteira de BAP utilizada (serviço de lançamento)';
COMMENT ON COLUMN public.ordens_servico.parafuso_j IS 'Quantidade inteira de Parafuso J utilizada (serviço de lançamento)';
COMMENT ON COLUMN public.ordens_servico.alca_pre_moldada IS 'Quantidade inteira de Alça Pré-moldada utilizada (serviço de lançamento)';
COMMENT ON COLUMN public.ordens_servico.olhal IS 'Quantidade inteira de Olhal utilizada (serviço de lançamento)';
COMMENT ON COLUMN public.ordens_servico.dieletrico IS 'Quantidade inteira de Dielétrico utilizada (serviço de lançamento)';
COMMENT ON COLUMN public.ordens_servico.fecho_dentado IS 'Quantidade inteira de Fecho Dentado utilizada (serviço de lançamento)';
COMMENT ON COLUMN public.ordens_servico.fita_aco IS 'Quantidade inteira de Fita de Aço utilizada (serviço de lançamento)';

-- 5. Índice parcial para acelerar agregações e filtros de Lançamento
CREATE INDEX IF NOT EXISTS idx_os_lancamento_tipo
  ON public.ordens_servico(empresa_id, created_at DESC)
  WHERE tipo_servico = 'lancamento'::public.tipo_servico;
