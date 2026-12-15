<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# AGENTS.md

- Hosted access requires Lovable workspace identity; only the root UI session RPC may return a local placeholder in Vite development on exact loopback hostnames (`src/lib/local-access.ts`). AI/server authorization always re-checks the real `getSessionUser` — enables local UI work without opening hosted access or paid AI calls.
- AI calls go through `src/lib/ai.server.ts` (`@lovable.dev/ai-gateway`, streamed and collected server-side) and are exposed via `src/lib/ai.functions.ts` — keeps prompts/keys on the server.
- Assistant grounding uses the validated current browser rule snapshot and server-owned instructions in `src/lib/assistente.ts`, with no autonomous execution or normative-source claims — preserves user edits while making evidence and uncertainty explicit.
- Assistant history is one Cloud conversation per verified Lovable user, accessed via identity-token clients under RLS (`conversa.server.ts`) with generation/revision compare-and-swap; persist user messages before inference and completed responses once, never retry inference automatically — prevents cross-user access, lost history and stale-response overwrites.
- Chat UI uses AI Elements conversation/message/prompt primitives with persisted text parts; only the inference context is capped at 30 messages, not stored history — keeps rendering and persistence consistent without changing the model or streaming transport.
- Browser parsing/export keeps extractions local except AI samples; administrative templates persist privately in Cloud — separates operating data from references.
- Pilot stores rules and analysis history in browser localStorage (`src/lib/store.ts`); reference documents live in Lovable Cloud (tables `documentos*`, private bucket `documentos`), accessed only by server functions with `supabaseAdmin` after `getSessionUser` — the app uses Lovable identity, not Supabase sessions.
- Document context (`src/lib/documentos.server.ts`): send full text when the selected total fits `LIMITE_INTEGRAL`, otherwise pgvector top chunks (embeddings: google/gemini-embedding-2, 3072 dims) and tell the model it got excerpts — never claim full reading when it didn't happen.
- Official version search uses the Firecrawl gateway connection, keeps only results on the chosen official domains, and an LLM only suggests; replacement happens solely on user accept and archives the previous version in `documento_versoes`.
- Document text is extracted in the browser (`src/lib/extrair-texto.ts`: unpdf, mammoth, xlsx) — avoids server runtime limits for parsing.
- Rule catalog migrations are versioned in browser storage, replace only known seed examples and preserve custom entries and later deletions; extraction remains `tipo`, classification uses `categoria`, and pending rules carry a non-verifiable instruction in AI context.
- UI text is Portuguese (pt-BR).
- Shared application chrome belongs in the root route; visual tokens and shared workspace/table styles belong in `src/styles.css` — keeps all work pages consistent without changing domain logic.
- Aneel uses the delivery's pinned layout, or the current version; `preencher-layout.ts` patches worksheet XML in a copy of the original XLSX and guards formulas — preserves the model, headers, styles and other tabs.
- Formatting uses structured arithmetic/aggregations (`calculos-formatacao.ts`) and keyed/grouped joins (`formatacao.ts`), never model-generated executable code; absent, invalid or ambiguous values stay blank with warnings — prevents invented totals and first-match loss.
- Destination selection precedes extraction upload; successful batches run deterministic local linking (`auto-vinculo.ts`); AI is a separate confirmed action using approved references, and configured/reviewed fields survive local linking — keeps setup explainable without automatic paid inference.
- Análise works on saved processings: deterministic checks (`src/lib/analise-aneel.ts`) cover every row, the LLM sees a size-capped sample and its findings are kept only for existing cells; each finding lives in `analise_achados` and changes data only on user accept — the audit trail (Risco de glosa) is that table.
- Re-extraction comparison runs in the browser: new files go through the processing's saved join+mapping, rows match by a user-chosen key column, and only per-finding outcomes are stored on `analise_achados` (`situacao_posterior`) — no direct link to the source database.
- Learning between processings is retrieval, not model training: decided findings are aggregated by rule+column (`src/lib/aprendizado.server.ts`) and fed to the Análise prompt, the Assistente context and per-finding hints; repeated refusals flag the rule for review — keeps it auditable.
- The Processamentos screen is a read-only review of each processing step (layout, join, approved mapping, findings, comparisons) via `src/lib/processamentos.functions.ts` — edits stay in their own screens.
- Formatação separates tab/front mappings; `frentesLayout` reads repeated headers and fixed dimensions, never row-position joins — keeps mixed accounting frames distinct.
- Extraction reading, parts and RGO: see src/lib/AGENTS.md (Large extractions).
- Formatting review loads saved output with its original layout separately from working sources; reusing settings requires reuploaded extractions and produces a new processing on approval — prevents overwriting historical records. Configuration-only loading reads no saved output, applies to the matching current-layout tab and preserves other tab states — avoids heavy downloads and lost work.
- Entregas merge cumulative snapshots by unique front keys; conflicts abort and choices use compare-and-swap. Final export requires front-aware coverage or approved waivers. Corrections atomically commit immutable file paths, coverage and findings — prevents data loss and stale exports.

- See src/lib/AGENTS.md.
- Formatação cards show progress; Back/Next are sequential — prevents skips.

- T10 drafts are history-only until confirmed CAS activation; rollback uses origin only without registered activation events — preserves legacy behavior without bypassing registered rollback.

- T13 derives application guards only from an explicitly selected profile; its draft is history-only and compared read-only, with separate validation. Preserve prior definitions and activation until separately confirmed — prevents unrelated rule fixes and historical reprocessing.

- Output-type drafts derive from the saved origin and change only selected tipoSaida values; audit all ROA columns separately and halt on unsupported source codes. Activation requires an explicit confirmed event — preserves immutable history and prevents silent coercion.

- Registered activation/return uses service-only CAS procedures and append-only events; return uses the latest activation's prior current version. V4 evidence must match all 32 audited column types/counts and definition hashes; tests run the actual migrations in isolated PostgreSQL — prevents origin-based rollback and malformed evidence.

- ROA warning diagnostics opt in only to ROA · padrão mappings (including version labels), preserve all cells and legacy warnings outside ROA, and retain pre-filter record references with ten bounded examples per category; full occurrence lists wait for P5 — prevents cross-layout changes and unbounded preview warnings.

- ROA critiques use signed-net sub-work reconciliation and separate closure balance; native headers resolve declared derivations, complements use unique keys. Aggregates have no cell and only explicit Save persists configuration — avoids false findings/history.

- ROA review uses URL filters/pages and full header-preserving Excel exports with row refs — never approves, infers or saves.
- Formatação C10 reuses step-2 DE headers, excluding ignored empties; Análise checks saved files — no duplicate uploads.
- ROA audits inspect downloaded CD_NG/CD_CA text — prevents false type acceptance.

- ROA split download uses `linhasPorArquivo` in criticas_config (default 500,000, max 1,000,000) with IDE/count/VL_TOT checks first. Option B (in-database processing) is a pilot only: `supabase/piloto/lote_banco.sql` runs in isolated PostgreSQL tests, not Cloud; per-entrega mode defaults to the current browser flow — no Cloud resize or 15M scale without explicit approval.
