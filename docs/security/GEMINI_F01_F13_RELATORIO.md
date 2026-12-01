## Declaração de Escopo, Proveniência e Limitações do Ambiente

Esta auditoria foi conduzida em modo **estritamente somente leitura (READ-ONLY)** — nenhuma edição, migration, RPC, operação de escrita no Supabase, commit, branch, push ou deploy foi executado.

* **Workspace local (`/app/applet`):** Sandbox local isolado (**sem diretório `.git`**, **sem pasta `supabase/`** e **não conectado** ao repositório GitHub `nelsaline/erp-financeiro-adbras-pb`).
* **Evidências efetivamente auditadas:**
  1. Artefatos e snapshots em `/public/assets/aistudio/`:
     * `Login_5b46a23d.tsx` (`L1–1023`), `App_a92a3d14.tsx` (`L1–250`, `L890–1050`), `Header_acc7e358.tsx` (`L1–200`), `ReceitasList_b4ea241e.tsx` (`L105–230`), `DespesasList_46c006f7.tsx` (`L100–230`).
     * `databaseService_efcbf53b.txt` (`L75–475`, `L1730–2050`, `L2950–3025`, `L3240–3420`, `L5150–5300`, `L5580–5960`, `L6085–6500`, `L6790–7726`).
     * `DIFF-R31_1__cda4e9ec.txt` (`L1–275`: patches R3.1 de B3 e Fechamento de Culto).
     * `20261120190000_governanca_allowlist_rpc_custodia_616c3837.sql` (`L1–663`).
     * `SupabaseExport_e376411a.tsx` (`L175–250`, script legado de referência).
     * `Texto_20colado_2820261120-131413_29_f7e54cda.txt` (`CUSTÓDIA-ARCH-001`, evidências da worktree `criterio1-impl` em `f7e871c` + sondagens REST GET no LIVE `zrmknlxdwilrfpptfwsb`).
  2. Arquivo local do sandbox `/src/context/CompetenciaContext.tsx` (`L1–48`), apenas para contraste de baseline.
* **Regra de rastreabilidade:** Fatos sobre `nelsaline/erp-financeiro-adbras-pb` (`main`), sobre as worktrees (`etapa0`, `criterio1-impl`), sobre a migration `20261120210000_harden_identity_helpers.sql` (ausente aqui) e sobre o catálogo interno do Supabase LIVE (`pg_policies`, `pg_proc`, `pg_constraint`, `pg_trigger`, `usuarios` reais) são explicitamente marcados como **`NÃO COMPROVADO`**.

---

## 1. Diagnóstico Executivo

**Veredito Geral:** **`NÃO APTO PARA PRODUÇÃO / OPERAÇÃO FINANCEIRA IRRESTRITA`**.

O sistema apresenta avanços pontuais em camadas específicas (ex.: sub-ledger `creditos_repasse`, RPCs de retificação em competência aberta com `REVOKE` parcial, e validação de disponibilidade de custódia fail-closed no cliente quando offline), porém **falha em requisitos estruturais P0 de segurança, integridade transacional, persistência SSOT e controle de competência**:

1. **Identidade e Autorização Quebradas no Cliente e Parciais no Banco:** O frontend sintetiza identidade e privilégios a partir de `user_metadata`, lista estática `listUsers` por e-mail e `localStorage` (`st_current_user`), ignora a flag `ativo` em `public.usuarios` (`getUsuarioByAuthUid` força `ativo: true`) e não exige sessão JWT em `addReceita`/`addDespesa`. No SQL auditado (`20261120190000`), `consumir_creditos_repasse_filial` concede alçada financeira na Sede a `ADMIN`/`ADMIN_GERAL`/`PASTOR`, bloqueia `TESOUREIRO`/`SEGUNDO_TESOUREIRO` na Sede e aceita `p_usuario_id` enviado pelo cliente.
2. **Persistência e Atomicidade Incompletas (B3, Culto, Fechamento, B2):** `fechamentos_unidade` e `repasses_institucionais_recebidos` **não existem no LIVE** (`404 PGRST205` conforme `CUSTÓDIA-ARCH-001:669,678,691`); fechamento de competência, fechamentos de culto e B3 dependem de `localStorage`. Não há transação PostgreSQL entre débito da congregação e crédito da Sede em B3, nem entre upload/receitas/`st_fechamentos_culto` no fechamento de culto.
3. **Competência (`CT-COMP-001`) Sem Lastro Server-Side e Ausente nos Snapshots Base:** Nos snapshots auditados (`CompetenciaContext.tsx:12,20`, `ReceitasList:195`, `DespesasList:191`), a competência padrão inicia em `'2026-11'` e formulários resetam para a data de hoje (`new Date()`), enquanto `addReceita`/`addDespesa` derivam a competência da string `data.slice(0, 7)` e aceitam flags de bypass (`allowExecucaoRepassePendente`). O novo `competenciaStore.ts` observado na worktree `criterio1-impl` (`CUSTÓDIA-ARCH-001:8,245,654`) continua baseado em `localStorage` (`st_competencia_ativa`) e é **`NÃO COMPROVADO`** no `main`.
4. **Risco de Esquema (Schema Drift) no LIVE:** A contrapartida B3 na Sede perde vínculo de competência de origem e data efetiva no banco porque `receitas.competencia_origem_repasse`, `receitas.meio_financeiro` e `receitas.data_execucao` retornam `42703` no LIVE (`CUSTÓDIA-ARCH-001:676–677,698–699`).

* **Escopo operacional seguro hoje:** Operação piloto real **apenas controlada/assistida** para Nova República (`FILIAL_10`, `databaseService_efcbf53b.txt:3362–3363`) fica **BLOQUEADA** até fechar os itens `P0` de identidade, RLS, `fechamentos_unidade` server-side e atomicidade B3/Culto. Movimentos históricos anteriores ao corte permanecem exclusivamente nos livros físicos (SSOT histórico).

---

## 2. Matriz de Achados (`P0` / `P1` / `P2`)

| ID | Sev. | Arquivo e Linha | Evidência Concreta | Cenário de Falha | Impacto | Correção Recomendada | Teste Negativo Necessário |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **F-01** | **P0** | `Login_5b46a23d.tsx:148–170`; `App_a92a3d14.tsx:920–925, 956–961` | Fallback em `authData.user.user_metadata.role/filialId` e em `listUsers.find(u => u.email === ...)` com `ativo: true` forçado. | Usuário autenticado no Supabase Auth sem linha em `public.usuarios`, ou com cadastro desativado/divergente, assume perfil estático ou de `user_metadata` por e-mail. | **Escalada de privilégio / bypass de inativação:** Acesso como ADMIN/TESOUREIRO sem vínculo ativo em `public.usuarios`. | Remover integralmente fallbacks por `user_metadata` e `listUsers` no login e no observer de sessão; exigir linha única e `ativo = true` em `public.usuarios`. | Autenticar usuário no Auth sem registro em `public.usuarios` (ou com `ativo=false`) e com `user_metadata.role='ADMIN'`; login e `getSession()` devem falhar fechados (`Acesso Negado`). |
| **F-02** | **P0** | `databaseService_efcbf53b.txt:3254–3286` (`getUsuarioByAuthUid`) | `select('id, uid, nome, email, perfil, igreja_id')` **não seleciona `ativo`**, força `ativo: true` (`L3285`), e faz fallback `.eq('id', authUid)` (`L3267–3276`). | Usuário marcado com `ativo = false` em `public.usuarios` passa a ter `ativo: true` no frontend; registro legado sem `uid` vinculado resolve por `id`. | Usuário bloqueado/demitido continua operando o ERP na UI. | Selecionar `ativo` explicitamente (`WHERE uid = auth.uid() AND ativo IS TRUE`), remover fallback por `id`, retornar `null` se inativo ou múltiplo. | Setar `ativo = false` no banco para usuário existente e chamar `getUsuarioByAuthUid`; deve retornar `null` e encerrar sessão local. |
| **F-03** | **P0** | `App_a92a3d14.tsx:136–139, 174–182`; `databaseService_efcbf53b.txt:1808–1810, 1930–1934, 6135–6138` | `st_current_user` lido do `localStorage` no boot de `App`, em `deleteReceita`, `addDespesa` (`userEmail`, `userRole`, `userFilial`) e `consumirCreditosRepasseFilial` (`usuarioId`, `usuarioNome`). | Usuário altera JSON de `st_current_user` no DevTools ou opera com sessão expirada; `addReceita` (`L1744–1797`) e `addDespesa` (`L1923–2021`) não chamam `assertActiveSupabaseSession()`. | **Spoofing de identidade/unidade no cliente** e gravações com autoria falsificada. | Exigir `assertActiveSupabaseSession()` em toda escrita financeira e derivar identidade/perfil/`igreja_id` exclusivamente do servidor (`auth.uid()` + `public.usuarios`), nunca de `localStorage`. | Adulterar `st_current_user` no `localStorage` para `filialId: 'SEDE', role: 'ADMIN'` com sessão de filial ou sem JWT; escrita/RPC deve falhar com `401/403`. |
| **F-04** | **P0** | `20261120190000_..._616c3837.sql:12–226` (`consumir_creditos_repasse_filial`) | `REVOKE` só de `anon` (falta `FROM PUBLIC`, `L225`); `search_path = public, pg_temp` sem `pg_catalog` (`L25`); autoriza `ADMIN`/`ADMIN_GERAL`/`PASTOR` na Sede e bloqueia `TESOUREIRO`/`SEGUNDO_TESOUREIRO` na Sede (`L55–65`); confia em `get_user_role()`/`get_user_filial_id()` não endurecidos (`L45–46`) e em `p_usuario_id`/`p_usuario_nome` (`L190–191`). | 1) `PUBLIC` mantém `EXECUTE` por padrão do PG; 2) Tesoureiro da Sede legítimo recebe `403`, enquanto `ADMIN`/`PASTOR` operam finanças; 3) `p_idempotency_key NULL` (`L81–101`) permite duplo consumo; 4) `hashtext` 32-bit + `#item_` permite colisão/bypass de idempotência; 5) sem insert em `auditoria_logs`. | **Violação da matriz de alçada, quebra de isolamento, risco de duplo consumo e sequestro de `search_path`.** | `REVOKE ALL FROM PUBLIC, anon`; `SET search_path = pg_catalog, public, pg_temp`; validar `auth.uid()` + `ativo = true` + `TESOUREIRO`/`SEGUNDO_TESOUREIRO` (`igreja_id = 'SEDE'` para Sede ou `= p_igreja_id` para filial); tornar `p_idempotency_key` obrigatório; derivar executor do servidor e gravar `auditoria_logs`. | Chamar RPC como `PASTOR` ou `ADMIN` da Sede -> exigir `403`; chamar como `TESOUREIRO` da Sede -> permitir; enviar `p_idempotency_key = NULL` -> exigir `400`; chamar como `TESOUREIRO` da `FILIAL_01` para `FILIAL_10` -> exigir `403`. |
| **F-05** | **P0** | `20261120190000_..._616c3837.sql:230–660` (`retificar_custodia_*`); `CUSTÓDIA-ARCH-001:678–679` | Checa apenas `public.prestacoes_contas` (`L312–315, L528–532`), ignorando `public.periodos_encerrados` (que existe no LIVE, `CUSTÓDIA-ARCH-001:167,693`) e inexistindo `fechamentos_unidade` (`404`). | Competência encerrada em `periodos_encerrados` sem linha em `prestacoes_contas` aceita retificação local livre de custódia. Além disso, em `despesa` (`L371`) grava `v_uid::text` em `retificado_por_id` (em vez de FK/UUID ou ID da retificação, dependendo do contrato) e em `receita` (`L629–643`) falta validar contra `periodos_encerrados`. | Mutação contábil em período encerrado. | Consultar também `public.periodos_encerrados` (e futura tabela canônica de fechamento) dentro do advisory lock antes de permitir retificação em competência aberta. | Inserir fechamento em `periodos_encerrados` sem registro em `prestacoes_contas` e invocar `retificar_custodia_receita_competencia_aberta`; deve retornar `42501`. |
| **F-06** | **P0** | `databaseService_efcbf53b.txt:108–189, 1746–1747, 1936–1937`; `CUSTÓDIA-ARCH-001:678,691` | `isCompetenciaFechada` e `assertCompetenciaAberta` consultam exclusivamente `localStorage` (`st_fechamentos_unidade`, `st_prestacoes`). Tabela `fechamentos_unidade` retorna `404 PGRST205` no LIVE. | Usuário limpa `localStorage` ou usa outro navegador/sessão e grava `INSERT`/`UPDATE` em `receitas` ou `despesas` de mês já fechado/homologado. | **Reabertura silenciosa de competência encerrada no banco de produção.** | Persistir fechamentos/encerramentos no PostgreSQL e impor bloqueio via **trigger + RLS** diretamente em `receitas`, `despesas` e `movimentacoes_custodia`. | Limpar `localStorage` no navegador de usuário autenticado e tentar `supabase.from('despesas').insert(...)` para competência encerrada; o banco deve rejeitar a escrita. |
| **F-07** | **P0** | `databaseService_efcbf53b.txt:5810–5947` (`executarRepassePendente`); `DIFF-R31_1:51–171` | Débito (`addDespesa`, `L5867`) e crédito na Sede (`confirmarRecebimentoRepasseInstitucional`, `L5882`) ocorrem em chamadas HTTP independentes, sem transação PostgreSQL. `st_repasses_institucionais_recebidos` e `st_autorizacoes_repasse` vivem só em `localStorage` (`404` no LIVE). | Falha de rede/RLS/validação na etapa 2 deixa a despesa debitada na congregação sem receita correspondente na Sede. | **Desbalanceamento interunidade** e perda de rastreabilidade contábil. | Substituir o fluxo B3 por uma única **RPC transacional** no PostgreSQL (`SECURITY DEFINER`) que valide autorização, debite a filial, credite a Sede e atualize o status na mesma transação. | Simular erro de constraint/RLS na criação da receita da Sede durante `executarRepassePendente`; verificar rollback completo da despesa na congregação. |
| **F-08** | **P0** | `DIFF-R31_1:65–147` (R3.1 B3) e `databaseService_efcbf53b.txt:250–273` (`mapReceitaToDB`) | 1) `contrapartidaCompativel` (`L65–68`) não verifica `cancelado`, `statusContabil`, `retificadoPorId`, `estornoDeId`, `meioFinanceiro`; 2) se cache local tem `rec_repasse_*` e remoto não tem, lança bloqueio permanente (`L129–135`); 3) ajuste de data (`L108–110`) faz `upsert(corrigida)` completo; 4) `receitas.competencia_origem_repasse` / `data_execucao` / `meio_financeiro` não existem no LIVE (`42703`, `CUSTÓDIA-ARCH-001:698–699`). | Reconfirmação encontra contrapartida cancelada/estornada na Sede e dá como válida; cache sujo trava o repasse; envio de colunas ausentes causa erro `42703` ou perda de vínculo de competência no banco. | Confirmação de recebimento sobre lançamento inválido/estornado e perda de lastro da competência de origem na Sede. | Validar estado contábil completo (`!cancelado && statusContabil !== 'RETIFICADO' && !estornoDeId`), atualizar apenas coluna necessária com lock/versão, e alinhar schema de `receitas` ou usar RPC dedicada. | Criar contrapartida `rec_repasse_*` na Sede com `cancelado = true` ou `status_contabil = 'RETIFICADO'` e tentar confirmar recebimento B3; deve bloquear como incompatível. |
| **F-09** | **P1** | `DIFF-R31_1:175–268` (R3.1 Fechamento de Culto); `databaseService_efcbf53b.txt:6791–6977` | 1) `competenciaCulto = String(params.data \|\| '').slice(0, 7)` checa apenas `length < 7` (`L184–187`), aceitando formato não-ISO; 2) validação de competência fechada e unicidade (`duplicado`) usam apenas `localStorage` (`st_fechamentos_culto` não existe no banco); 3) upload (`L198–203`) antecede o `upsert` (`L228`), dependendo de `storage.remove` best-effort (`L251–263`); 4) modo `CONFERENCIA` só checa cache local. | String de data malformada burla verificação de competência; dois operadores criam fechamentos duplicados no mesmo culto; falha na compensação deixa arquivo órfão no bucket; troca de dispositivo perde todo o histórico de fechamentos de culto. | Duplicidade de arrecadação de culto, ausência de SSOT de conferência e comprovantes órfãos. | Validar regex `^\d{4}-\d{2}-\d{2}$`, criar tabela + RPC transacional `fechamentos_culto` no Supabase, e vincular/confirmar comprovante após persistência ou limpar via rotina assíncrona rastreada. | Enviar `params.data = "15/11/2026"` para competência `2026-11` fechada; deve ser rejeitado por formato inválido antes de qualquer upload. |
| **F-10** | **P1** | `databaseService_efcbf53b.txt:144–146, 1747, 1937`; `ReceitasList:195`; `DespesasList:191`; `CompetenciaContext.tsx:12,20` | Flags `allowExecucaoRepassePendente`, `permitirCompetenciaFechada`, `isExecucaoRepassePendente` desligam completamente `assertCompetenciaAberta` (`L144–146`). Formulários reiniciam `data` com `new Date()` e `CompetenciaContext` inicializa `'2026-11'`. | Qualquer chamada passando `permitirCompetenciaFechada: true` insere receita ou despesa arbitrária em mês fechado; troca de mês no calendário gera lançamento automático na competência errada. | Quebra de `CT-COMP-001` (lançamento fora da competência escolhida explicitamente) e bypass de fechamento. | Eliminar bypass genérico em `addReceita`/`addDespesa` (mover quitação de repasse pendente para RPC própria), inicializar competência nula exigindo escolha explícita do usuário e vincular data padrão do formulário à competência selecionada. | Chamar `addDespesa` com `{ permitirCompetenciaFechada: true, categoria: 'Manutenção', data: '2026-09-10' }` em mês fechado; deve ser rejeitado. |
| **F-11** | **P1** | `databaseService_efcbf53b.txt:2956–2979` (`addAuditoriaLog`) e `DIFF-R31_1:84` | `addAuditoriaLog` captura `error` e `catch` apenas com `console.warn` (`L2966–2971`); chamadas em `addReceita` (ausente!), `addDespesa` (`L2006`), `deleteReceita` (`L1842`), `DIFF-R31_1:84` não usam `await` nem falham se a trilha de auditoria não persistir. | Falha de RLS/esquema em `auditoria_logs` (nota: `auditoria_logs.event_code` retorna `42703` no LIVE, `CUSTÓDIA-ARCH-001:703`) grava a movimentação financeira sem trilha de auditoria no banco. | Operações financeiras efetivadas sem rastro de auditoria no SSOT. | Tornar a geração do log parte da própria RPC transacional no PostgreSQL (`INSERT INTO auditoria_logs` na mesma transação) e corrigir drift de `event_code`. | Negar `INSERT` em `auditoria_logs` (ou provocar erro de coluna) e executar operação financeira crítica; a operação inteira deve sofrer rollback. |
| **F-12** | **P1** | `CUSTÓDIA-ARCH-001:227,265,688` | `GET /rest/v1/igrejas?select=id&limit=1` com chave `anon`/publishable retornou registro real (`SEDE`) em ambiente LIVE. | Qualquer cliente não autenticado com a chave pública extraída do bundle lê estrutura e dados de congregações. | Exposição não autenticada de dados institucionais. | Restringir `SELECT` de `public.igrejas` apenas a usuários `authenticated` ativos (revogar `anon`). | Executar `GET /rest/v1/igrejas` apenas com publishable key sem Bearer de usuário autenticado; exigir `401/403` ou `[]`. |
| **F-13** | **P2** | `databaseService_efcbf53b.txt:3362–3363` (`getIgrejas`) | `financeiramenteAtiva = certMap.has(row.id) \|\| row.id === 'FILIAL_10' \|\| isSede` e `competenciaAtivacao = certMap.get(row.id) \|\| (row.id === 'FILIAL_10' ? '2026-09' : undefined)`. | Regra de ativação financeira do piloto (`FILIAL_10`) e data de corte (`2026-09`) hardcoded no cliente quando `saldos_iniciais_certificados` falha ou retorna parcial (`L3322`). | Se `saldos_iniciais_certificados` não estiver acessível ou tiver outro corte oficial, o frontend assume `'2026-09'` localmente. | Tornar `saldos_iniciais_certificados` (ou tabela de corte oficial no DB) obrigatório e falhar fechado se a leitura institucional não puder confirmar a data de corte. | Simular erro de permissão em `saldos_iniciais_certificados` durante `getIgrejas`; não assumir `2026-09` silenciosamente para ativação financeira. |

---

## 3. Mapa de Riscos de Identidade e RLS

### Cadeia Atual de Identidade (`Auth -> public.usuarios -> localStorage -> Helpers -> RPC/RLS`)

```text
[1. Supabase Auth JWT]
   └─► Login.tsx:146 / App.tsx:919,955 -> databaseService.getUsuarioByAuthUid(auth.uid)
          ├─► ERRO CRÍTICO 1 (databaseService:3256,3267,3285):
          │     Não seleciona `ativo`; força `ativo: true`; cai para `.eq('id', authUid)`.
          ├─► ERRO CRÍTICO 2 (Login.tsx:149-170 / App.tsx:920-925,956-961):
          │     Se `usuarios` retornar null, usa `user_metadata` ou `listUsers` estático por e-mail!
          └─► ERRO CRÍTICO 3 (App.tsx:136,1002 / databaseService:1930,6135):
                Salva e lê `st_current_user` no `localStorage` como fonte de role/filial/id nas escritas.

[2. Helpers SQL e SECURITY DEFINER]
   ├─► Legado conhecido (SupabaseExport:191-216):
   │     `get_user_filial_id()` e `get_user_role()` sem `SET search_path`, sem `ativo = true`,
   │     com fallback perigoso para `'SEDE'` e `'TESOUREIRO'`, usando `uid OR id`.
   ├─► Estado atual no LIVE / `20261120210000_harden_identity_helpers.sql`:
   │     NÃO COMPROVADO (migration 20261120210000 ausente neste ambiente; catálogo LIVE inacessível).
   └─► `20261120190000_..._616c3837.sql`:
         • `consumir_creditos_repasse_filial` (L12-226):
           - Falta `REVOKE ALL FROM PUBLIC` (L225).
           - `search_path = public, pg_temp` sem `pg_catalog` (L25).
           - Autoriza `ADMIN`/`ADMIN_GERAL`/`PASTOR` na `SEDE`; exclui `TESOUREIRO`/`SEGUNDO_TESOUREIRO` na `SEDE` (L55-65).
           - Confia em `p_usuario_id` e `p_usuario_nome` do cliente (L190-191).
         • `retificar_custodia_despesa_competencia_aberta` (L230-444) e `retificar_custodia_receita_competencia_aberta` (L452-660):
           - Fazem lookup direto `WHERE u.uid = v_uid::text AND COALESCE(u.ativo, false)` (L262, L483-484).
           - Restringem a `TESOUREIRO` e `SEGUNDO_TESOUREIRO` na própria `igreja_id` (Sede inclusa por `v_igreja_id = 'SEDE'`).
           - Ainda ignoram `periodos_encerrados` (L312-315, L528-532).
```

### Mapa de Risco por Tabela Prioritária

| Tabela | Evidência de Acesso / Existência (`CUSTÓDIA-ARCH-001`) | Risco de RLS e Escrita | Status de Comprovação |
| :--- | :--- | :--- | :--- |
| **`receitas`** | `GET` com `anon` retornou `200 []` (`L226`). Faltam colunas `competencia_origem_repasse`, `meio_financeiro`, `data_execucao`, `versao_custodia_snapshot`, `comprovante_path` (`42703`, `L698–702`). | Nenhuma migration do repo define/versiona suas políticas (`L668, 862`). Não se distingue `200 []` de "tabela vazia com `INSERT/SELECT` permissivo" vs "RLS restritivo". Escritas no app sem `assertActiveSupabaseSession()` em `addReceita`. | **RLS: `NÃO COMPROVADO`** (risco P0 até auditar `pg_policies`). |
| **`despesas`** | `GET` com `anon` retornou `200 []` (`L226`). Faltam colunas `meio_financeiro`, `versao_custodia_snapshot`, `is_execucao_repasse_pendente`, `is_adiantamento_repasse` (`42703`, `L699–701`). | Nenhuma migration do repo define/versiona suas políticas (`L668, 862`). Nenhuma trava de servidor contra competência fechada ou saldo negativo; `addDespesa` não chama `assertActiveSupabaseSession()`. | **RLS: `NÃO COMPROVADO`** (risco P0 até auditar `pg_policies`). |
| **`movimentacoes_custodia`** | `GET` com `anon` retornou `401 42501` (`L225`). `addMovimentacaoCustodia` chama `assertActiveSupabaseSession()`. | `anon` bloqueado por falta de `GRANT`. Políticas de `SELECT`/`INSERT` para `authenticated` (isolamento por `igreja_id` + perfil financeiro + `ativo = true` + competência aberta) não puderam ser lidas. | **RLS `authenticated`: `NÃO COMPROVADO`**. |
| **`prestacoes_contas`** | `GET` com `anon` retornou `200 []` (`L226`). Faltam `versao`, `hash`, `hash_integridade`, `competencia` (`42703`, `L704`). | RPCs `retificar_custodia_*` consultam `prestacoes_contas`, mas a aprovação/retificação de prestações em `databaseService.ts:7125–7298` persiste majoritariamente em `st_prestacoes` (`localStorage`). Políticas reais desconhecidas. | **RLS: `NÃO COMPROVADO`**. |
| **`periodos_encerrados`** | `GET` com `anon` retornou `200 []` (`L167, 226`). | Tabela existe no LIVE, porém **não é consultada** por `retificar_custodia_*` nem por `addReceita`/`addDespesa` (`assertCompetenciaAberta` lê `localStorage`, e `fechamentos_unidade` retorna `404` no LIVE). | **RLS e uso efetivo: `NÃO COMPROVADO`**. |
| **`saldos_iniciais_certificados`** | `GET` com `anon` retornou `401 42501` (`L225`). | `anon` bloqueado por falta de `GRANT`. Usada como SSOT em `getSaldoInicialCertificado` (`databaseService:7400–7438`), porém com fallback silencioso para cache em memória (`L7436`) e regra hardcoded de `FILIAL_10` em `getIgrejas` (`L3362–3363`). Políticas `authenticated` desconhecidas. | **RLS `authenticated`: `NÃO COMPROVADO`**. |

---

## 4. Auditoria de Competência (`CT-COMP-001`)

A análise confronta o código de produção/snapshots anexado, o sandbox local e as referências documentadas da worktree `criterio1-impl` (`CUSTÓDIA-ARCH-001`):

1. **Estado inicial não é nulo nos snapshots nem no sandbox:**
   * Em `/src/context/CompetenciaContext.tsx:12,20`, o estado inicial é hardcoded como `'2026-11'` (`useState<string>('2026-11')`), e `sincronizarCompetenciaUnidade` (`L22–28`) promove automaticamente a data mais recente `>= '2026-11'`. Não há escolha explícita obrigatória após o login.
   * Na worktree `criterio1-impl` (`CUSTÓDIA-ARCH-001:8,221,245,430–436,586,654`), foi reportada a criação não-commitada de `src/competenciaStore.ts` (`st_competencia_ativa`) e `assertCompetenciaAtiva`, mas o código-fonte desse arquivo **não está neste pacote de evidências** (`NÃO COMPROVADO` em `main` e nos diffs anexados) e, segundo o próprio diagnóstico (`L654`), ainda depende de `localStorage`.
2. **Formulários usam data atual (`new Date()`), gerando desvio silencioso de competência:**
   * `ReceitasList_b4ea241e.tsx:118` exibe `competenciaAtual = new Date()...`, e após salvar (`L195, L213`) reseta `formData.data` para `new Date().toISOString().split('T')[0]`.
   * `DespesasList_46c006f7.tsx:191` também reseta `formData.data` para `new Date().toISOString().split('T')[0]`.
   * Se o operador selecionar uma competência anterior/futura para trabalhar (ex.: fechar novembro em dezembro, ou testar dezembro), o lançamento cai na competência do relógio do sistema operacional.
3. **Ausência ou divergência de competência nas escritas:**
   * `mapReceitaToDB` (`databaseService_efcbf53b.txt:195–196`) e `mapDespesaToDB` (`L339–340`) fabricam silenciosamente `dataStr = item.data || new Date().toISOString().split('T')[0]` e `competencia = dataStr.slice(0, 7)`. Nenhuma exceção é lançada se `item.data` vier vazio ou fora da competência selecionada na sessão.
   * No fechamento de culto (`DIFF-R31_1:184–187`), `competenciaCulto = String(params.data || '').slice(0, 7)` valida somente `competenciaCulto.length < 7`. Uma string como `"21/11/2026"` gera `"21/11/2"` (comprimento 7), passa no filtro de formato e **burla** a verificação de `obterFechamentoVigente` (`filial, comp`).
4. **Competência de origem vs. data efetiva em repasses/transferências:**
   * Em `executarRepassePendente` (`databaseService_efcbf53b.txt:5825, 5843, 5864`), a despesa na filial recebe `data: dataEfetiva` e `competenciaOrigemRepasse: params.mesReferencia`. No LIVE, `despesas.competencia_origem_repasse` existe (`200`, `CUSTÓDIA-ARCH-001:698`).
   * Porém, na contrapartida da Sede (`receitas`), `mapReceitaToDB` (`L250–273`) **não envia** `competencia_origem_repasse` nem `data_execucao`, e essas colunas retornam **`42703` (inexistentes)** no LIVE (`CUSTÓDIA-ARCH-001:676–677, 698–699`). Em R3.1 (`DIFF-R31_1:104–110`), quando `dataExecucao` não é informada, o sistema chega a sobrescrever `remota.data` para `${params.mesReferencia}-01`, misturando competência de origem com data de caixa efetiva.
5. **Bypasses explícitos de guarda de competência:**
   * `assertCompetenciaAberta` (`databaseService_efcbf53b.txt:144–146`) retorna imediatamente sem erro se `options?.allowExecucaoRepassePendente` for `true`.
   * `addReceita` (`L1747`) aciona esse bypass via `(item as any).permitirCompetenciaFechada`.
   * `addDespesa` (`L1937`) aciona esse bypass via `(item as any).isExecucaoRepassePendente || (item as any).permitirCompetenciaFechada`.
   * Como não há validação no banco nem restrição estrita para esses campos, qualquer mutação com essa flag ignora totalmente o bloqueio de mês fechado no cliente.

---

## 5. Auditoria de B3 e Fechamento de Culto

### B3 — Repasse Institucional (`DIFF-R31_1:1–174` + `databaseService_efcbf53b.txt:5810–5947`)

* **Avanços confirmados no patch R3.1 (`DIFF-R31_1`):**
  * Fail-closed se `!isSupabaseConfigured` (`L34–38`) ou se a consulta remota (`select('*').eq('id', id).maybeSingle()`, `L51–63`) falhar.
  * Bloqueia quando há registro divergente remoto (`L82–102`) e impede avanço de `st_repasses_institucionais_recebidos` para antes da confirmação remota (`L16, L166–171`).
* **Falhas graves remanescentes (que mantêm B3 como `NÃO APTO`):**
  1. **Ausência de transação PostgreSQL entre as duas pernas (`databaseService_efcbf53b.txt:5867` vs `L5882`):** O débito da filial (`addDespesa`) é commitado antes e fora da transação do crédito da Sede (`confirmarRecebimentoRepasseInstitucional`). Se o crédito na Sede falhar por conflito financeiro, erro de rede ou RLS, o débito permanece gravado na congregação e o dinheiro "desaparece" contabilmente entre unidades.
  2. **Comparação de compatibilidade incompleta (`DIFF-R31_1:65–68`):** `contrapartidaCompativel` verifica somente `filialId === 'SEDE'`, `valor` e `formaPagamento`. **Ignora** `cancelado`, `statusContabil` (`RETIFICADO` / `ESTORNO_COMPENSATORIO`), `retificadoPorId`, `estornoDeId` e `meioFinanceiro`. Uma receita já estornada ou cancelada na Sede é aceita como contrapartida válida.
  3. **Cache local sujo causa dead-lock (`DIFF-R31_1:129–135`):** Se `st_receitas` tiver `rec_repasse_*` localmente (ex.: cache antigo), mas o registro não existir no remoto (`remota === null`), a execução lança erro definitivo em vez de reconciliar/invalidar cache ou consultar por chave institucional em RPC.
  4. **Sobrescrita LWW na correção de data (`DIFF-R31_1:108–110`):** Quando `remota.data !== dataNecessaria`, envia `upsert` da linha inteira (`{ ...remota, data: dataNecessaria }`) sem lock otimista/`UPDATE` restrito por campo, podendo sobrescrever alterações concorrentes.
  5. **Auditoria sem `await` e tabelas ausentes (`DIFF-R31_1:84, 171`):** O log de bloqueio por divergência financeira não usa `await` e `addAuditoriaLog` engole erros; `st_repasses_institucionais_recebidos` e `st_autorizacoes_repasse` continuam apenas em `localStorage` (`404` no LIVE).

### Fechamento de Culto (`DIFF-R31_1:175–268` + `databaseService_efcbf53b.txt:6790–6977`)

* **Avanços confirmados no patch R3.1 (`DIFF-R31_1`):**
  * Verificação de competência movida para **antes** do upload do comprovante (`L184–203`).
  * Remoção do fallback perigoso `[...initialReceitas]` quando `st_receitas` está vazio (`L208–210`).
  * Batch `upsert(dbRows)` com bloqueio fail-closed antes de gravar `st_receitas` (`L221–240`) e tratamento explícito do retorno `{ error }` de `supabase.storage.from('comprovantes').remove([compPath])` (`L251–263`).
* **Falhas remanescentes:**
  1. **Nenhuma tabela remota para `fechamentos_culto`:** `st_fechamentos_culto` existe somente em `localStorage`. O registro do fechamento do culto, sua co-validação pelo dirigente (`validarFechamentoCulto`, `databaseService:6979–7024`) e a trava de duplicidade (`L6791–6802`) não existem entre dispositivos distintos ou após limpeza de cache.
  2. **Checagem de competência frágil e local:** Depende de `localStorage` (`st_fechamentos_unidade`) e aceita strings não-ISO com 7+ caracteres (`L185`).
  3. **Upload antes do banco e compensação best-effort:** Como `uploadComprovante` executa antes do `upsert` em `receitas`, se o `upsert` falhar e `storage.remove` também falhar por rede/RLS (só loga `console.error`), o arquivo fica órfão no Storage.
  4. **Modo `CONFERENCIA_RECEITAS_EXISTENTES` sem consulta remota:** Quando `receitasExistentesIds` é informado (`novasReceitasCriadas.length === 0`), a conferência soma e valida apenas sobre o array local `st_receitas`, sem confirmar existência/valores no Supabase.
  5. **Log de auditoria não persistido remotamente:** Em `databaseService_efcbf53b.txt:6957–6969`, o log de fechamento de culto grava somente em `st_auditoria_logs` (`localStorage`), sem sequer chamar `this.addAuditoriaLog`!

---

## 6. Fluxo Operacional Completo e Pontos de Bloqueio

| Etapa do Fluxo | Comportamento Atual Evidenciado | Ponto de Bloqueio / Quebra de Integridade |
| :--- | :--- | :--- |
| **1. Login (`Login.tsx`)** | Tenta Supabase Auth; se falhar ou em HML, tenta API/cache; se `public.usuarios` retornar `null`, cai para `user_metadata` e `listUsers` por e-mail. | **BLOQUEIO P0:** Aceita `user_metadata` e `listUsers` estático; gera log com IP aleatório falso (`L192`). |
| **2. Identidade (`getUsuarioByAuthUid` / `App.tsx`)** | Seleciona colunas sem `ativo`, força `ativo: true`, faz fallback por `id` e persiste `st_current_user` em `localStorage`. | **BLOQUEIO P0:** Usuário inativo entra; `localStorage` vira fonte de `role`/`filialId`/`usuarioId` nas operações seguintes. |
| **3. Seleção de Competência (`CompetenciaContext` / telas)** | Sandbox inicia em `'2026-11'`; telas resetam formulários para `new Date()`. (`competenciaStore.ts` de `criterio1-impl` é local e `localStorage`-only). | **BLOQUEIO P1:** Não há bloqueio unificado pré-operação exigindo seleção explícita persistida/validada para a sessão e unidade. |
| **4. Lançamento (`ReceitasList`, `DespesasList`, `Culto`, `B3`)** | UI envia payload com data livre (ou data atual) e sem verificação de sessão JWT em `addReceita`/`addDespesa`. | **BLOQUEIO P0:** Flags `permitirCompetenciaFechada` / `isExecucaoRepassePendente` pulam guarda; Culto aceita data não-ISO e não grava entidade no DB. |
| **5. Persistência (`databaseService.ts` -> Supabase)** | Upserts diretos via PostgREST cliente em `receitas`/`despesas`; `fechamentos_unidade` e tabelas B2/B3 de workflow não existem no DB; B3 faz 2 chamadas separadas. | **BLOQUEIO P0:** Escrita em mês fechado não é bloqueada no DB; B3 sem transação; RLS de `receitas`/`despesas` não comprovada; drift `42703` em `receitas`. |
| **6. Saldo (`calcularBalancoSegregado`)** | Recalculado em memória no cliente a cada render/validação (`CUSTÓDIA-ARCH-001:598–600, 707–711`). `getReceitas` faz fallback silencioso para cache local em erro de leitura (`L667`). | **BLOQUEIO P0:** Janela TOCTOU entre leitura T0, gate T1 e upsert T2 (`L710, 724`); sem trava transacional no DB; leitura degradada pode mascarar saldo real. |
| **7. Auditoria (`auditoria_logs`)** | `addAuditoriaLog` engole erros com `console.warn`; Culto nem chama `addAuditoriaLog`; `event_code` falha por drift `42703` no LIVE. | **BLOQUEIO P1:** Movimentação financeira é concluída sem garantia de registro em `public.auditoria_logs`. |

---

## 7. Plano Técnico de Correção Ordenado por Dependências

*(Alinhado ao piloto Nova República `FILIAL_10` com livros físicos como SSOT histórico até o corte — sem reconstruir setembro/outubro/novembro históricos e mantendo fora do escopo imediato as futuras mudanças de 40% e Regionais.)*

### Fase 0 — Bloqueadores Críticos de Identidade, Helpers e RLS (Pré-requisito absoluto)
1. **Auditar catálogo LIVE (read-only com credencial administrativa):** Exportar `pg_policies`, `pg_proc`, `pg_constraint`, `pg_trigger` e DDL/integridade de `public.usuarios` (`uid` único, não nulo, mapeamento real de usuários ativos da Sede e `FILIAL_10`).
2. **Endurecer Helpers SQL e Matriz Canônica (`20261120210000` + revisão de `20261120190000`):**
   * Helpers `get_user_role()`, `get_user_filial_id()`, `is_active_user()` com `SECURITY DEFINER`, `SET search_path = pg_catalog, public, pg_temp`, exigindo `u.uid = auth.uid()::text AND u.ativo IS TRUE` (sem fallback `'SEDE'`/`'TESOUREIRO'` e sem `OR u.id`).
   * Remover `ADMIN`, `ADMIN_GERAL`, `PASTOR`, `TESOUREIRO_GERAL` das alçadas financeiras operacionais; permitir exclusivamente `TESOUREIRO` e `SEGUNDO_TESOUREIRO` ativos (`igreja_id = 'SEDE'` para Sede; `igreja_id = p_igreja_id` para congregação).
   * Corrigir `consumir_creditos_repasse_filial`: `REVOKE ALL FROM PUBLIC, anon`, `search_path = pg_catalog, public, pg_temp`, `p_idempotency_key` obrigatório, executor derivado de `auth.uid()`, insert obrigatório em `auditoria_logs`.
3. **Versionar e blindar RLS das tabelas financeiras (`receitas`, `despesas`, `movimentacoes_custodia`, `prestacoes_contas`, `periodos_encerrados`, `saldos_iniciais_certificados`, `igrejas`):**
   * Revogar acesso `anon` inclusive de `igrejas`; restringir `SELECT`/`INSERT`/`UPDATE` a usuários `authenticated` ativos e isolados por `igreja_id` (ou escopo Sede para consolidação/homologação).
4. **Limpar Identidade no Frontend (`Login.tsx`, `App.tsx`, `databaseService.ts`):**
   * Excluir fallbacks de `user_metadata` e `listUsers` por e-mail; selecionar `ativo` em `getUsuarioByAuthUid`; exigir `assertActiveSupabaseSession()` em **toda** operação de escrita/RPC; extinguir uso de `st_current_user` para decidir `role`/`filialId`/`usuarioId`.

### Fase 1 — Controle de Competência (`CT-COMP-001`), Corte Piloto e Fechamento no Banco
1. **Persistência real de fechamento/corte:** Substituir `st_fechamentos_unidade` (`localStorage`) por tabela e RPCs reais no PostgreSQL (ou unificar sobre `periodos_encerrados` versionado) + **trigger server-side** em `receitas`, `despesas` e `movimentacoes_custodia` bloqueando qualquer mutação em competência fechada ou anterior à `competencia_entrada` certificada em `saldos_iniciais_certificados` (com exceção exclusiva de RPCs de retificação formal ou quitação de repasse autorizada).
2. **Enforce `CT-COMP-001` no Frontend e Serviço:**
   * Inicializar competência ativa como `null` após login (sem default `'2026-11'` nem avanço automático silencioso), bloqueando telas de lançamento até seleção explícita.
   * Validar no frontend e no serviço que `data` é ISO `YYYY-MM-DD`, corresponde exatamente à competência ativa da sessão e proibir flags de bypass genéricas (`permitirCompetenciaFechada`).
   * Ajustar formulários (`ReceitasList`, `DespesasList`) para nunca resetarem para data fora da competência selecionada e remover hardcode de `FILIAL_10`/`2026-09` em `getIgrejas` quando consulta remota falhar.

### Fase 2 — Atomicidade Transacional (B3, Culto, Custódia e Despesa)
1. **Schema Parity:** Corrigir colunas ausentes no LIVE (`receitas.competencia_origem_repasse`, `data_execucao`, `meio_financeiro`; `prestacoes_contas.versao`, `hash_integridade`; `auditoria_logs.event_code`) e remover referências fantasmas (`contas_financeiras`).
2. **RPC Transacional B3:** Criar `executar_repasse_institucional_atomico` (e tabela real de autorizações/repasses recebidos) executando em **uma única transação PG**: validação de alçada, disponibilidade de custódia com `FOR UPDATE`, débito em `despesas`, crédito compatível em `receitas` na Sede (com validação de estado não cancelado/não estornado), registro formal do repasse e insert em `auditoria_logs`.
3. **RPC + Tabela de Fechamento de Culto:** Persistir `fechamentos_culto` no Supabase em transação conjunta com a criação das receitas (`CONFERENCIA` validando IDs no servidor) e tratar ciclo de comprovante com verificação explícita e reconciliação de órfãos.
4. **Proteção transacional de saldo (`custodia_posicao` / `FOR UPDATE` conforme Opção 3 de `CUSTÓDIA-ARCH-001`):** Eliminar janela TOCTOU em `addDespesa`/`updateDespesa` e B2 com bloqueio concorrencial no banco.

### Fase 3 — Auditoria Estrita e Bateria de Homologação (Pré-liberação `FILIAL_10`)
1. Mover emissão de `auditoria_logs` críticos para dentro das RPCs transacionais (falha no log aborta a operação).
2. Executar bateria automatizada de testes **positivos e negativos** contra ambiente de homologação com Supabase real (identidade inativa, cross-filial, `ADMIN`/`PASTOR` bloqueados em escrita financeira, mês fechado direto no PostgREST, concorrência paralela, falha simulada na 2ª perna B3, replay de idempotência).

---

## 8. Evidências Que Ainda Precisam Ser Verificadas

### A. No Repositório Real (`nelsaline/erp-financeiro-adbras-pb` e worktrees `etapa0` / `criterio1-impl`)
1. Código integral de `supabase/migrations/20261120210000_harden_identity_helpers.sql` e da versão atualizada (se houver) de `20261120190000_governanca_allowlist_rpc_custodia.sql` — **`NÃO COMPROVADO`**.
2. Suite de testes SQL `supabase/tests/governanca_allowlist_rpc_custodia.integration.sql` e demais testes `.integration.sql` citados em `CUSTÓDIA-ARCH-001:21–26` — **`NÃO COMPROVADO`**.
3. Arquivos `src/competenciaStore.ts`, `src/utils/competenciaFilter.ts` e versão atual de `src/lib/databaseService.ts` / `src/context/CompetenciaContext.tsx` no `main` e em `criterio1-impl` (e qual commit exato está publicado no bundle da Vercel) — **`NÃO COMPROVADO`**.
4. Conteúdo completo de todas as ~25 migrations listadas em `criterio1-impl` (`CUSTÓDIA-ARCH-001:455–463, 857`), especialmente `20261003120000`, `20261102110000`, `20261103230000`, `20261104010000`, `20261104020000`.

### B. No Catálogo do Supabase LIVE (`zrmknlxdwilrfpptfwsb`)
1. **`pg_policies`** completo para `receitas`, `despesas`, `movimentacoes_custodia`, `prestacoes_contas`, `periodos_encerrados`, `saldos_iniciais_certificados`, `usuarios`, `igrejas`, `auditoria_logs`, `creditos_repasse`, `movimentacoes_credito_repasse` (para encerrar a dúvida sobre `200 []` em acessos anônimos e validar isolamento entre filiais para `authenticated`).
2. **`pg_proc`** (definição real em produção, `prosecdef`, `proconfig`/`search_path`, `proowner`, `EXECUTE` grants para `PUBLIC`, `anon`, `authenticated`) das funções `get_user_role`, `get_user_filial_id`, `consumir_creditos_repasse_filial`, `retificar_custodia_receita_competencia_aberta`, `retificar_custodia_despesa_competencia_aberta`, `cancelar_movimentacao_custodia_atomico` e `registrar_adiantamento_repasse_transacional`.
3. **`pg_constraint`, `pg_indexes` e `pg_trigger`** em `receitas`, `despesas`, `movimentacoes_custodia` e `usuarios` (unicidade de `uid`, coluna `ativo` real, constraints de saldo/competência fechada e triggers ativos).
4. **Estado cadastral sanitizado de `public.usuarios` e `saldos_iniciais_certificados` para `SEDE` e `FILIAL_10`:** confirmar que todos os operadores reais possuem `uid` único vinculado ao `auth.users`, `ativo = true`, `perfil` restrito a `TESOUREIRO`/`SEGUNDO_TESOUREIRO` e `competencia_entrada` certificada no banco.
