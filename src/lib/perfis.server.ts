import { definicaoPerfilSchema, salvarPerfilSchema, type Perfil } from "./perfis";
import { NOME_PERFIL_ROA, PERFIL_ROA_PADRAO } from "./perfil-roa-padrao";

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
  const { data, error } = await db.from("perfis_configuracao_versoes").select("versao,criado_por,motivo,created_at,definicao").eq("perfil_id", perfilId).order("versao", { ascending: false }).limit(50);
  if (error) throw new Error("Não foi possível carregar o histórico do perfil.");
  return (data ?? []).flatMap((v) => { const d = definicaoPerfilSchema.safeParse(v.definicao); return d.success ? [{ versao: v.versao, criadoPor: v.criado_por, motivo: v.motivo, criadoEm: v.created_at, definicao: d.data }] : []; });
}

/** Nova versão por compare-and-swap; versões anteriores ficam no histórico. */
export async function gravarPerfil(input: unknown): Promise<Perfil> {
  const d = salvarPerfilSchema.parse(input);
  const { db, quem } = await acesso();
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
