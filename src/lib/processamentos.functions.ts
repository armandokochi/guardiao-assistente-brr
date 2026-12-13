import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { juncaoSchema, itemMapaSchema, type ItemMapa, type Juncao } from "./formatacao";
import type { Achado } from "./analise-aneel";

/** Visão somente leitura de cada passo de um processamento (layout, junção, mapeamento, críticas, comparações). */
export const detalharProcessamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { getSessionUser } = await import("./auth.server");
    if (!(await getSessionUser())) throw new Error("Acesso restrito à equipe interna.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p, error } = await supabaseAdmin.from("processamentos_aneel").select("id,nome,aba,distribuidora,linhas,layout_id,arquivos,criado_por,created_at,juncao,mapeamento").eq("id", data.id).single();
    if (error || !p) throw new Error("Processamento não encontrado.");
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    if (!(await lerAbasAtivas(p.layout_id)).some(a => a.aba === p.aba)) throw new Error("Aba desabilitada no painel administrativo.");
    let layout: { nome: string; arquivo_nome: string | null; atual: boolean; created_at: string } | null = null;
    if (p.layout_id) {
      const { data: l } = await supabaseAdmin.from("layouts_aneel").select("nome,arquivo_nome,atual,created_at").eq("id", p.layout_id).maybeSingle();
      layout = l ?? null;
    }
    const { data: ach } = await supabaseAdmin.from("analise_achados").select("*").eq("processamento_id", p.id).order("created_at", { ascending: false }).limit(20000);
    const juncaoValidada = juncaoSchema.safeParse(p.juncao);
    const mapaValidado = z.array(itemMapaSchema).safeParse(p.mapeamento);
    return {
      proc: { id: p.id, nome: p.nome, aba: p.aba, distribuidora: p.distribuidora, linhas: p.linhas, arquivos: p.arquivos, criado_por: p.criado_por, created_at: p.created_at },
      // Dados incompletos não podem derrubar a tela: normaliza junção e mapeamento.
      juncao: juncaoValidada.success ? juncaoValidada.data : { base: "", ligacoes: [] } as Juncao,
      mapa: mapaValidado.success ? mapaValidado.data : [] as ItemMapa[],
      layout,
      achados: JSON.parse(JSON.stringify(ach ?? [])) as Achado[],
    };
  });
