# DE × PARA
- Dynamic editing lives in `/configuracao-de-para`; Formatação summarizes and approves output. QueryClient retains extraction rows only in browser memory across navigation — separates setup from operation without uploading all source rows.
- Cloud stores source-field metadata and immutable configurations by layout/distributor/tab/front; verified Lovable handlers validate targets and expected versions — preserves history and rejects concurrent overwrites.
- Historical source references stay configurable but missing/ambiguous values remain blank; structured composition and arithmetic never evaluate free code — prevents fabricated output.
- Optional official research uses server-read layout metadata through the linked Firecrawl connection; excerpts remain untrusted evidence — keeps extraction data out of public searches.

# Administrative templates
- `/configuracao-administrativa` is shared by verified Lovable team members; all template and enablement handlers check identity before privileged access — prevents public access to team files.
- Enabled tabs are nullable layout metadata (null means all); all operational lists, handlers, delivery summaries/details and export resolve live layout enablement through `configuracao-administrativa.server.ts`; stored snapshots and disabled records are retained — keeps completion consistent across existing and new deliveries.
- DE/PARA templates are private immutable files plus bounded previews; only human-approved correlations scoped by layout/tab/front enter inference context — examples never become delivery values.
- Explicit template reuse matches exact filename and sheet only and resets review; missing or ambiguous sources keep references without output — avoids binding examples to real extraction data.

# Document defaults
- Shared document defaults live on each document as process tags with a revision; verified Lovable handlers save whole batches through a version-checked atomic RPC — prevents cross-process coupling and concurrent overwrites.
- New Formatação and DE × PARA mapping starts with no documents; existing selections and explicit Use defaults stay available, and analysis pins its selection on execution — limits mapping disclosure without changing analysis/assistant defaults.
- Assistant defaults initialize only a newly inserted user conversation; explicit reapplication uses the existing conversation CAS and Novo chat retains selection — keeps message history and user choices intact.

# ROA
- ROA is one output row per base entry; closed-work selection uses optional structured `juncao.filtros` and `roa.ts` deterministic checks run inside `checagensAutomaticas` when ROA codes are present — keeps old configurations valid and no free code.

# Output types
- Direct-origin values keep their source type (text keeps leading zeros); optional per-field `tipoSaida` (texto/inteiro/decimal/data) or the layout-suggested type (type row, cell format, Dt_/Vl_ prefixes) is applied by fixed conversions in `tipos-saida.ts`; dates are stored as Excel serials and shown as dd/mm/aaaa only in the UI; only Vl_* fields round to 2 decimals — preserves ROA codes and real dates.
- The exporter writes date serials (and legacy dd/mm/aaaa text in date-styled cells) as numbers with the template cell style — keeps the official date format.

# Field rules and domain tables
- Field rules (`regras-campo.ts`) are a fixed, ordered list of typed steps (constant, sequence, conditional, coalesce, bounded regex, domain lookup, sign, date, cleanup, existence) with optional per-step `quando`/`seVazio` and per-field `aplicarSe`; `ItemMapa.regra` is optional and wins over origem/cálculo; fields referenced as "Campo Aneel" are computed lazily with a cycle guard — no free code, old configs unchanged.
- Domain tables live in Cloud (`tabelas_dominio` + `tabelas_dominio_versoes`), service-role only behind `exigirEquipe`, CAS by version with author/reason history; rows carry status (validado/premissa) and source; "*" is a wildcard and the most exact row wins, ties with different results count as unmapped.
- consolidar receives current domain tables, reports `semMapeamento` (rows and monetary value) and `excluidasPorFiltro`; adding rows from the alert or AI suggestions only happens when the user saves a new version.

# Composite joins
- Ligações accept ordered `chavesBase`/`chavesFonte` (optional; `chaveBase`/`chaveFonte` stay as first pair) and `juncao.derivadas` builds key columns from fixed text and zero-padded columns, empty when any part is missing or too long; `consolidar` returns `resumoLigacoes` (matched/unmatched base rows) — keeps single-key configs valid and never invents keys.

# Gabarito comparison
- `comparar-gabarito.ts` compares by key column (tolerance 0.01, case/space-insensitive text, dates by day, leading zeros significant); the screen keeps files in the browser; the ROA end-to-end test skips until `src/test/fixtures/pacote/` holds the official package — never passes vacuously.

# Large processings
- `preencherLayout` indexes rows/cells once and writes rows absent from the model as XML text spliced after serialization (DOM only for model rows, protections unchanged); `preencherLayoutAsync` yields every 2,000 rows with progress — 41,728 ROA rows without freezing.
- Processings are stored as gzip column-vector parts (50k rows) plus a `.manifest.json` dados_path; the browser uploads parts through signed URLs after identity check; every reader goes through `lerLinhas`/`linksLinhas`/`baixarLinhasFonte`, which also read legacy single-JSON paths — removes the 40M-char ceiling without breaking old records.
- Análise opens a processing via `obterProcessamento` returning metadata + signed part URLs only; the browser reads lines with `carregar-processamento.ts` (row-count checked, explicit missing/unreadable messages) — avoids the single-response size/memory limit (41,728 ROA rows).
- Exports above 400,000 rows per tab split into `<base>-ptN.xlsx` copies of the same layout (`partesExportacao`); ROA base name is `razao-analitico`.

# ROA critiques and coverage
- `criticas-roa.ts` runs C1, C4–C11 in the browser over every ROA row with optional auxiliary sources (origem-65, materials, nature domain table, received DE headers); a missing source lists the critique as not executed, never as passed; official checks without data stay "Não verificável" in `CATALOGO_ROA` — deterministic, auditable, no free code.
- Per-tab `layouts_aneel.criticas_config` (nullable; ROA falls back to `PADRAO_ROA` in `criticas-config.ts`) holds negative-allowed columns, optional D/C column and structured expected-empty rules; `medirCobertura` counts expected empties as covered and stores `vaziosChave`, and delivery detail re-measures when the rules changed — old configs and waivers keep working.

# AI proposals and example PARA
- Mapping uses `sugestao-mapeamento.server.ts` (8 fields, 2 in flight, 2 corrections only for completed invalid output) and `validacao-proposta-ia.ts` (closed schema, tolerant non-executable JSON, field-level validation and safe merge); SDK streaming stays in `ai.server.ts`, high effort/structured output only for mapping, no artificial output cap — preserves reviewed fields and never replays unknown or credit failures.
- Mapping sends only relevant columns, two sample rows, key profiles and at most 8,000 indexed-document excerpt characters; UI shows document count and a clearly qualified token-based cost reference — no full-document mapping disclosure.
- Each AI call asks for confirmation in the UI and stores prompt/response in `ia_registros` (service role, `registro-ia.server.ts`) — auditable data sharing.
- Example PARA files stay in the browser; `inferir-dominios.ts` infers domain tables by counting (conflicts, anomalies, divergences) and saves only on user confirmation as "premissa" rows; accuracy uses `compararComGabarito`.
- Layout columns keep `codigo` without spaces (stable for saved configs) and optional `codigoOficial` with the original text; export compares without spaces.

# Navigation and Formatação wizard
- Menu/breadcrumb: `navegacao.ts`; work context (`contexto-trabalho.ts`, incl. Formatação step) is browser-only and only pre-fills empty selections.
- Formatação is a 7-step wizard; step states come from `passos-formatacao.ts`, all panels stay mounted (hidden) to keep state; every AI call passes `useConfirmarIA`.
- Step 5 explicitly runs consolidation, key checks and critiques in a browser worker (`validacao-formatacao.ts`); preview visibility is separate from the prepared result, input changes abort/invalidate validation and approval skips only the visual-preview step — keeps review requirements without forcing preview or blocking the page with calculation.
- Worker transport (`validacao-blocos.ts`): only configuration-referenced source columns travel, in 20,000-row blocks with one acknowledged block in flight each way, row counts verified on arrival, `__rowNum__`/`linhasExcel` preserved and repeated strings interned; page and worker share one calculation core, so results equal the preview. Main thread and worker share one ~4 GB tab heap and a worker OOM crashes the tab, so a size estimate (calibrated in Chromium) refuses the worker up front and flags when in-page execution is also at risk; memory failures surface as `ErroValidacao.memoria`, and in-page execution runs only from its explicit button — never automatic. The worker imports the core, never its launcher, to avoid circular worker bundles.
- DE × PARA editor view (blocks, filters, rule chips, per-field diff, rule copy) lives in `editor-de-para-vista.ts`; origin picker `SeletorOrigem` writes the same `{fonte, coluna}` — presentation only, data model unchanged.

# Feedback and states
- Errors go through `avisarErro` (`erros-ui.ts`): persistent dismissible alerts in the root with cause + action and a "state kept" note; toasts only for success/info. Lists use `Estados.tsx` (loading/empty/error); glossary terms live in `Glossario.tsx`; every AI call uses `useConfirmarIA` — consistent, accessible feedback.
- Result-screen view helpers (severity summary, critique code filters, repeated-pattern grouping, diff filtering, processing timeline) live in `resultados-vista.ts`; bulk decisions call the same per-finding decision once per finding — keeps one audit record per finding.

# Automatic linking
- `auto-vinculo.ts` is a pure browser-side proposal engine; score bases independently of upload order, use `sinonimos-vinculo.ts` for explicit per-tab aliases, and apply high-confidence origins only to unconfigured fields — keeps human review and existing rules intact.
- Automatic joins require full lookup-key uniqueness and coverage of lookup rows, not base rows; launch-key parts must never become independent joins, and derived keys reuse the existing fixed-part contract — prevents plausible but incorrect partial matches.
- Duplicate extraction headers are read with unique `__N` suffixes only when actual duplicates exist; inspect header cells without converting the whole sheet twice — preserves official nonduplicate names and large-file memory.

# Configuration profiles
- Profiles (`perfis.ts`, Cloud `perfis_configuracao` + `_versoes`, service role behind `exigirEquipe`, CAS by version) use logical file keys recognized by name pattern + expected columns; applying remaps refs, resolves domain tables by name, marks fields `propostaPerfil` (never `revisado`) and lists every missing file/column — portable across distributors, auditable, no silent overwrite.
- "ROA · padrão" v1 lives in `perfil-roa-padrao.ts` and is seeded idempotently on first listing; later versions only via the UI with reason.
- Step 3 presentation uses `configuracao-passo3.ts` and `ResumoConfiguracao`: recognize profiles before local linking, keep decisions inline, require valid accessible references or explicit reviewed blank justification before Preview; complete AI only on unresolved columns and merge without replacing any resolved mapping — no schema or consolidation changes, final human review retained.
- Local preparation preserves an existing Preview when the join and map are unchanged; applying a complete profile opens Preview on the same route, with generation as its existing explicit action and only confirms replacement of user-owned mappings — avoids a detour through advanced configuration.

# ROA regression fixtures
- Real-header regression tests use `lerFontes` on original header arrays; base scoring uses the complete reduced DE files, never row-count metadata on a tiny sample — retains duplicates and prevents sample-size bias.
- `src/test/fixtures/pacote/README.md` identifies reduced versus full extractions; end-to-end tests apply the current profile and restore only `codigoOficial` column names before comparison, then export/re-read the official workbook — verifies values without adapting rules to expected output.
- Step 3 origin choices may offer system-generated sequences through an optional callback; selecting one writes the existing typed `sequencia` rule, never a fake source reference — keeps origin-only consumers compatible and requires explicit human acceptance.

# ROA conformity audit
- `conformidade-roa.ts` only compares and exports audit metadata; `src/test/conformidade-roa.test.ts` runs the unchanged profile and engine against original C1–C12 expectations and official domain/package fixtures. Failures are findings, never adapted expected values — separates conformance from regression success.
- `/conformidade-roa` displays a test-produced, timestamped snapshot with source hashes, not live Cloud configuration; simulated AI measures prompt/contract support only, and real AI stays disabled — prevents paid calls and misleading model-accuracy claims.
- Approved conformity corrections change one contract at a time; keep the original P12.1 snapshot immutable, compare every previously OK case, and rerun conformity plus official workbook export/re-read before the next correction — prevents masking regressions with changed expectations.

- T10 tracing is opt-in on domain steps (`rastrearPremissa`); aggregate only matched-table premissas and known no-NG nature rows with row count/value, preserving fallback CA 5 and the existing base filter — separates domain evidence from later rule corrections.
- `criarDefinicaoT10` derives only CD_NG/CD_CA/UNIDADE from the selected origin; test-produced definition hashes bind draft evidence, and history metadata plus a service-only confirmed CAS RPC control activation/rollback — no silent profile replacement or reprocessing.

# Analysis applications

- Formatação critiques approved in step 5 are registered with the processing (`formatacao_criticas` row + private cell file, `criticas-formatacao*.ts`) in both save paths before the delivery choice update, rolled back with the processing; cumulative saves inherit the previous record (same rule+front+key+column replaced). Análise never re-runs DE critiques: `executarAnalise` locates cells server-side by complement key or same-processing position, only with unchanged value, writes the inclusion result before the application, and stores them with origem `formatacao`; aggregates and unlocated ones stay consult-only; above the limits the record says so explicitly — one audit trail without false corrections.
- Analysis completion lives in analise_rodadas, published only after all finding batches persist (including zero); UI and partial export use the latest ordered application, not the latest finding, and reject unfinished writes — prevents clean runs and old findings from misidentifying completion.

- ROA excludes C8 entirely; Formatação and Análise share validarDataRoa for one ROA-DATA finding per absent/invalid DT_LCMTO, never compare it to closure. ROS closure checks require documented applicability; absent applicability creates no finding — prevents project milestones from becoming analytical-ledger errors.

# Complementing approved tabs
- Complementing an approved tab excludes pure-sequence rule fields (`camposGerados`) from conflict checks; approved rows keep their number, new rows continue from max+1, and the result must be 1..n. Save runs a server-side simulation first (`simular`) and shows the summary before confirmation — avoids false conflicts while never overwriting approved values.
- Real conflicts proceed only with per-conflict explicit "usar_origem" decisions (reason ≥5 chars, CAS on approved/new values), capped at 500 (above blocks with total); decisions go to append-only, service-only `complemento_decisoes` after the processing insert, rolled back with it — keeps prior approved processing and Análise history intact.

# Large extractions
- Extraction batches use one browser worker sequentially (`carregar-fontes.ts`); sheets/shared strings above 96 MB (and CSV/TXT) stream via `xlsx-fluxo.ts`/`delimitado-fluxo.ts` in row batches, smaller files keep the standard reader; a failed file never stops the batch nor shows as "sem registros", and read files enter only after explicit confirmation when the batch is incomplete — avoids the ~512 MB browser string limit and silent empty sheets.
- Files sent in parts ("x 1 e 2", "x 3"; hyphens are not parts) merge into one source in `partes-origem.ts` only with identical headers and no chave_primaria repeated across parts; RGO (`rgo-roa.ts`) is an optional check by codreg_ano + codobra, never overwriting CD_ODI — keeps parts auditable and the approved profile unchanged.

# Auto-link volume
- `auto-vinculo.ts` measures coverage/uniqueness on a spread sample of up to 50k rows per file (coverage against full distinct-value sets, never per-row text lists); sampled keys read "única na amostra; verificação completa na Prévia" and the Prévia runs `verificarChavesLigacoes` over all rows; lots above `LIMITE_LINHAS_LOTE` block advancing with a warning and skip auto-link — prevents the tab from running out of memory while small files keep the full measurement.

# Processar em partes
- `lote-partes.ts` groups movement parts in order without splitting a part (fixed sources count in every group, 1.5M limit, warns before starting); `lotes_fracionados` (service-role only, revision CAS, approved groups immutable) stores parts with name/size/SHA-256 signature for resume; group 1 approves normally and later groups reuse the existing complement flow; C1 is "aguardando demais grupos" until the last group, which reconciles accumulated per-sub-obra sums; fractioned ROA exports use 1,000,000-row files with IDE continuity validated before download — keeps one approval path and no false C1 results.

# Complement in blocks (lote fracionado)
- Groups after the first complement via `complemento-blocos.ts`: the browser reads approved 50k-row parts one at a time keeping only key + 128-bit fingerprint (SHA-256 truncated, excluding generated columns and `__frente`), reopens a part only on difference, and reuses unchanged parts by path; the server (`complemento-blocos.server.ts`) checks each rewritten part against the approved one (only filled blanks or explicit decisions) and new-part numbering from the manifest `maior` + 1, one part at a time — keeps memory bounded and rules identical to `analisarComplemento`.
- The first group of a lote also saves through the block path (no previous processing); the server reads each uploaded part in 1,000-row slices (`fatiasParte`), designed to fit well within 128 MB — never loads a whole group on the server.
- `preencherLayout` streams sheets with new rows into the ZIP (`zipPorFluxo`, ~4 MB chunks) instead of one string — 1,000,000-row ROA parts exceed the ~512 MB string limit otherwise.
- Processing parts under `processamentos/` are never removed: manifests may reference parts of earlier processings — keeps previous processings opening.

# ROA date format and COD_ITEM extraction
- DT_LCMTO stays a real Excel date; the exporter clones the column style with the configured number format (`formatoDataLancamento` in criticas_config, default aaaa/mm/dd) via `formatosDataExportacao`; comparisons parse aaaa-mm-dd and aaaa/mm/dd by value — format changes never alter values.
- `criarDefinicaoCodItem` derives only COD_ITEM (2/NNN, 2-NNN, pure number; rejects AAAA-NNNNN and date/time); codes absent from materials stay filled with a C5 "conferir" alert. It is never activated without an explicit confirmed event.

# Processing deletion
- Deleting a processing is logical (`excluido_em/por/motivo`) with an append-only `processamentos_exclusoes` audit; blocked while an active complement uses it as base, an unfinished split batch references it, or a delivery pins it; restore requires an active base; every operational list filters `excluido_em is null` — reused parts, conflict decisions and findings are never removed.

# Work context
- The top-bar work context (browser storage) filters every operational list via `filtro-contexto.ts` (delivery, else distributor; tab only on per-tab screens); screens never write context from automatic selection; Formatação remounts on distributor/delivery change after a `definirGuardaTroca` confirmation — navigation only, no data changes.

# Manual delivery completion
- `entrega_conclusoes` is append-only (trigger) and service-role only; the latest row decides "Concluída (manual)"; it stores measured percent and pending summary, never overwrites coverage; final export allows 100% measured or a current manual completion (`finalLiberado`), and reopening restores the 100% rule — the Aneel file gets no mark, only the filename and a separate terms file do.

# Delivery period
- `entregas_aneel.periodo_inicio/periodo_fim` are nullable; `referencia` (aaaa-mm, month of the end date) stays for processings, context and names; legacy rows derive the period via `periodo-entrega.ts` (Anual/Final = full year, Mensal = month); duplicates block only new deliveries, existing ones are flagged — no data loss.

# Fractioned batch memory (Option A)
- ROA v4 image absence policy is session-only `ItemMapa.semValorPrevia`, applied by `valorCampoPrevia` at rendering, never by consolidation; persisted schemas and profile serialization omit it — keeps N/A out of calculations, saved results and immutable versions.
- While a fractioned batch runs, only the active group's movement parts stay in browser memory; the batch plan/volume is frozen in `reduzido` and later groups re-read their part files from the session with size/signature and per-part count checks (`montarMovimentoDoGrupo`) — keeps peak memory to one group.
- Large-tab downloads use `gerarArquivosPorFluxo`: one counting/validation pass over saved parts, then one file at a time with at most `porArquivo` rows in memory, same split and names as `gerarArquivosLayout` — avoids loading the whole tab.
- ROA split download uses `linhasPorArquivo` in criticas_config (default 500,000, max 1,000,000) with IDE/count/VL_TOT checks first. Option B (in-database processing) is a pilot only: `supabase/piloto/lote_banco.sql` runs in isolated PostgreSQL tests, not Cloud; per-entrega mode defaults to the current browser flow — no Cloud resize or 15M scale without explicit approval.

- Lote em partes: ao aplicar o perfil, o vínculo calculado ao avançar é reaproveitado (`autoVincular(..., reaproveitar)`), e movimento/RGO ficam na memória só com as colunas citadas pela configuração (`podarFonte`, objetos via Object.fromEntries; cabeçalho completo em `colunasOriginais` confere a releitura) — evita Out of Memory sem alterar arquivos.

# Persisted ROA absence policy
- Profile recognition is distributor-independent and accepts numeric compound part suffixes through `nomeCombina`; Formatação shows loading/error/unmatched-base explanations and only applies via explicit click — keeps shared ROA proposals available without copying another distributor's values or bypassing missing-column checks.
- Optional per-field `semValorSaida` persists with the exact v4-derived profile and processing mapping; `politicaDoMapa` passes it through selected delivery sources to both export paths. Only preview/XML writing substitutes missing values, never raw calculations, critiques or complement keys — keeps old processings and valid 0/5/IDE unchanged.
- The service-only `ativar_politica_sem_valor_roa` allows only exact v4→v5 with the 25 approved flags, unchanged remaining definition, matching hashes, official gabarito and strict 32-column evidence; registered rollback remains unchanged — prevents unrelated corrections and origin-based rollback.

# Screen visibility
- Screen visibility (`exibicao-telas*`) is one team-wide CAS setting with append-only events; hiding only filters menu/Painel shortcuts and shows a notice on direct access, never disables logic or server checks; Painel and the visibility screen stay visible; applied after hydration — display-only per owner.

- Formatting step visibility shares the screen CAS setting; only 1/3/4/6 may hide, effects use existing routines, complete ROA profiles auto-apply without overriding user mappings or memory confirmations, and hidden approval runs only on the Step 5 click with TXT_DOC and existing high-critique/complement guards; unresolved decisions reexpose their step — preserves output and human decisions.

# Document uploads
- Document originals and JSON text segments use private signed uploads to immutable user/job-scoped paths; verified handlers check original size, segment hashes and lengths. Each indexing invocation embeds at most 50 chunks under a durable lease, records progress atomically, pauses on failure and resumes only by explicit action. Publication CAS swaps metadata/text references and the completed index together, retaining prior versions and process defaults; context reads metadata before deciding to load bounded full text — keeps large documents out of RPC/server memory and prevents partial replacements.
- Publication points to retained indexed chunks and archives the prior pointer; semantic search uses HNSW half-vector candidates reranked by original 3072-dimensional vectors, filtered to selected active documents, with legacy reads retained. Cleanup deletes at most 100 obsolete legacy chunks after commit and never changes publication success — avoids large copies, slow full scans and lost history.

# Comparative domain references
- Origem-65/materials models parse originals in the browser (XLSX batches), preserve all records and use generated record keys; large bases live in immutable private 2k-row parts with hashes, server-only receipts and a service-only atomic version/history commit. Only selected critique bases are loaded with hash/count verification, and incomplete selections block execution — preserves legacy inline tables without large server payloads or partial critique inputs.
