-- CorreÃ§Ã£o de governanÃ§a nas funÃ§Ãµes RPC de custÃ³dia/repasse.
-- Escopo: allowlists conforme determinaÃ§Ã£o (R3.2 follow-up / governanÃ§a).
-- NÃƒO aplicar no LIVE sem autorizaÃ§Ã£o expressa.
BEGIN;

-- 1) consumir_creditos_repasse_filial
--    - Remover TESOUREIRO_GERAL da allowlist.
--    - Manter apenas: ADMIN, ADMIN_GERAL, PASTOR (Sede) OU TESOUREIRO, SEGUNDO_TESOUREIRO (prÃ³pria filial).
--    - A Sede exige igreja_id='SEDE'.
--    - Removido DIRIGENTE_LOCAL do ramo local (nÃ£o listado na allowlist autorizada).
--    DefiniÃ§Ã£o base: 20261003120000_create_creditos_repasse_schema.sql (contrato preservado).
CREATE OR REPLACE FUNCTION public.consumir_creditos_repasse_filial(
    p_igreja_id TEXT,
    p_competencia_consumo VARCHAR(7),
    p_valor_a_consumir NUMERIC(12,2),
    p_fechamento_id TEXT DEFAULT NULL,
    p_prestacao_id TEXT DEFAULT NULL,
    p_usuario_id TEXT DEFAULT NULL,
    p_usuario_nome TEXT DEFAULT 'Tesoureiro',
    p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_caller_role TEXT;
    v_caller_filial TEXT;
    v_existing_total NUMERIC(12,2) := 0.00;
    v_existing_count INT := 0;
    v_saldo_total_bloqueado NUMERIC(12,2) := 0.00;
    v_restante_a_consumir NUMERIC(12,2) := p_valor_a_consumir;
    v_abatimento_atual NUMERIC(12,2) := 0.00;
    v_novo_consumido NUMERIC(12,2) := 0.00;
    v_novo_saldo NUMERIC(12,2) := 0.00;
    v_novo_status VARCHAR(30);
    v_mov_id TEXT;
    v_item_idx INT := 0;
    v_key_item TEXT;
    v_creditos_afetados JSONB := '[]'::jsonb;
    v_credito RECORD;
BEGIN
    -- 1. Blindagem de AutorizaÃ§Ã£o CanÃ´nica (SECURITY DEFINER)
    v_caller_role := get_user_role();
    v_caller_filial := get_user_filial_id();

    IF v_caller_role IS NULL THEN
        RAISE EXCEPTION '[401 Unauthorized] UsuÃ¡rio nÃ£o autenticado no sistema.';
    END IF;

    -- Regra CanÃ´nica (governanÃ§a corrigida):
    -- Sede: ADMIN, ADMIN_GERAL, PASTOR e a Sede exige igreja_id='SEDE'.
    -- Local: TESOUREIRO, SEGUNDO_TESOUREIRO apenas sobre a prÃ³pria filial (p_igreja_id).
    IF v_caller_role = ANY(ARRAY['ADMIN', 'ADMIN_GERAL', 'PASTOR']) AND v_caller_filial = 'SEDE' THEN
        -- Autorizado Sede / GovernanÃ§a
        NULL;
    ELSIF v_caller_role = ANY(ARRAY['TESOUREIRO', 'SEGUNDO_TESOUREIRO']) THEN
        IF v_caller_filial IS NULL OR v_caller_filial <> p_igreja_id THEN
            RAISE EXCEPTION '[403 Forbidden] Acesso negado: UsuÃ¡rio da congregaÃ§Ã£o % nÃ£o possui permissÃ£o para operar crÃ©ditos da congregaÃ§Ã£o %.',
                v_caller_filial, p_igreja_id;
        END IF;
    ELSE
        RAISE EXCEPTION '[403 Forbidden] Perfil de usuÃ¡rio (%) nÃ£o possui autorizaÃ§Ã£o para movimentar crÃ©ditos de repasse.', v_caller_role;
    END IF;

    -- 2. ValidaÃ§Ãµes Preliminares de ParÃ¢metros
    IF p_igreja_id IS NULL OR TRIM(p_igreja_id) = '' THEN
        RAISE EXCEPTION '[400 Bad Request] Identificador da congregaÃ§Ã£o (igreja_id) Ã© obrigatÃ³rio.';
    END IF;

    IF p_valor_a_consumir IS NULL OR p_valor_a_consumir <= 0 THEN
        RAISE EXCEPTION '[400 Bad Request] O valor a ser consumido deve ser estritamente positivo. Valor informado: %', p_valor_a_consumir;
    END IF;

    IF p_competencia_consumo IS NULL OR NOT (p_competencia_consumo ~ '^[0-9]{4}-[0-9]{2}$') THEN
        RAISE EXCEPTION '[400 Bad Request] CompetÃªncia de consumo invÃ¡lida. Formato esperado: YYYY-MM. Informado: %', p_competencia_consumo;
    END IF;

    -- 3. Trava de IdempotÃªncia por idempotency_key com Lock de ConcorrÃªncia
    IF p_idempotency_key IS NOT NULL AND TRIM(p_idempotency_key) <> '' THEN
        -- Serializa chamadas concorrentes para a mesma chave de idempotÃªncia
        PERFORM pg_advisory_xact_lock(hashtext('cred_repasse_idem:' || p_idempotency_key));

        SELECT COALESCE(SUM(valor), 0.00), COUNT(*)
        INTO v_existing_total, v_existing_count
        FROM public.movimentacoes_credito_repasse
        WHERE split_part(idempotency_key, '#item_', 1) = p_idempotency_key;

        IF v_existing_count > 0 THEN
            RETURN jsonb_build_object(
                'success', true,
                'idempotent', true,
                'message', 'OperaÃ§Ã£o jÃ¡ executada anteriormente com a mesma idempotency_key.',
                'valorSolicitado', p_valor_a_consumir,
                'valorConsumido', v_existing_total,
                'competenciaConsumo', p_competencia_consumo,
                'idempotencyKey', p_idempotency_key
            );
        END IF;
    END IF;

    -- 4. Bloqueio Concorrencial AtÃ´mico (SELECT ... FOR UPDATE) e ApuraÃ§Ã£o de Saldo Total Bloqueado
    WITH locked_rows AS (
        SELECT id, saldo_disponivel
        FROM public.creditos_repasse
        WHERE igreja_id = p_igreja_id
          AND status IN ('DISPONIVEL', 'PARCIALMENTE_UTILIZADO')
          AND saldo_disponivel > 0
        ORDER BY competencia_geracao ASC, criado_em ASC, id ASC
        FOR UPDATE
    )
    SELECT COALESCE(SUM(saldo_disponivel), 0.00) INTO v_saldo_total_bloqueado
    FROM locked_rows;

    IF v_saldo_total_bloqueado < p_valor_a_consumir THEN
        RAISE EXCEPTION '[422 Unprocessable Entity] Saldo disponÃ­vel de crÃ©dito insuficiente. DisponÃ­vel: R$ %, Solicitado: R$ %',
            v_saldo_total_bloqueado, p_valor_a_consumir;
    END IF;

    -- 5. Loop DeterminÃ­stico FIFO (Menor competencia_geracao ASC, criado_em ASC, id ASC)
    FOR v_credito IN 
        SELECT * 
        FROM public.creditos_repasse
        WHERE igreja_id = p_igreja_id
          AND status IN ('DISPONIVEL', 'PARCIALMENTE_UTILIZADO')
          AND saldo_disponivel > 0
        ORDER BY competencia_geracao ASC, criado_em ASC, id ASC
        FOR UPDATE
    LOOP
        EXIT WHEN v_restante_a_consumir <= 0;
        v_item_idx := v_item_idx + 1;

        -- Calcula quanto serÃ¡ abatido deste crÃ©dito especÃ­fico
        v_abatimento_atual := LEAST(v_credito.saldo_disponivel, v_restante_a_consumir);
        v_novo_consumido := v_credito.valor_consumido + v_abatimento_atual;
        v_novo_saldo := v_credito.saldo_disponivel - v_abatimento_atual;

        IF v_novo_saldo = 0 THEN
            v_novo_status := 'CONSUMIDO';
        ELSE
            v_novo_status := 'PARCIALMENTE_UTILIZADO';
        END IF;

        -- A. Atualiza o registro em creditos_repasse
        UPDATE public.creditos_repasse
        SET valor_consumido = v_novo_consumido,
            saldo_disponivel = v_novo_saldo,
            status = v_novo_status,
            atualizado_em = now()
        WHERE id = v_credito.id;

        -- B. Gera identificador determinÃ­stico para o ledger
        v_mov_id := 'mov_cred_' || to_char(now(), 'YYYYMMDDHH24MISSMS') || '_' || substr(md5(random()::text), 1, 6);

        -- C. Chave de idempotÃªncia Ãºnica por item
        IF p_idempotency_key IS NOT NULL AND TRIM(p_idempotency_key) <> '' THEN
            IF v_item_idx = 1 THEN
                v_key_item := p_idempotency_key;
            ELSE
                v_key_item := p_idempotency_key || '#item_' || v_item_idx;
            END IF;
        ELSE
            v_key_item := NULL;
        END IF;

        -- D. Insere a movimentaÃ§Ã£o correspondente no ledger
        INSERT INTO public.movimentacoes_credito_repasse (
            id,
            credito_id,
            tipo,
            competencia_afetada,
            valor,
            fechamento_unidade_id,
            prestacao_id,
            justificativa,
            executado_por_id,
            executado_por_nome,
            executado_em,
            idempotency_key
        ) VALUES (
            v_mov_id,
            v_credito.id,
            'CONSUMO',
            p_competencia_consumo,
            v_abatimento_atual,
            p_fechamento_id,
            p_prestacao_id,
            'CompensaÃ§Ã£o de Repasse Institucional (30%) na competÃªncia ' || p_competencia_consumo,
            COALESCE(p_usuario_id, 'usr_sistema'),
            p_usuario_nome,
            now(),
            v_key_item
        );

        -- E. Registra no array de retorno de auditoria
        v_creditos_afetados := v_creditos_afetados || jsonb_build_object(
            'creditoId', v_credito.id,
            'competenciaGeracao', v_credito.competencia_geracao,
            'valorAbatido', v_abatimento_atual,
            'saldoAnterior', v_credito.saldo_disponivel,
            'saldoRemanescente', v_novo_saldo,
            'novoStatus', v_novo_status,
            'movimentacaoId', v_mov_id
        );

        v_restante_a_consumir := v_restante_a_consumir - v_abatimento_atual;
    END LOOP;

    -- 6. Retorno AuditÃ¡vel Estruturado
    RETURN jsonb_build_object(
        'success', true,
        'igrejaId', p_igreja_id,
        'competenciaConsumo', p_competencia_consumo,
        'valorSolicitado', p_valor_a_consumir,
        'valorConsumido', p_valor_a_consumir - v_restante_a_consumir,
        'saldoRestanteIgreja', v_saldo_total_bloqueado - p_valor_a_consumir,
        'creditosUtilizados', v_creditos_afetados,
        'executadoPor', p_usuario_nome,
        'executadoEm', now()
    );
END;
$$;

REVOKE ALL ON FUNCTION public.consumir_creditos_repasse_filial FROM anon;
GRANT EXECUTE ON FUNCTION public.consumir_creditos_repasse_filial TO authenticated;
-- 2) retificar_custodia_despesa_competencia_aberta
--    - Incluir SEGUNDO_TESOUREIRO e SEDE na allowlist. Manter TESOUREIRO.
--    DefiniÃ§Ã£o base: 20261104010000_rec082_retificar_custodia_despesa.sql (contrato/lÃ³gica preservados).
CREATE OR REPLACE FUNCTION public.retificar_custodia_despesa_competencia_aberta(
  p_despesa_id text,
  p_valor_dinheiro numeric,
  p_valor_pix numeric,
  p_valor_outros numeric,
  p_motivo text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_igreja_id text;
  v_l1 public.despesas%ROWTYPE;
  v_l1_before jsonb;
  v_l1_after jsonb;
  v_e1_id text := gen_random_uuid()::text;
  v_l2_id text := gen_random_uuid()::text;
  v_competencia text;
  v_dinheiro_original numeric;
  v_pix_original numeric;
  v_outros_original numeric;
  v_forma_nova text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION '[REC-082] SessÃ£o autenticada obrigatÃ³ria.' USING ERRCODE = '42501';
  END IF;

  SELECT u.perfil, u.igreja_id INTO v_role, v_igreja_id
  FROM public.usuarios u
  WHERE u.uid = v_uid::text AND COALESCE(u.ativo, false)
  LIMIT 1;

  -- Perfis autorizados: TESOUREIRO e SEGUNDO_TESOUREIRO.
  -- Autorização limitada à unidade do usuário autenticado (igreja_id = v_igreja_id).
  -- A unidade SEDE é contemplada pelo escopo da unidade, não por um perfil chamado SEDE.
  IF NOT FOUND OR v_role NOT IN ('TESOUREIRO', 'SEGUNDO_TESOUREIRO') OR v_igreja_id IS NULL THEN
    RAISE EXCEPTION '[REC-082] Perfil sem autorizaÃ§Ã£o para retificar custÃ³dia em competÃªncia aberta.' USING ERRCODE = '42501';
  END IF;

  IF p_despesa_id IS NULL OR btrim(p_despesa_id) = ''
     OR p_motivo IS NULL OR length(btrim(p_motivo)) < 10
     OR p_valor_dinheiro IS NULL OR p_valor_pix IS NULL OR p_valor_outros IS NULL
     OR p_valor_dinheiro < 0 OR p_valor_pix < 0 OR p_valor_outros < 0 THEN
    RAISE EXCEPTION '[REC-082] Dados incompletos ou composiÃ§Ã£o invÃ¡lida.' USING ERRCODE = '22023';
  END IF;

  SELECT d.* INTO v_l1
  FROM public.despesas d
  WHERE d.id = p_despesa_id
    AND d.igreja_id = v_igreja_id
    AND COALESCE(d.cancelado, false) = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '[REC-082] Despesa inexistente, cancelada ou fora da congregaÃ§Ã£o.' USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(v_l1.status, '') <> 'EFETIVADO'
     OR COALESCE(v_l1.status_contabil, 'ATIVO') <> 'ATIVO'
     OR v_l1.estorno_de_id IS NOT NULL
     OR v_l1.valor <= 0 THEN
    RAISE EXCEPTION '[REC-082] Somente despesa positiva efetivada e ainda nÃ£o retificada pode ser corrigida.' USING ERRCODE = '23505';
  END IF;

  IF COALESCE(v_l1.categoria, '') ILIKE '%repasse%'
     OR COALESCE(v_l1.subcategoria, '') ILIKE '%adiantamento%' THEN
    RAISE EXCEPTION '[REC-082] Repasse e adiantamento possuem fluxo institucional prÃ³prio e nÃ£o podem ser retificados por esta rotina.' USING ERRCODE = '42501';
  END IF;

  v_competencia := substring(v_l1.data from 1 for 7);
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_igreja_id || ':' || v_competencia, 0)
  );

  IF v_competencia IS NULL OR v_competencia !~ '^[0-9]{4}-[0-9]{2}$'
     OR v_l1.competencia <> v_competencia THEN
    RAISE EXCEPTION '[REC-082] Data e competÃªncia da despesa nÃ£o correspondem.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.prestacoes_contas p
    WHERE p.filial_id = v_igreja_id AND p.mes_referencia = v_competencia
  ) THEN
    RAISE EXCEPTION '[REC-082] CompetÃªncia jÃ¡ possui prestaÃ§Ã£o registrada; utilize a retificaÃ§Ã£o formal da Sede.' USING ERRCODE = '42501';
  END IF;

  IF round((p_valor_dinheiro + p_valor_pix + p_valor_outros) * 100)::bigint
     <> round(v_l1.valor * 100)::bigint THEN
    RAISE EXCEPTION '[REC-082] A composiÃ§Ã£o proposta deve fechar exatamente com o valor original.' USING ERRCODE = '22023';
  END IF;

  IF v_l1.valor_dinheiro IS NULL AND v_l1.valor_pix IS NULL AND v_l1.valor_outros IS NULL THEN
    -- Compatibilidade apenas para origens inequÃ­vocas; formas mistas exigem composiÃ§Ã£o jÃ¡ documentada.
    IF lower(coalesce(v_l1.forma_pagamento,'')) IN ('pix','conta_bancaria','transferÃªncia','transferencia','ted','doc') THEN
      v_dinheiro_original := 0; v_pix_original := v_l1.valor; v_outros_original := 0;
    ELSIF lower(coalesce(v_l1.forma_pagamento,'')) IN ('dinheiro','espÃ©cie','especie','caixa_fisico') THEN
      v_dinheiro_original := v_l1.valor; v_pix_original := 0; v_outros_original := 0;
    ELSIF lower(coalesce(v_l1.forma_pagamento,'')) IN ('outro','outros','boleto','cartÃ£o','cartao','cartÃ£o de dÃ©bito','cartao de debito') THEN
      v_dinheiro_original := 0; v_pix_original := 0; v_outros_original := v_l1.valor;
    ELSE
      RAISE EXCEPTION '[REC-082] Origem original ambÃ­gua. A retificaÃ§Ã£o exige conciliaÃ§Ã£o documental antes de prosseguir.' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_dinheiro_original := coalesce(v_l1.valor_dinheiro,0);
    v_pix_original := coalesce(v_l1.valor_pix,0);
    v_outros_original := coalesce(v_l1.valor_outros,0);
    IF round((v_dinheiro_original + v_pix_original + v_outros_original) * 100)::bigint
       <> round(v_l1.valor * 100)::bigint THEN
      RAISE EXCEPTION '[REC-082] A composiÃ§Ã£o original nÃ£o fecha com o valor da despesa; conciliaÃ§Ã£o manual auditada necessÃ¡ria.' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF round(v_dinheiro_original * 100)::bigint = round(p_valor_dinheiro * 100)::bigint
     AND round(v_pix_original * 100)::bigint = round(p_valor_pix * 100)::bigint
     AND round(v_outros_original * 100)::bigint = round(p_valor_outros * 100)::bigint THEN
    RAISE EXCEPTION '[REC-082] A composiÃ§Ã£o informada Ã© idÃªntica Ã  jÃ¡ registrada.' USING ERRCODE = '22023';
  END IF;

  v_forma_nova := CASE
    WHEN p_valor_dinheiro > 0 AND p_valor_pix > 0 AND p_valor_outros > 0 THEN 'PIX + Dinheiro + Outros'
    WHEN p_valor_dinheiro > 0 AND p_valor_pix > 0 THEN 'PIX + Dinheiro'
    WHEN p_valor_dinheiro > 0 AND p_valor_outros > 0 THEN 'Dinheiro + Outros'
    WHEN p_valor_pix > 0 AND p_valor_outros > 0 THEN 'PIX + Outros'
    WHEN p_valor_pix > 0 THEN 'PIX'
    WHEN p_valor_dinheiro > 0 THEN 'Dinheiro'
    ELSE 'Outro'
  END;

  INSERT INTO public.versoes_custodia_competencia(igreja_id, competencia, versao, atualizado_em)
  VALUES (v_igreja_id, v_competencia, 1, now())
  ON CONFLICT (igreja_id, competencia)
  DO UPDATE SET versao = public.versoes_custodia_competencia.versao + 1,
                atualizado_em = now();

  v_l1_before := to_jsonb(v_l1);

  UPDATE public.despesas
  SET status_contabil = 'RETIFICADO',
      retificado_por_id = v_uid::text
  WHERE id = p_despesa_id AND igreja_id = v_igreja_id
    AND COALESCE(cancelado, false) = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION '[REC-082] A despesa original mudou durante a operaÃ§Ã£o.' USING ERRCODE = '40001';
  END IF;

  INSERT INTO public.despesas (
    id,data,competencia,igreja_id,categoria,subcategoria,centro_custo,departamento,
    fornecedor,descricao,valor,responsavel,forma_pagamento,comprovante_url,observacoes,
    status,created_at,comprovante_tipo,comprovante_estado,comprovante_path,comprovante_nome,
    conferido_por,conferido_em,motivo_devolucao,cancelado,cancelado_por,cancelado_em,
    motivo_cancelamento,competencia_origem_repasse,status_contabil,retificado_por_id,
    estorno_de_id,valor_dinheiro,valor_pix,valor_outros
  ) VALUES (
    v_e1_id,v_l1.data,v_l1.competencia,v_l1.igreja_id,v_l1.categoria,v_l1.subcategoria,
    v_l1.centro_custo,v_l1.departamento,v_l1.fornecedor,
    '[ESTORNO COMPENSATÃ“RIO] ' || v_l1.descricao,-v_l1.valor,v_l1.responsavel,
    v_l1.forma_pagamento,v_l1.comprovante_url,
    concat_ws(E'\n',v_l1.observacoes,'Estorno tÃ©cnico de retificaÃ§Ã£o de custÃ³dia. Motivo: ' || btrim(p_motivo)),
    'EFETIVADO',now(),v_l1.comprovante_tipo,v_l1.comprovante_estado,v_l1.comprovante_path,
    v_l1.comprovante_nome,v_l1.conferido_por,v_l1.conferido_em,v_l1.motivo_devolucao,
    false,NULL,NULL,NULL,v_l1.competencia_origem_repasse,'ESTORNO_COMPENSATORIO',
    v_uid::text,v_l1.id,-v_dinheiro_original,-v_pix_original,-v_outros_original
  );

  INSERT INTO public.despesas (
    id,data,competencia,igreja_id,categoria,subcategoria,centro_custo,departamento,
    fornecedor,descricao,valor,responsavel,forma_pagamento,comprovante_url,observacoes,
    status,created_at,comprovante_tipo,comprovante_estado,comprovante_path,comprovante_nome,
    conferido_por,conferido_em,motivo_devolucao,cancelado,cancelado_por,cancelado_em,
    motivo_cancelamento,competencia_origem_repasse,status_contabil,retificado_por_id,
    estorno_de_id,valor_dinheiro,valor_pix,valor_outros
  ) VALUES (
    v_l2_id,v_l1.data,v_l1.competencia,v_l1.igreja_id,v_l1.categoria,v_l1.subcategoria,
    v_l1.centro_custo,v_l1.departamento,v_l1.fornecedor,v_l1.descricao,v_l1.valor,
    v_l1.responsavel,v_forma_nova,v_l1.comprovante_url,
    concat_ws(E'\n',v_l1.observacoes,'ComposiÃ§Ã£o de custÃ³dia retificada. L1: ' || v_l1.id || '. Motivo: ' || btrim(p_motivo)),
    'EFETIVADO',now(),v_l1.comprovante_tipo,v_l1.comprovante_estado,v_l1.comprovante_path,
    v_l1.comprovante_nome,v_l1.conferido_por,v_l1.conferido_em,v_l1.motivo_devolucao,
    false,NULL,NULL,NULL,v_l1.competencia_origem_repasse,'ATIVO',v_uid::text,NULL,
    p_valor_dinheiro,p_valor_pix,p_valor_outros
  );

  SELECT to_jsonb(d) INTO v_l1_after
  FROM public.despesas d WHERE d.id = p_despesa_id AND d.igreja_id = v_igreja_id;

  INSERT INTO public.auditoria_logs (
    data,hora,usuario,role,ip,acao,filial_id,criado_em,registro_anterior,registro_atual
  ) VALUES (
    CURRENT_DATE,LOCALTIME,v_uid::text,v_role,'RPC/SSOT',
    'RETIFICACAO_LOCAL_CUSTODIA_DESPESA - L1 ' || v_l1.id || ' -> E1 ' || v_e1_id || ' -> L2 ' || v_l2_id,
    v_igreja_id,now(),v_l1_before,
    jsonb_build_object(
      'lancamentoOriginal',v_l1_after,
      'lancamentoEstorno',(SELECT to_jsonb(d) FROM public.despesas d WHERE d.id = v_e1_id),
      'lancamentoNovo',(SELECT to_jsonb(d) FROM public.despesas d WHERE d.id = v_l2_id),
      'motivo',btrim(p_motivo),'competenciaAberta',v_competencia
    )
  );

  RETURN jsonb_build_object(
    'ok',true,'competencia',v_competencia,
    'lancamento_original_id',v_l1.id,'lancamento_estorno_id',v_e1_id,
    'lancamento_novo_id',v_l2_id,'valor_total_preservado',v_l1.valor,
    'valor_dinheiro',p_valor_dinheiro,'valor_pix',p_valor_pix,'valor_outros',p_valor_outros
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.retificar_custodia_despesa_competencia_aberta(text,numeric,numeric,numeric,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.retificar_custodia_despesa_competencia_aberta(text,numeric,numeric,numeric,text) FROM anon;
GRANT EXECUTE ON FUNCTION public.retificar_custodia_despesa_competencia_aberta(text,numeric,numeric,numeric,text) TO authenticated;


-- 3) retificar_custodia_receita_competencia_aberta
--    - Incluir SEGUNDO_TESOUREIRO e SEDE na allowlist. Manter TESOUREIRO.
--    DefiniÃ§Ã£o base: 20261104120000_rec083_recuperacao_receita_pix_legada.sql
--      + 20261104150000_rec084_recuperacao_receita_dinheiro_legada.sql (condiÃ§Ã£o legado efetiva preservada).
--    Contrato/lÃ³gica preservados; apenas governanÃ§a de allowlist ajustada.
CREATE OR REPLACE FUNCTION public.retificar_custodia_receita_competencia_aberta(
  p_receita_id text,
  p_valor_dinheiro numeric,
  p_valor_pix numeric,
  p_valor_outros numeric,
  p_motivo text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_igreja_id text;
  v_l1 public.receitas%ROWTYPE;
  v_l1_before jsonb;
  v_l1_after jsonb;
  v_e1_id text := gen_random_uuid()::text;
  v_l2_id text := gen_random_uuid()::text;
  v_competencia text;
  v_total_centavos bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION '[RET-CUSTODIA] SessÃ£o autenticada obrigatÃ³ria.' USING ERRCODE = '42501';
  END IF;

  SELECT u.perfil, u.igreja_id
    INTO v_role, v_igreja_id
  FROM public.usuarios u
  WHERE u.uid = v_uid::text
    AND COALESCE(u.ativo, false)
  LIMIT 1;

  -- Perfis autorizados: TESOUREIRO e SEGUNDO_TESOUREIRO.
  -- Autorização limitada à unidade do usuário autenticado (igreja_id = v_igreja_id).
  -- A unidade SEDE é contemplada pelo escopo da unidade, não por um perfil chamado SEDE.
  IF NOT FOUND OR v_role NOT IN ('TESOUREIRO', 'SEGUNDO_TESOUREIRO') OR v_igreja_id IS NULL THEN
    RAISE EXCEPTION '[RET-CUSTODIA] Perfil sem autorizaÃ§Ã£o para retificar custÃ³dia em competÃªncia aberta.' USING ERRCODE = '42501';
  END IF;

  IF p_receita_id IS NULL OR btrim(p_receita_id) = ''
     OR p_motivo IS NULL OR length(btrim(p_motivo)) < 10
     OR p_valor_dinheiro IS NULL OR p_valor_pix IS NULL OR p_valor_outros IS NULL
     OR p_valor_dinheiro < 0 OR p_valor_pix < 0 OR p_valor_outros < 0 THEN
    RAISE EXCEPTION '[RET-CUSTODIA] Dados incompletos ou composiÃ§Ã£o invÃ¡lida.' USING ERRCODE = '22023';
  END IF;

  SELECT r.* INTO v_l1
  FROM public.receitas r
  WHERE r.id = p_receita_id
    AND r.igreja_id = v_igreja_id
    AND COALESCE(r.cancelado, false) = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '[RET-CUSTODIA] LanÃ§amento inexistente, cancelado ou fora da congregaÃ§Ã£o.' USING ERRCODE = 'P0002';
  END IF;

  IF COALESCE(v_l1.status_contabil, 'ATIVO') <> 'ATIVO'
     OR v_l1.estorno_de_id IS NOT NULL THEN
    RAISE EXCEPTION '[RET-CUSTODIA] LanÃ§amento jÃ¡ retificado, estornado ou em estado nÃ£o elegÃ­vel.' USING ERRCODE = '23505';
  END IF;

  v_competencia := substring(v_l1.data from 1 for 7);

  -- Mesmo advisory lock usado pelo trigger de submissÃ£o da prestaÃ§Ã£o.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_igreja_id || ':' || v_competencia, 0)
  );
  IF v_competencia IS NULL OR v_competencia !~ '^[0-9]{4}-[0-9]{2}$' OR v_l1.competencia <> v_competencia THEN
    RAISE EXCEPTION '[RET-CUSTODIA] Data e competÃªncia do lanÃ§amento nÃ£o correspondem; operaÃ§Ã£o bloqueada.' USING ERRCODE = '22023';
  END IF;

  -- Fail-closed: qualquer prestaÃ§Ã£o persistida para a competÃªncia exige o fluxo formal da Sede.
  IF EXISTS (
    SELECT 1 FROM public.prestacoes_contas p
    WHERE p.filial_id = v_igreja_id
      AND p.mes_referencia = v_competencia
  ) THEN
    RAISE EXCEPTION '[RET-CUSTODIA] CompetÃªncia jÃ¡ possui prestaÃ§Ã£o registrada; utilize a retificaÃ§Ã£o formal da Sede.' USING ERRCODE = '42501';
  END IF;

  v_total_centavos := round(v_l1.valor * 100)::bigint;
  IF v_l1.valor <= 0
     OR round((p_valor_dinheiro + p_valor_pix + p_valor_outros) * 100)::bigint <> v_total_centavos THEN
    RAISE EXCEPTION '[RET-CUSTODIA] A composiÃ§Ã£o proposta deve fechar exatamente com o total original, sem alterar o valor da receita.' USING ERRCODE = '22023';
  END IF;

  IF round((COALESCE(v_l1.valor_dinheiro, 0) + COALESCE(v_l1.valor_pix, 0) + COALESCE(v_l1.valor_outros, 0)) * 100)::bigint <> v_total_centavos
     AND NOT (
       -- RecuperaÃ§Ã£o controlada de legado: os trÃªs campos precisam estar nulos.
       -- A composiÃ§Ã£o proposta deve corresponder integralmente Ã  forma original.
       v_l1.valor_dinheiro IS NULL
       AND v_l1.valor_pix IS NULL
       AND v_l1.valor_outros IS NULL
       AND (
         (
           v_l1.forma_recebimento = 'PIX'
           AND round(p_valor_dinheiro * 100)::bigint = 0
           AND round(p_valor_pix * 100)::bigint = v_total_centavos
           AND round(p_valor_outros * 100)::bigint = 0
         )
         OR
         (
           v_l1.forma_recebimento = 'Dinheiro'
           AND round(p_valor_dinheiro * 100)::bigint = v_total_centavos
           AND round(p_valor_pix * 100)::bigint = 0
           AND round(p_valor_outros * 100)::bigint = 0
         )
       )
     ) THEN
    RAISE EXCEPTION '[RET-CUSTODIA] ComposiÃ§Ã£o original inconsistente; somente receita PIX legada integralmente classificada em PIX pode ser recuperada por este fluxo.' USING ERRCODE = '22023';
  END IF;

  IF round(COALESCE(v_l1.valor_dinheiro, 0) * 100)::bigint = round(p_valor_dinheiro * 100)::bigint
     AND round(COALESCE(v_l1.valor_pix, 0) * 100)::bigint = round(p_valor_pix * 100)::bigint
     AND round(COALESCE(v_l1.valor_outros, 0) * 100)::bigint = round(p_valor_outros * 100)::bigint THEN
    RAISE EXCEPTION '[RET-CUSTODIA] A composiÃ§Ã£o informada Ã© idÃªntica Ã  jÃ¡ registrada; nenhuma alteraÃ§Ã£o necessÃ¡ria.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.versoes_custodia_competencia(igreja_id, competencia, versao, atualizado_em)
  VALUES (v_igreja_id, v_competencia, 1, now())
  ON CONFLICT (igreja_id, competencia)
  DO UPDATE SET versao = public.versoes_custodia_competencia.versao + 1,
                atualizado_em = now();

  v_l1_before := to_jsonb(v_l1);

  UPDATE public.receitas
  SET status_contabil = 'RETIFICADO',
      retificado_por_id = v_uid::text
  WHERE id = p_receita_id
    AND igreja_id = v_igreja_id
    AND COALESCE(cancelado, false) = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION '[RET-CUSTODIA] O lanÃ§amento original mudou durante a operaÃ§Ã£o.' USING ERRCODE = '40001';
  END IF;

  INSERT INTO public.receitas (
    id, data, competencia, igreja_id, categoria, subcategoria, descricao, valor,
    forma_recebimento, conta_bancaria, comprovante_url, observacoes, dizimista_id,
    created_at, cancelado, valor_dinheiro, valor_pix, valor_outros,
    status_contabil, retificado_por_id, estorno_de_id
  ) VALUES (
    v_e1_id, v_l1.data, v_l1.competencia, v_l1.igreja_id, v_l1.categoria,
    v_l1.subcategoria, '[ESTORNO COMPENSATÃ“RIO] ' || v_l1.descricao, -v_l1.valor,
    v_l1.forma_recebimento, v_l1.conta_bancaria, v_l1.comprovante_url,
    concat_ws(E'\n', v_l1.observacoes, 'Estorno tÃ©cnico de retificaÃ§Ã£o de custÃ³dia. Motivo: ' || btrim(p_motivo)),
    v_l1.dizimista_id, now(), false,
    CASE WHEN v_l1.valor_dinheiro IS NULL AND v_l1.valor_pix IS NULL AND v_l1.valor_outros IS NULL THEN NULL ELSE -COALESCE(v_l1.valor_dinheiro, 0) END,
    CASE WHEN v_l1.valor_dinheiro IS NULL AND v_l1.valor_pix IS NULL AND v_l1.valor_outros IS NULL THEN NULL ELSE -COALESCE(v_l1.valor_pix, 0) END,
    CASE WHEN v_l1.valor_dinheiro IS NULL AND v_l1.valor_pix IS NULL AND v_l1.valor_outros IS NULL THEN NULL ELSE -COALESCE(v_l1.valor_outros, 0) END,
    'ESTORNO_COMPENSATORIO', v_uid::text, v_l1.id
  );

  INSERT INTO public.receitas (
    id, data, competencia, igreja_id, categoria, subcategoria, descricao, valor,
    forma_recebimento, conta_bancaria, comprovante_url, observacoes, dizimista_id,
    created_at, cancelado, valor_dinheiro, valor_pix, valor_outros,
    status_contabil, retificado_por_id, estorno_de_id
  ) VALUES (
    v_l2_id, v_l1.data, v_l1.competencia, v_l1.igreja_id, v_l1.categoria,
    v_l1.subcategoria, v_l1.descricao, v_l1.valor,
    v_l1.forma_recebimento, v_l1.conta_bancaria, v_l1.comprovante_url,
    concat_ws(E'\n', v_l1.observacoes, 'ComposiÃ§Ã£o de custÃ³dia retificada. L1: ' || v_l1.id || '. Motivo: ' || btrim(p_motivo)),
    v_l1.dizimista_id, now(), false,
    p_valor_dinheiro, p_valor_pix, p_valor_outros,
    'ATIVO', v_uid::text, NULL
  );

  SELECT to_jsonb(r) INTO v_l1_after
  FROM public.receitas r
  WHERE r.id = p_receita_id AND r.igreja_id = v_igreja_id;

  INSERT INTO public.auditoria_logs (
    data, hora, usuario, role, ip, acao, filial_id, criado_em,
    registro_anterior, registro_atual
  ) VALUES (
    CURRENT_DATE, LOCALTIME, v_uid::text, v_role, 'RPC/SSOT',
    'RETIFICACAO_LOCAL_CUSTODIA_RECEITA - L1 ' || v_l1.id || ' -> E1 ' || v_e1_id || ' -> L2 ' || v_l2_id,
    v_igreja_id, now(), v_l1_before,
    jsonb_build_object(
      'lancamentoOriginal', v_l1_after,
      'lancamentoEstorno', (SELECT to_jsonb(r) FROM public.receitas r WHERE r.id = v_e1_id),
      'lancamentoNovo', (SELECT to_jsonb(r) FROM public.receitas r WHERE r.id = v_l2_id),
      'motivo', btrim(p_motivo),
      'competenciaAberta', v_competencia
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'competencia', v_competencia,
    'lancamento_original_id', v_l1.id,
    'lancamento_estorno_id', v_e1_id,
    'lancamento_novo_id', v_l2_id,
    'valor_total_preservado', v_l1.valor,
    'valor_dinheiro', p_valor_dinheiro,
    'valor_pix', p_valor_pix,
    'valor_outros', p_valor_outros
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.retificar_custodia_receita_competencia_aberta(text, numeric, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.retificar_custodia_receita_competencia_aberta(text, numeric, numeric, numeric, text) TO authenticated;

COMMIT;
