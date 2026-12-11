import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AbaLayout } from "./layout-aneel";
import type { ProcEntrega } from "./entregas";

async function exigirUsuario() {
  const { getSessionUser } = await import("./auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Acesso restrito à equipe interna.");
  return user;
}
const idSchema = z.object({ id: z.string().uuid() });

export const listarEntregas = createServerFn({ method: "GET" }).handler(async () => {
  await exigirUsuario();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("entregas_aneel").select("id,distribuidora,referencia,tipo_laudo,abas,created_at").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error("Não foi possível listar as entregas.");
  return data ?? [];
});

export const criarEntrega = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ distribuidora: z.string().trim().min(1).max(200), referencia: z.string().regex(/^\d{4}-\d{2}$/), tipo_laudo: z.enum(["Anual", "Prévio", "Final"]) }).parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("id,estrutura").eq("atual", true).maybeSingle();
    if (!l) throw new Error("Carregue o layout Aneel antes de abrir uma entrega.");
    // A entrega final exige todas as abas do layout atual.
    const abas = (l.estrutura as unknown as AbaLayout[]).map((a) => a.aba);
    const { data: e, error } = await supabaseAdmin.from("entregas_aneel").insert({ ...data, layout_id: l.id, abas, criado_por: user.displayName ?? user.userId }).select("id").single();
    if (error || !e) throw new Error("Falha ao abrir a entrega.");
    return { id: e.id };
  });

export const detalharEntrega = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => idSchema.parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: e, error } = await supabaseAdmin.from("entregas_aneel").select("*").eq("id", data.id).single();
    if (error || !e) throw new Error("Entrega não encontrada.");
    const { data: ps } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,nome,linhas,created_at").eq("entrega_id", e.id);
    const ids = (ps ?? []).map((p) => p.id);
    const { data: ach } = ids.length ? await supabaseAdmin.from("analise_achados").select("processamento_id,status").in("processamento_id", ids).limit(50000) : { data: [] };
    const procs = (ps ?? []).map((p) => {
      const a = (ach ?? []).filter((x) => x.processamento_id === p.id);
      return { ...p, achados: a.length, pendentes: a.filter((x) => x.status === "pendente").length } satisfies ProcEntrega & { nome: string; linhas: number };
    });
    let layout: AbaLayout[] = [];
    if (e.layout_id) {
      const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura").eq("id", e.layout_id).maybeSingle();
      layout = (l?.estrutura as unknown as AbaLayout[]) ?? [];
    }
    return { entrega: { id: e.id, distribuidora: e.distribuidora, referencia: e.referencia, tipo_laudo: e.tipo_laudo, abas: e.abas, escolhas: (e.escolhas ?? {}) as Record<string, string> }, procs, layout };
  });

export const escolherProcessamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), aba: z.string().max(120), processamento: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: e } = await supabaseAdmin.from("entregas_aneel").select("escolhas").eq("id", data.id).single();
    const escolhas = { ...((e?.escolhas ?? {}) as Record<string, string>), [data.aba]: data.processamento };
    const { error } = await supabaseAdmin.from("entregas_aneel").update({ escolhas }).eq("id", data.id);
    if (error) throw new Error("Falha ao salvar a escolha.");
    return { ok: true };
  });

/** Dados (já com correções aceitas) dos processamentos indicados, para montar a planilha da entrega. */
export const dadosProcessamentos = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()).max(60) }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ler } = await import("./formatacao.server");
    const { data: ps } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,dados_path").in("id", data.ids);
    const out: Record<string, Record<string, string | number | boolean | null>[]> = {};
    for (const p of ps ?? []) if (p.dados_path) out[p.aba] = JSON.parse(await ler(p.dados_path));
    return out;
  });

/** Resumo de todas as entregas (para acompanhamento sem abrir cada uma). */
export const resumirEntregas = createServerFn({ method: "GET" }).handler(async () => {
  await exigirUsuario();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { resumoEntrega } = await import("./entregas");
  const { data: es } = await supabaseAdmin.from("entregas_aneel").select("id,distribuidora,referencia,tipo_laudo,abas,escolhas,created_at").order("created_at", { ascending: false }).limit(200);
  const ids = (es ?? []).map((e) => e.id);
  const { data: ps } = ids.length ? await supabaseAdmin.from("processamentos_aneel").select("id,aba,created_at,entrega_id").in("entrega_id", ids) : { data: [] };
  return (es ?? []).map((e) => {
    const procs = (ps ?? []).filter((p) => p.entrega_id === e.id).map((p) => ({ id: p.id, aba: p.aba, created_at: p.created_at, achados: 0, pendentes: 0 }));
    const r = resumoEntrega(e.abas, procs, (e.escolhas ?? {}) as Record<string, string>);
    return { id: e.id, distribuidora: e.distribuidora, referencia: e.referencia, tipo_laudo: e.tipo_laudo, total: e.abas.length, feitas: r.feitas, faltam: r.faltam, completa: r.completa };
  });
});
