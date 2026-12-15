import { ativacaoT10Permitida, criarT10Schema, definicaoPerfilSchema, salvarPerfilSchema, selecionarT10Schema, validacaoT10Schema, validacaoT13Schema, type Perfil, type VersaoPerfil } from "./perfis";
import { criarDefinicaoT10, NOME_PERFIL_ROA, PERFIL_ROA_PADRAO } from "./perfil-roa-padrao";
import evidenciaT10 from "@/test/fixtures/conformidade-roa-relatorio-t10.json";
import { destinoRetornoRegistrado, eventoPerfilSchema, selecionarRegistradaSchema, validacaoTiposPerfilSchema, validacaoSemValorPerfilSchema } from "./perfis-ativacao";

async function acesso() {
  const { exigirEquipe } = await import("./configuracao-de-para.server");
  const u = await exigirEquipe();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { db: supabaseAdmin, quem: u.displayName || u.email || u.userId };
}
type Row = { id: string; nome: string; aba: string; layout_nome: string; versao: number; definicao: unknown; atualizado_por: string; motivo: string; updated_at: string };
const COLS = "id,nome,aba,layout_nome,versao,definicao,atualizado_por,motivo,updated_at";
function dto(r: Row): Perfil | null {
  const d = definicaoPerfilSchema.safeParse(r.definicao);
  return d.success ? { id: r.id, nome: r.nome, aba: r.aba, layoutNome: r.layout_nome, versao: r.versao, definicao: d.data, atualizadoPor: r.atualizado_por, motivo: r.motivo, updatedAt: r.updated_at } : null;
}

/** Garante o perfil aprovado inicial (idempotente: nunca sobrescreve versões existentes). */
async function garantirPadrao(db: Awaited<ReturnType<typeof acesso>>["db"]) {
  const { data } = await db.from("perfis_configuracao").select("id").eq("aba", PERFIL_ROA_PADRAO.aba).eq("nome", NOME_PERFIL_ROA).maybeSingle();
  if (data) return;
  const motivo = "Perfil inicial aprovado pela área de negócio (ROA · padrão).";
  const { data: novo, error } = await db.from("perfis_configuracao").insert({ nome: NOME_PERFIL_ROA, aba: PERFIL_ROA_PADRAO.aba, layout_nome: PERFIL_ROA_PADRAO.layoutNome, versao: 1, definicao: PERFIL_ROA_PADRAO, atualizado_por: "Área de negócio", motivo }).select("id").maybeSingle();
  if (error || !novo) return; // outra sessão criou ao mesmo tempo
  await db.from("perfis_configuracao_versoes").insert({ perfil_id: novo.id, versao: 1, definicao: PERFIL_ROA_PADRAO, criado_por: "Área de negócio", motivo });
}

export async function lerPerfis(): Promise<Perfil[]> {
  const { db } = await acesso();
  await garantirPadrao(db);
  const { data, error } = await db.from("perfis_configuracao").select(COLS).order("aba").order("nome");
  if (error) throw new Error("Não foi possível carregar os perfis de configuração.");
  return (data ?? []).flatMap((r) => { const p = dto(r as Row); return p ? [p] : []; });
}

export async function lerVersoesPerfil(perfilId: string) {
  const { db } = await acesso();
  const { data, error } = await db.from("perfis_configuracao_versoes").select("versao,criado_por,motivo,created_at,definicao,estado,origem_versao,validacao").eq("perfil_id", perfilId).order("versao", { ascending: false }).limit(50);
  if (error) throw new Error("Não foi possível carregar o histórico do perfil.");
  return (data ?? []).flatMap((v): VersaoPerfil[] => { const d = definicaoPerfilSchema.safeParse(v.definicao); const validacao = validacaoT10Schema.safeParse(v.validacao); const t13 = validacaoT13Schema.safeParse(v.validacao); const tipos = validacaoTiposPerfilSchema.safeParse(v.validacao); const semValor = validacaoSemValorPerfilSchema.safeParse(v.validacao); return d.success ? [{ versao: v.versao, criadoPor: v.criado_por, motivo: v.motivo, criadoEm: v.created_at, definicao: d.data, estado: v.estado, origemVersao: v.origem_versao, validacao: validacao.success ? validacao.data : null, ...(t13.success ? { validacaoT13: t13.data } : {}), ...(tipos.success ? { validacaoTipos: tipos.data } : {}), ...(semValor.success ? { validacaoSemValor: semValor.data } : {}) }] : []; });
}

/** Nova versão por compare-and-swap; versões anteriores ficam no histórico. */
export async function gravarPerfil(input: unknown): Promise<Perfil> {
  const d = salvarPerfilSchema.parse(input);
  const { db, quem } = await acesso();
  if (d.id) {
    const { data: t10, error } = await db.from("perfis_configuracao_versoes").select("versao").eq("perfil_id", d.id).in("estado", ["rascunho_t10", "aprovada_t10"]).limit(1);
    if (error) throw new Error("Não foi possível verificar as versões T10; nenhuma alteração realizada.");
    if (t10?.length) throw new Error("Este perfil possui uma versão T10 controlada. Use a comparação e os botões de ativação/retorno; salvar outro perfil não ativa o rascunho.");
  }
  const dados = { nome: d.nome, aba: d.definicao.aba, layout_nome: d.definicao.layoutNome, definicao: d.definicao, atualizado_por: quem, motivo: d.motivo, updated_at: new Date().toISOString() };
  let row: Row;
  if (!d.id) {
    if (d.versaoAnterior !== 0) throw new Error("Versão inválida para novo perfil.");
    const { data, error } = await db.from("perfis_configuracao").insert({ ...dados, versao: 1 }).select(COLS).single();
    if (error) throw new Error(error.code === "23505" ? "Já existe um perfil com esse nome nesta aba. Escolha o perfil existente para criar uma nova versão." : "Não foi possível criar o perfil.");
    row = data as Row;
  } else {
    const { data, error } = await db.from("perfis_configuracao").update({ ...dados, versao: d.versaoAnterior + 1 }).eq("id", d.id).eq("versao", d.versaoAnterior).select(COLS).maybeSingle();
    if (error) throw new Error("Não foi possível salvar o perfil.");
    if (!data) throw new Error("O perfil foi alterado por outra pessoa. Recarregue antes de salvar; sua configuração continua na tela.");
    row = data as Row;
  }
  const { error: eh } = await db.from("perfis_configuracao_versoes").insert({ perfil_id: row.id, versao: row.versao, definicao: d.definicao, criado_por: quem, motivo: d.motivo });
  if (eh) throw new Error("O perfil foi salvo, mas o histórico desta versão não foi registrado. Salve novamente com o mesmo motivo.");
  return dto(row)!;
}

async function hashDefinicao(d: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(definicaoPerfilSchema.parse(d)));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
}

/** Criar histórico não altera a linha de perfil vigente; hashes ligam testes à definição real. */
export async function criarRascunhoT10(input: unknown) {
  const d = criarT10Schema.parse(input); const { db, quem } = await acesso();
  const { data: row, error } = await db.from("perfis_configuracao").select(COLS).eq("id", d.perfilId).single();
  const atual = row ? dto(row as Row) : null;
  if (error || !atual || atual.nome !== NOME_PERFIL_ROA || atual.aba !== "ROA" || atual.versao !== d.versaoAnterior) throw new Error("A versão de origem mudou; recarregue. Nenhum perfil foi substituído.");
  const definicao = criarDefinicaoT10(atual.definicao);
  const validacao = validacaoT10Schema.parse(evidenciaT10);
  if (await hashDefinicao(atual.definicao) !== validacao.origemHash || await hashDefinicao(definicao) !== validacao.t10Hash || !validacao.suiteVerde) throw new Error("Esta definição não tem suíte completa verificada. Reexecute os testes antes de criar o rascunho; a versão atual permanece ativa.");
  const { data: historico, error: eh } = await db.from("perfis_configuracao_versoes").select("versao,estado,origem_versao,definicao").eq("perfil_id", atual.id).order("versao", { ascending: false });
  if (eh) throw new Error("Não foi possível conferir o histórico; versão ativa preservada.");
  const existente = historico?.find(v => v.estado === "rascunho_t10" && v.origem_versao === atual.versao);
  if (existente) {
    if (await hashDefinicao(existente.definicao) !== validacao.t10Hash) throw new Error("Já existe outro rascunho T10; confira a comparação antes de prosseguir.");
    return { versao: existente.versao, estado: "rascunho_t10" };
  }
  const versao = Math.max(atual.versao, ...(historico ?? []).map(v => v.versao)) + 1;
  const { error: es } = await db.from("perfis_configuracao_versoes").insert({ perfil_id: atual.id, versao, origem_versao: atual.versao, estado: "rascunho_t10", definicao, validacao, criado_por: quem, motivo: "Correção T10: tabelas de domínio. Não ativa; ativação depende de confirmação explícita." });
  if (es) throw new Error("Não foi possível criar o rascunho; a versão atual não foi alterada.");
  return { versao, estado: "rascunho_t10" };
}

/** Único caminho de ativação/retorno T10: autorização existente + confirmação + CAS atômico. */
export async function selecionarVersaoT10(input: unknown) {
  const d = selecionarT10Schema.parse(input); const { db, quem } = await acesso();
  const eventos = await lerEventosComDb(db, d.perfilId);
  if (eventos.length) throw new Error("Este perfil possui histórico de ativação. Use o retorno à vigente anterior registrada, não a origem T10.");
  const versoes = await lerVersoesComDb(db, d.perfilId);
  const alvo = versoes.find(v => v.versao === d.destino);
  const ativa = versoes.find(v => v.versao === d.versaoAnterior);
  if (!alvo || (d.retorno ? ativa?.estado !== "aprovada_t10" || ativa.origemVersao !== d.destino : !ativacaoT10Permitida(d.versaoAnterior, alvo))) throw new Error("Ativação/retorno não permitido nesta versão. Confira origem e resultados dos testes.");
  const { data, error } = await db.rpc("selecionar_versao_perfil_t10", { p_perfil: d.perfilId, p_esperada: d.versaoAnterior, p_destino: d.destino, p_confirmado: d.confirmado, p_quem: quem, p_retorno: d.retorno });
  if (error || data !== true) throw new Error("A versão vigente mudou ou a confirmação não pôde ser gravada. Recarregue; nenhum processamento foi alterado.");
  return { versao: d.destino };
}

async function lerEventosComDb(db: Awaited<ReturnType<typeof acesso>>["db"], perfilId: string) {
  const { data, error } = await db.from("perfis_configuracao_ativacoes").select("id,versao_ativada,versao_anterior,tipo,autor,created_at,motivo,hash_definicao").eq("perfil_id", perfilId).order("ordem", { ascending: false }).limit(50);
  if (error) throw new Error("Não foi possível conferir o histórico de ativações. Nenhuma mudança realizada.");
  return (data ?? []).map(v => eventoPerfilSchema.parse(v));
}

export async function lerAtivacoesPerfil(perfilId: string) {
  const { db } = await acesso();
  return lerEventosComDb(db, perfilId);
}

/** The database rechecks evidence under the profile row lock; never write versions here. */
export async function selecionarVersaoRegistrada(input: unknown) {
  const d = selecionarRegistradaSchema.parse(input); const { db, quem } = await acesso();
  let destino: number;
  let resultado;
  if (d.acao === "ativar") {
    destino = d.destino;
    resultado = await db.rpc(d.destino === 5 ? "ativar_politica_sem_valor_roa" : "ativar_versao_perfil_registrada", { p_perfil: d.perfilId, p_esperada: d.versaoAnterior, p_destino: destino, p_confirmado: d.confirmado, p_quem: quem, p_motivo: d.motivo });
  } else {
    const evento = (await lerEventosComDb(db, d.perfilId))[0];
    const anterior = destinoRetornoRegistrado(d.versaoAnterior, evento);
    if (!evento || evento.id !== d.eventoId || anterior === null) throw new Error("A vigente ou o evento de ativação mudou. Recarregue; nenhuma versão foi alterada.");
    destino = anterior;
    resultado = await db.rpc("retornar_versao_perfil_registrada", { p_perfil: d.perfilId, p_esperada: d.versaoAnterior, p_evento: evento.id, p_confirmado: d.confirmado, p_quem: quem, p_motivo: d.motivo });
  }
  if (resultado.error || resultado.data !== true) throw new Error("A vigente mudou ou as evidências de hash, gabarito e tipos não conferem. Nenhuma mudança foi concluída; recarregue antes de confirmar novamente.");
  return { versao: destino };
}

async function lerVersoesComDb(db: Awaited<ReturnType<typeof acesso>>["db"], perfilId: string) {
  const { data, error } = await db.from("perfis_configuracao_versoes").select("versao,estado,origem_versao,validacao").eq("perfil_id", perfilId);
  if (error) throw new Error("Não foi possível verificar as versões.");
  return (data ?? []).map(v => { const r = validacaoT10Schema.safeParse(v.validacao); return { versao: v.versao, estado: v.estado, origemVersao: v.origem_versao, validacao: r.success ? r.data : null }; });
}
