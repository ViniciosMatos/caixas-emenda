-- ==============================================================================
-- Fix RLS: Permissões para Coordenador visualizar Empresas, Técnicos e Perfis
-- Execute este script no SQL Editor do Supabase (https://supabase.com/dashboard)
-- ==============================================================================

-- 1. Garante que get_my_empresa_ids() e get_my_empresa_id() existam com SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_my_empresa_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'tecnico'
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
$$;

CREATE OR REPLACE FUNCTION public.get_my_empresa_ids()
RETURNS UUID[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'tecnico'
    THEN ARRAY(
      SELECT empresa_id
      FROM public.tecnico_empresas
      WHERE tecnico_id = auth.uid() AND ativo = true
    )
    ELSE ARRAY[(SELECT empresa_id FROM public.profiles WHERE id = auth.uid())]
  END;
$$;

-- 2. Atualizar política em 'empresas' para permitir coordenador ler sua empresa
DROP POLICY IF EXISTS "Usuarios veem sua propria empresa" ON empresas;
CREATE POLICY "Usuarios veem sua propria empresa"
  ON empresas FOR SELECT
  TO authenticated
  USING (
    id = ANY(public.get_my_empresa_ids())
    OR id = public.get_my_empresa_id()
  );

-- 3. Atualizar política em 'profiles' para coordenador ver técnicos e membros da empresa
DROP POLICY IF EXISTS "Coordenadores veem perfis da empresa" ON profiles;
CREATE POLICY "Coordenadores veem perfis da empresa"
  ON profiles FOR SELECT
  TO authenticated
  USING (
    public.get_my_role() IN ('coordenador', 'admin')
    AND (
      EXISTS (
        SELECT 1 FROM public.tecnico_empresas te
        WHERE te.tecnico_id = profiles.id
          AND te.empresa_id = public.get_my_empresa_id()
      )
      OR empresa_id = public.get_my_empresa_id()
    )
  );

-- 4. Atualizar políticas em 'tecnico_empresas'
DROP POLICY IF EXISTS "Coordenadores veem vinculacoes da empresa" ON tecnico_empresas;
CREATE POLICY "Coordenadores veem vinculacoes da empresa"
  ON tecnico_empresas FOR SELECT
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

DROP POLICY IF EXISTS "Coordenadores criam vinculacoes" ON tecnico_empresas;
CREATE POLICY "Coordenadores criam vinculacoes"
  ON tecnico_empresas FOR INSERT
  TO authenticated
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );

DROP POLICY IF EXISTS "Coordenadores atualizam vinculacoes" ON tecnico_empresas;
CREATE POLICY "Coordenadores atualizam vinculacoes"
  ON tecnico_empresas FOR UPDATE
  TO authenticated
  USING (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  )
  WITH CHECK (
    empresa_id = public.get_my_empresa_id()
    AND public.get_my_role() IN ('coordenador', 'admin')
  );
