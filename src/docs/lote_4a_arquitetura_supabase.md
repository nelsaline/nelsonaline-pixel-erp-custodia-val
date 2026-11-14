# ARQUITETURA DE PERSISTÊNCIA INSTITUCIONAL — LOTE 4A (REVISADO E CORRIGIDO)
## ERP Financeiro e Patrimonial AD Brás Paraíba

Este documento estabelece a **especificação técnica revisada** para a persistência em Supabase / PostgreSQL do ERP AD Brás Paraíba, integrando as regras canônicas de autenticação, RBAC granular, RLS estrito por congregação, auditabilidade imutável e transações atômicas via RPC.

---

## 1. MODELO RELACIONAL INSTITUCIONAL (POSTGRESQL / SCHEMA PUBLIC)

O modelo reflete rigorosamente os contratos implementados em `server.ts`, `databaseService.ts`, `permissions.ts` e `types.ts`, separando entidades de diretório, transações financeiras e governança.

### 1.1. Diagrama Entidade-Relacionamento (ER)

```
┌─────────────────────────────────┐           ┌─────────────────────────────────┐
│             igrejas             │           │            usuarios             │
├─────────────────────────────────┤           ├─────────────────────────────────┤
│ PK  id (VARCHAR, ex: 'SEDE')    │◄───────── │ FK  igreja_id (VARCHAR)         │
│     name (VARCHAR, NOT NULL)    │           │ PK  id / uid (VARCHAR / UUID)   │
│     cidade (VARCHAR)            │           │     email (VARCHAR, UNIQUE)     │
│     cnpj (VARCHAR)              │           │     perfil (USER_ROLE)          │
└─────────────────────────────────┘           │     ativo (BOOLEAN)             │
                                              └─────────────────────────────────┘
                                                               │
                                                               │ (Audit / Trilha)
                                                               ▼
┌─────────────────────────────────┐           ┌─────────────────────────────────┐
│            receitas             │           │            despesas             │
├─────────────────────────────────┤           ├─────────────────────────────────┤
│ PK  id (VARCHAR)                │           │ PK  id (VARCHAR)                │
│ FK  filial_id (VARCHAR)         │           │ FK  filial_id (VARCHAR)         │
│     data (DATE)                 │           │     data (DATE)                 │
│     valor (NUMERIC(12,2))       │           │     valor (NUMERIC(12,2))       │
│     meio_financeiro (MEIO_FIN)  │           │     meio_financeiro (MEIO_FIN)  │
│     cancelado (BOOLEAN)         │           │     cancelado (BOOLEAN)         │
│     registro_original_id (REF)  │           │     registro_original_id (REF)  │
└─────────────────────────────────┘           └─────────────────────────────────┘
                 │                                             │
                 └──────────────────────┬──────────────────────┘
                                        │
                                        ▼
┌───────────────────────────────────────────────────────────────────────┐
│                           prestacoes_contas                           │
├───────────────────────────────────────────────────────────────────────┤
│ PK  id (VARCHAR)                                                      │
│ FK  filial_id (VARCHAR)                                               │
│     mes_referencia (VARCHAR, ex: '2026-11')                           │
│     status (VARCHAR, ex: 'Pendente', 'Aprovado', 'Rejeitado')         │
│     versao (INT, DEFAULT 1)                                           │
│     visto_dirigente_local (BOOLEAN)                                   │
│     visto_por_uid (VARCHAR)                                           │
│     hash_integridade (VARCHAR, ex: 'SSOT-0123456789ABCDEF')           │
│     snapshot_financeiro (JSONB)                                       │
│     fechado_em (TIMESTAMPTZ)                                          │
└───────────────────────────────────────────────────────────────────────┘
```

---

## 2. DICIONÁRIO DE DADOS CANÔNICO

### 2.1. Identificadores e Chaves
- **Congregação (`filial_id` / `igreja_id`)**: Identificador textual canônico (ex: `'SEDE'`, `'FILIAL_01'`, `'FILIAL_10'`).
- **Autenticação IAM (`uid` / `id`)**: Chave primária associada ao `auth.users(id)` do Supabase Auth e replicada em `public.usuarios.uid` e `public.usuarios.id`.
- **Autoria de Lançamento**: Todo registro financeiro armazena obrigatoriamente `filial_id`, `registrado_por_uid` e `registrado_por` (e-mail/nome do operador).
- **Competência Financeira**: Formato textual `'YYYY-MM'` (ex: `'2026-11'`), validado contra o fechamento da congregação.
- **Retificação e Imutabilidade**: Proibida a exclusão física (`DELETE`) de lançamentos financeiros efetivados. A retificação gera um registro estornado (`cancelado = true`, `status_contabil = 'RETIFICADO'`) e opcionalmente um registro substituto (`status_contabil = 'RETIFICADORA'`, `registro_original_id` apontando para o original).

---

## 3. MATRIZ DE SEGURANÇA RLS (ROW LEVEL SECURITY)

As políticas abaixo asseguram que a filtragem por unidade seja aplicada no nível do banco de dados PostgreSQL. A Sede (`igreja_id = 'SEDE'`) só possui acesso global quando a regra institucional e o papel (`TESOUREIRO`, `SEGUNDO_TESOUREIRO`, `ADMIN`, `PASTOR`) autorizarem expressamente.

### 3.1. Tabela: `public.receitas`
```sql
ALTER TABLE public.receitas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Politica Select Receitas" ON public.receitas FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (u.igreja_id = 'SEDE' OR u.igreja_id = receitas.filial_id)
  )
);

CREATE POLICY "Politica Insert Receitas" ON public.receitas FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND u.igreja_id = 'SEDE'
      AND (u.perfil = 'TESOUREIRO' OR u.perfil = 'SEGUNDO_TESOUREIRO')
  )
);

CREATE POLICY "Politica Update Receitas" ON public.receitas FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND u.igreja_id = 'SEDE'
      AND (u.perfil = 'TESOUREIRO' OR u.perfil = 'SEGUNDO_TESOUREIRO')
  )
) WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND u.igreja_id = 'SEDE'
      AND (u.perfil = 'TESOUREIRO' OR u.perfil = 'SEGUNDO_TESOUREIRO')
  )
);

CREATE POLICY "Politica Delete Receitas" ON public.receitas FOR DELETE USING (false);
```

### 3.2. Tabela: `public.despesas`
```sql
ALTER TABLE public.despesas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Politica Select Despesas" ON public.despesas FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (u.igreja_id = 'SEDE' OR u.igreja_id = despesas.filial_id)
  )
);

CREATE POLICY "Politica Insert Despesas" ON public.despesas FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (
        u.igreja_id = 'SEDE' 
        OR (u.igreja_id = despesas.filial_id AND (u.perfil = 'TESOUREIRO' OR u.perfil = 'SEGUNDO_TESOUREIRO'))
      )
  )
);

CREATE POLICY "Politica Update Despesas" ON public.despesas FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (
        u.igreja_id = 'SEDE' 
        OR (u.igreja_id = despesas.filial_id AND (u.perfil = 'TESOUREIRO' OR u.perfil = 'SEGUNDO_TESOUREIRO'))
      )
  )
);

CREATE POLICY "Politica Delete Despesas" ON public.despesas FOR DELETE USING (false);
```

### 3.3. Tabela: `public.prestacoes_contas`
```sql
ALTER TABLE public.prestacoes_contas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Politica Select Prestacoes" ON public.prestacoes_contas FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (u.igreja_id = 'SEDE' OR u.igreja_id = prestacoes_contas.filial_id)
  )
);

CREATE POLICY "Politica Insert Prestacoes" ON public.prestacoes_contas FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (
        u.igreja_id = 'SEDE'
        OR (u.igreja_id = prestacoes_contas.filial_id AND (u.perfil = 'TESOUREIRO' OR u.perfil = 'SEGUNDO_TESOUREIRO'))
      )
  )
);

CREATE POLICY "Politica Update Prestacoes" ON public.prestacoes_contas FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.uid = auth.uid() AND u.ativo = true
      AND (
        u.igreja_id = 'SEDE'
        OR u.igreja_id = prestacoes_contas.filial_id
      )
  )
);

CREATE POLICY "Politica Delete Prestacoes" ON public.prestacoes_contas FOR DELETE USING (false);
```

---

## 4. CONTRATOS RPC REVISADOS (PL/PGSQL)

### 1. `homologar_prestacao_atomica` (Segurança Estrita baseada na Sessão Auth)
```sql
CREATE OR REPLACE FUNCTION public.homologar_prestacao_atomica(
  p_prestacao_id VARCHAR,
  p_hash VARCHAR,
  p_snapshot JSONB
) RETURNS VOID AS $$
DECLARE
  v_user_id UUID;
  v_perfil VARCHAR;
  v_igreja_id VARCHAR;
  v_ativo BOOLEAN;
  v_filial_prestacao VARCHAR;
  v_status_atual VARCHAR;
  v_visto_dirigente BOOLEAN;
  v_enviado_uid VARCHAR;
  v_visto_uid VARCHAR;
BEGIN
  -- 1. Obter identidade autenticada da sessão ativa
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: sessão não autenticada.';
  END IF;

  -- 2. Consultar perfil e autorização do operador no SSOT
  SELECT perfil, igreja_id, COALESCE(ativo, true)
  INTO v_perfil, v_igreja_id, v_ativo
  FROM public.usuarios
  WHERE uid = v_user_id;

  IF NOT FOUND OR v_ativo = false THEN
    RAISE EXCEPTION 'Acesso negado: usuário inativo ou não cadastrado no SSOT.';
  END IF;

  -- 3. Validar alçada exclusiva da Tesouraria da Sede
  IF v_igreja_id != 'SEDE' OR (v_perfil != 'TESOUREIRO' AND v_perfil != 'SEGUNDO_TESOUREIRO') THEN
    RAISE EXCEPTION 'Homologação exclusiva da Tesouraria da Sede.';
  END IF;

  -- 4. Ler dados da prestação de contas com bloqueio de concorrência (FOR UPDATE)
  SELECT filial_id, status, visto_dirigente_local, enviado_por_uid, visto_por_uid
  INTO v_filial_prestacao, v_status_atual, v_visto_dirigente, v_enviado_uid, v_visto_uid
  FROM public.prestacoes_contas
  WHERE id = p_prestacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Prestação de contas não localizada.';
  END IF;

  IF v_status_atual = 'Aprovado' OR v_status_atual = 'Homologada' THEN
    RAISE EXCEPTION 'Esta prestação de contas já foi homologada anteriormente.';
  END IF;

  IF NOT COALESCE(v_visto_dirigente, false) THEN
    RAISE EXCEPTION 'Homologação bloqueada: ciência obrigatória do Dirigente Local pendente.';
  END IF;

  -- 5. Segregação de funções estrita (quem submeteu ou deu ciência não pode homologar)
  IF v_enviado_uid = v_user_id::VARCHAR OR v_visto_uid = v_user_id::VARCHAR THEN
    RAISE EXCEPTION 'Segregação de funções: operador não pode homologar prestação submetida ou aprovada pelo próprio.';
  END IF;

  -- 6. Executar homologação e gravação atômica
  UPDATE public.prestacoes_contas
  SET status = 'Aprovado',
      situacao = 'Homologada',
      analisado_por_uid = v_user_id::VARCHAR,
      hash_integridade = p_hash,
      snapshot_financeiro = p_snapshot,
      fechado_em = NOW()
  WHERE id = p_prestacao_id;

  -- 7. Registrar trilha imutável na mesma transação
  INSERT INTO public.auditoria_logs (usuario, role, filial_id, acao, ip, criado_em)
  VALUES (
    (SELECT email FROM public.usuarios WHERE uid = v_user_id),
    v_perfil,
    v_filial_prestacao,
    '[RPC HOMOLOGAÇÃO] Prestação ' || v_filial_prestacao || ' homologada com hash ' || p_hash,
    '127.0.0.1',
    NOW()
  );

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## 5. DIFERENÇAS ENTRE CÓDIGO COMPROVADO E PROPOSTA FUTURA

| Camada | Estado Atual Comprovado no Código | Proposta Futura (Supabase / PostgreSQL) |
| :--- | :--- | :--- |
| **Autenticação** | Híbrido (`server.ts` + `databaseService.ts` via JWT / *localStorage*) | Supabase Auth nativo com validação estrita de token JWT e `auth.uid()`. |
| **Persistência** | Arquivos JSON locais e `localStorage` no browser | Banco relacional PostgreSQL normalizado com tabelas `public`. |
| **Segurança** | Rotas Express com validação em `authenticateRequest()` | Políticas RLS nativas aplicadas diretamente no motor do PostgreSQL. |
| **Transações** | Operações síncronas locais em memória | Funções atômicas `SECURITY DEFINER` via RPC. |

---

## 6. PENDÊNCIAS E RISCOS NÃO RESOLVIDOS

1. **Identificação do Projeto HML**: Conforme diretrizes de segurança, o `project_ref` de homologação oficial permanece pendente de confirmação formal no painel do Supabase da instituição.
2. **Conexão Remota**: Nenhuma credencial de produção ou escrita foi ativada; toda a especificação permanece em modo documental e preparatório.
