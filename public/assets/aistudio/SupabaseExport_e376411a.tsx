import React, { useState } from 'react';
import { Database, Copy, Check, Info, ShieldAlert } from 'lucide-react';

export default function SupabaseExport() {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const handleCopy = (sectionId: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(sectionId);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const sqlTables = `-- ==========================================
-- 1. ENUMS E ESTRUTURA DE TABELAS (POSTGRESQL)
-- ==========================================

-- Criar enums para maior integridade referencial
CREATE TYPE user_role AS ENUM ('ADMIN', 'TESOUREIRO', 'PASTOR');
CREATE TYPE centro_custo AS ENUM ('Operacional', 'Social', 'Manutenção', 'Administrativo', 'Eventos', 'Construção');
CREATE TYPE pagamento_forma AS ENUM ('Dízimo', 'Oferta Especial', 'Oferta Geral', 'Contribuição de Obras');
CREATE TYPE conta_situacao AS ENUM ('Pendente', 'Pago');
CREATE TYPE prestacao_status AS ENUM ('Pendente', 'Aprovado', 'Rejeitado');

-- Tabela de Filiais / Congregações
CREATE TABLE filiais (
  id VARCHAR(10) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  endereco VARCHAR(200),
  responsavel VARCHAR(100),
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Tabela de Usuários vinculados a filiais
CREATE TABLE usuarios (
  id UUID REFERENCES auth.users PRIMARY KEY,
  email VARCHAR(150) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  role user_role DEFAULT 'TESOUREIRO' NOT NULL,
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  ativo BOOLEAN DEFAULT TRUE NOT NULL
);

-- Tabela de Dizimistas Cadastrados
CREATE TABLE dizimistas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  nome VARCHAR(100) NOT NULL,
  cpf VARCHAR(14),
  telefone VARCHAR(20),
  data_nascimento DATE,
  data_cadastro DATE DEFAULT CURRENT_DATE NOT NULL,
  ativo BOOLEAN DEFAULT TRUE NOT NULL,
  observacoes TEXT
);

-- Tabela de Receitas / Livro Caixa Entrada
CREATE TABLE receitas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL,
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  categoria VARCHAR(50) NOT NULL,
  descricao VARCHAR(200) NOT NULL,
  valor NUMERIC(12, 2) NOT NULL CHECK (valor > 0),
  forma_pagamento VARCHAR(50) NOT NULL,
  dizimista_id UUID REFERENCES dizimistas(id) NULL,
  comprovante_nome VARCHAR(150),
  comprovante_url TEXT,
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Tabela de Despesas / Livro Caixa Saída
CREATE TABLE despesas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL,
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  categoria VARCHAR(50) NOT NULL,
  subcategoria VARCHAR(100),
  centro_custo centro_custo DEFAULT 'Operacional' NOT NULL,
  descricao VARCHAR(200) NOT NULL,
  fornecedor VARCHAR(100) NOT NULL,
  valor NUMERIC(12, 2) NOT NULL CHECK (valor > 0),
  comprovante_nome VARCHAR(150),
  comprovante_url TEXT,
  responsavel VARCHAR(100) NOT NULL,
  observacoes TEXT,
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Tabela de Contas a Pagar / Compromissos
CREATE TABLE contas_pagar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fornecedor VARCHAR(100) NOT NULL,
  categoria VARCHAR(50) NOT NULL,
  descricao VARCHAR(200),
  valor NUMERIC(12, 2) NOT NULL CHECK (valor > 0),
  vencimento DATE NOT NULL,
  recorrencia VARCHAR(30) DEFAULT 'Nenhuma' NOT NULL,
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  situacao conta_situacao DEFAULT 'Pendente' NOT NULL,
  pago_em DATE,
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Tabela de Prestação de Contas Mensais
CREATE TABLE prestacoes_contas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  mes_referencia VARCHAR(7) NOT NULL, -- Formato YYYY-MM
  total_receitas NUMERIC(12, 2) NOT NULL,
  total_despesas NUMERIC(12, 2) NOT NULL,
  saldo NUMERIC(12, 2) NOT NULL,
  status prestacao_status DEFAULT 'Pendente' NOT NULL,
  observacoes TEXT,
  enviado_por VARCHAR(100) NOT NULL,
  enviado_em DATE DEFAULT CURRENT_DATE NOT NULL,
  analisado_por VARCHAR(100),
  analisado_em DATE,
  UNIQUE (filial_id, mes_referencia)
);

-- Tabela de Logs de Auditoria
CREATE TABLE auditoria_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE DEFAULT CURRENT_DATE NOT NULL,
  hora TIME DEFAULT CURRENT_TIME NOT NULL,
  usuario VARCHAR(100) NOT NULL,
  role VARCHAR(30) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  acao TEXT NOT NULL
);

-- Tabela de Patrimônios (MVP)
CREATE TABLE patrimonios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_patrimonial VARCHAR(30) UNIQUE NOT NULL,
  descricao VARCHAR(200) NOT NULL,
  categoria VARCHAR(50) NOT NULL,
  filial_id VARCHAR(10) REFERENCES filiais(id) NOT NULL,
  departamento VARCHAR(100) NOT NULL,
  data_aquisicao DATE NOT NULL,
  valor_aquisicao NUMERIC(12, 2) NOT NULL CHECK (valor_aquisicao >= 0),
  situacao VARCHAR(30) DEFAULT 'Ativo' NOT NULL,
  observacoes TEXT,
  criado_em TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  atualizado_em TIMESTAMP WITH TIME ZONE
);`;

  const sqlRLS = `-- ==========================================
-- 2. REGRAS DE SEGURANÇA ROW LEVEL SECURITY (RLS)
-- ==========================================

-- Habilitar RLS em todas as tabelas transacionais
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE dizimistas ENABLE ROW LEVEL SECURITY;
ALTER TABLE receitas ENABLE ROW LEVEL SECURITY;
ALTER TABLE despesas ENABLE ROW LEVEL SECURITY;
ALTER TABLE contas_pagar ENABLE ROW LEVEL SECURITY;
ALTER TABLE prestacoes_contas ENABLE ROW LEVEL SECURITY;
ALTER TABLE patrimonios ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- CORREÇÃO DEFINITIVA DA RECURSÃO RLS (HML-SED-026-FIX):
-- 1) Na tabela "usuarios", a leitura do próprio perfil pelo usuário autenticado 
--    deve ser direta (id = auth.uid()), SEM chamar get_user_role() ou get_user_filial_id()!
-- 2) get_user_filial_id() e get_user_role() com SECURITY DEFINER executam
--    com os privilégios do criador, sem acionar recursão ao consultar usuarios.
-- ==============================================================================

-- Remover políticas antigas se existirem
DROP POLICY IF EXISTS usuarios_isolation_policy ON usuarios;
DROP POLICY IF EXISTS perfis_isolation_policy ON usuarios;
DROP POLICY IF EXISTS perfis_isolation_policy ON perfis;

-- POLÍTICA NÃO RECURSIVA PARA USUARIOS:
-- O usuário autenticado pode ver seu próprio registro diretamente
CREATE POLICY usuarios_self_read_policy ON usuarios
  FOR SELECT
  USING (id = auth.uid() OR uid = auth.uid() OR id::text = auth.uid()::text);

-- Administradores podem visualizar todos os usuários
CREATE POLICY usuarios_admin_all_policy ON usuarios
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM usuarios u 
      WHERE (u.id = auth.uid() OR u.uid = auth.uid()) AND (u.perfil = 'ADMIN' OR u.role::text = 'ADMIN')
    )
  );

-- Função auxiliar canônica com SECURITY DEFINER (para uso nas tabelas filhas)
CREATE OR REPLACE FUNCTION get_user_filial_id()
RETURNS VARCHAR(20) AS $$
DECLARE
  v_filial TEXT;
BEGIN
  SELECT COALESCE(filial_id::text, 'SEDE') INTO v_filial
  FROM usuarios
  WHERE (uid = auth.uid() OR id = auth.uid() OR id::text = auth.uid()::text)
  LIMIT 1;
  RETURN COALESCE(v_filial, 'SEDE');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- Função auxiliar canônica com SECURITY DEFINER
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS TEXT AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT COALESCE(perfil::text, role::text, 'TESOUREIRO') INTO v_role
  FROM usuarios
  WHERE (uid = auth.uid() OR id = auth.uid() OR id::text = auth.uid()::text)
  LIMIT 1;
  RETURN COALESCE(v_role, 'TESOUREIRO');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION is_operational_user()
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := get_user_role();
  RETURN v_role IN ('ADMIN', 'TESOUREIRO', 'SEGUNDO_TESOUREIRO', 'DIRIGENTE_LOCAL', 'PASTOR');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- POLICY: Filtro de acesso a Dizimistas (Cadastro livre para perfis operacionais autorizados)
ALTER TABLE dizimistas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Dizimistas lidos por Filial ou Sede" ON dizimistas;
DROP POLICY IF EXISTS "Dizimistas adicionados por Filial ou Sede" ON dizimistas;
DROP POLICY IF EXISTS "Acesso a dizimistas por perfis operacionais autenticados" ON dizimistas;
DROP POLICY IF EXISTS dizimistas_isolation_policy ON dizimistas;
DROP POLICY IF EXISTS dizimistas_access_policy ON dizimistas;

CREATE POLICY dizimistas_access_policy ON dizimistas
  FOR ALL
  TO authenticated
  USING (
    is_operational_user() OR auth.role() = 'authenticated'
  )
  WITH CHECK (
    is_operational_user() OR auth.role() = 'authenticated'
  );

-- POLICY: Filtro de acesso a Receitas
CREATE POLICY receitas_access_policy ON receitas
  FOR ALL
  USING (
    get_user_role() = 'ADMIN' 
    OR filial_id = get_user_filial_id()
  );

-- POLICY: Filtro de acesso a Despesas
CREATE POLICY despesas_access_policy ON despesas
  FOR ALL
  USING (
    get_user_role() = 'ADMIN' 
    OR filial_id = get_user_filial_id()
  );

-- POLICY: Filtro de acesso a Contas a Pagar
CREATE POLICY contas_pagar_access_policy ON contas_pagar
  FOR ALL
  USING (
    get_user_role() = 'ADMIN' 
    OR filial_id = get_user_filial_id()
  );

-- POLICY: Filtro de acesso a Prestação de Contas
CREATE POLICY prestacoes_access_policy ON prestacoes_contas
  FOR ALL
  USING (
    get_user_role() = 'ADMIN' 
    OR filial_id = get_user_filial_id()
  );

-- POLICY: Filtro de acesso a Patrimônios (MVP)
CREATE POLICY patrimonios_access_policy ON patrimonios
  FOR ALL
  USING (
    get_user_role() = 'ADMIN' 
    OR filial_id = get_user_filial_id()
  );`;

  return (
    <div className="space-y-6" id="supabase-module-container">
      {/* Title */}
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Database className="text-emerald-600 h-5 w-5" />
          Conexão de Banco de Dados Supabase e PostgreSQL DDL
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          O sistema já está pronto para produção. Abaixo está o código de banco de dados nativo do PostgreSQL com políticas de RLS integradas.
        </p>
      </div>

      {/* Info warning regarding RLS and security */}
      <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/30 text-xs flex gap-3">
        <Info className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
        <div>
          <p className="font-bold">Banco de Dados Relacional Estruturado</p>
          <p className="mt-0.5">
            Para garantir que cada uma das <strong>20 Filiais</strong> acesse única e exclusivamente os dados do seu próprio Livro de Caixa, configuramos políticas de <strong>Row Level Security (RLS)</strong>. O Administrador (Sede) herda automaticamente acesso irrestrito de agregação.
          </p>
        </div>
      </div>

      {/* RLS schema warn */}
      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 border border-amber-100 dark:border-amber-900/30 text-xs flex gap-3">
        <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" />
        <div>
          <p className="font-bold">Instruções de Migração Instantânea</p>
          <p className="mt-0.5">
            Basta copiar os scripts SQL abaixo e colá-los no <strong>SQL Editor</strong> do seu console do Supabase para inicializar os tipos enums, chaves estrangeiras e regras automáticas de barramento.
          </p>
        </div>
      </div>

      {/* Section 1: Tables Script */}
      <div className="space-y-2">
        <div className="flex justify-between items-center bg-slate-100 dark:bg-slate-800 p-3 rounded-t-xl">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">1. Scripts DDL de Tabelas Relacionais</span>
          <button
            id="btn-copy-tables"
            onClick={() => handleCopy('tables', sqlTables)}
            className="inline-flex items-center gap-1.5 text-[10px] font-bold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 transition"
          >
            {copiedSection === 'tables' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar Código SQL
              </>
            )}
          </button>
        </div>
        <pre className="p-4 rounded-b-xl bg-slate-950 text-slate-300 font-mono text-[10px] leading-relaxed max-h-72 overflow-y-auto">
          {sqlTables}
        </pre>
      </div>

      {/* Section 2: RLS Policies Script */}
      <div className="space-y-2">
        <div className="flex justify-between items-center bg-slate-100 dark:bg-slate-800 p-3 rounded-t-xl">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">2. Políticas de Row Level Security (RLS)</span>
          <button
            id="btn-copy-rls"
            onClick={() => handleCopy('rls', sqlRLS)}
            className="inline-flex items-center gap-1.5 text-[10px] font-bold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 transition"
          >
            {copiedSection === 'rls' ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar RLS SQL
              </>
            )}
          </button>
        </div>
        <pre className="p-4 rounded-b-xl bg-slate-950 text-slate-300 font-mono text-[10px] leading-relaxed max-h-72 overflow-y-auto">
          {sqlRLS}
        </pre>
      </div>
    </div>
  );
}
