import { bloqueioRestauracao, dependenciasExclusao, impactoNaEntrega, validarMotivo, type LoteResumo, type ProcResumo } from "./exclusao-processamento";
import type { Cobertura, Justificativa } from "./entregas";

type Usuario = { userId: string; displayName?: string | null };
const CAMPOS = "id,nome,aba,created_at,entrega_id,processamento_anterior_id,excluido_em,cobertura";

async function contexto(id: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: p, error } = await db.from("processamentos_aneel").select(CAMPOS).eq("id", id).maybeSingle();
  if (error || !p) throw new Error("Processamento não encontrado.");
  const { data: filhos, error: e1 } = await db.from("processamentos_aneel").select(CAMPOS).eq("processamento_anterior_id", id);
  if (e1) throw new Error("Não foi possível conferir as dependências.");
  let procsEntrega: ProcResumo[] = [], escolhas: Record<string, string> = {}, abas: string[] = [], js: Justificativa[] = [];
  let lotesQ = db.from("lotes_fracionados").select("id,aba,grupos").eq("aba", p.aba);
  if (p.entrega_id) {
    lotesQ = lotesQ.eq("entrega_id", p.entrega_id);
    const [{ data: e }, { data: ps }, { data: j }] = await Promise.all([
      db.from("entregas_aneel").select("abas,escolhas,layout_id").eq("id", p.entrega_id).maybeSingle(),
      db.from("processamentos_aneel").select(CAMPOS).eq("entrega_id", p.entrega_id),
      db.from("entrega_justificativas").select("aba,coluna,justificativa,aprovado_por,aprovado_em").eq("entrega_id", p.entrega_id),
    ]);
    escolhas = (e?.escolhas ?? {}) as Record<string, string>;
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    abas = e ? (await lerAbasAtivas(e.layout_id)).map((a) => a.aba) : [];
    procsEntrega = (ps ?? []).map((x) => ({ ...x, cobertura: x.cobertura as unknown as Cobertura | null }));
    js = (j ?? []) as Justificativa[];
  }
  const { data: lotes } = await lotesQ;
  const alvo = { ...p, cobertura: p.cobertura as unknown as Cobertura | null } as ProcResumo;
  return { db, alvo, filhos: (filhos ?? []) as ProcResumo[], lotes: (lotes ?? []) as unknown as LoteResumo[], procsEntrega, escolhas, abas, js };
}

/** Prévia mostrada na confirmação: dependências que bloqueiam e efeito no progresso da entrega. */
export async function previaExclusao(id: string) {
  const c = await contexto(id);
  if (c.alvo.excluido_em) throw new Error("Este processamento já está excluído.");
  const dependencias = dependenciasExclusao(id, c.filhos, c.lotes, c.escolhas);
  const impacto = c.alvo.entrega_id && c.alvo.aba && c.abas.includes(c.alvo.aba) ? impactoNaEntrega(id, c.abas, c.procsEntrega, c.escolhas, c.js) : null;
  return { nome: c.alvo.nome, aba: c.alvo.aba, dependencias, impacto };
}

export async function excluir(id: string, motivo: string, user: Usuario) {
  const erro = validarMotivo(motivo); if (erro) throw new Error(erro);
  const c = await contexto(id);
  if (c.alvo.excluido_em) throw new Error("Este processamento já está excluído.");
  const deps = dependenciasExclusao(id, c.filhos, c.lotes, c.escolhas);
  if (deps.length) throw new Error(`Exclusão bloqueada: ${deps.map((d) => d.descricao).join(" ")}`);
  const autor = user.displayName ?? user.userId;
  const { error: eLog } = await c.db.from("processamentos_exclusoes").insert({ processamento_id: id, acao: "excluir", motivo: motivo.trim(), autor, autor_user_id: user.userId });
  if (eLog) throw new Error("Não foi possível registrar a auditoria; nada foi excluído.");
  const { data: upd, error } = await c.db.from("processamentos_aneel").update({ excluido_em: new Date().toISOString(), excluido_por: autor, excluido_motivo: motivo.trim() }).eq("id", id).is("excluido_em", null).select("id");
  if (error || !upd?.length) throw new Error("Não foi possível excluir o processamento.");
  return { ok: true };
}

export async function restaurar(id: string, motivo: string, user: Usuario) {
  const erro = validarMotivo(motivo); if (erro) throw new Error(erro);
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: p } = await db.from("processamentos_aneel").select(CAMPOS).eq("id", id).maybeSingle();
  if (!p) throw new Error("Processamento não encontrado.");
  if (!p.excluido_em) throw new Error("Este processamento não está excluído.");
  const base = p.processamento_anterior_id ? (await db.from("processamentos_aneel").select(CAMPOS).eq("id", p.processamento_anterior_id).maybeSingle()).data : null;
  const bloqueio = bloqueioRestauracao(p as ProcResumo, base ? [base as ProcResumo] : []);
  if (bloqueio) throw new Error(bloqueio);
  const autor = user.displayName ?? user.userId;
  const { error: eLog } = await db.from("processamentos_exclusoes").insert({ processamento_id: id, acao: "restaurar", motivo: motivo.trim(), autor, autor_user_id: user.userId });
  if (eLog) throw new Error("Não foi possível registrar a auditoria; nada foi restaurado.");
  const { error } = await db.from("processamentos_aneel").update({ excluido_em: null, excluido_por: null, excluido_motivo: null }).eq("id", id);
  if (error) throw new Error("Não foi possível restaurar o processamento.");
  return { ok: true };
}

export async function listarExcluidos() {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db.from("processamentos_aneel").select("id,nome,aba,linhas,created_at,excluido_em,excluido_por,excluido_motivo,processamento_anterior_id").not("excluido_em", "is", null).order("excluido_em", { ascending: false }).limit(200);
  if (error) throw new Error("Não foi possível listar os processamentos excluídos.");
  return data ?? [];
}
