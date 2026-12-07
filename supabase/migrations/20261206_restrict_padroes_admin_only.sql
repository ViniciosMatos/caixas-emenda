-- ==============================================================================
-- Migration: Remove permissões de Coordenador alterarem padrões/regiões no banco
-- Execute este script no SQL Editor do Supabase.
-- ==============================================================================

DROP POLICY IF EXISTS "Coordenadores gerenciam regioes da empresa" ON public.empresa_regioes;
DROP POLICY IF EXISTS "Coordenadores atualizam propria empresa" ON public.empresas;
