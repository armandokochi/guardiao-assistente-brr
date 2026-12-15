import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AbaLayout } from "./layout-aneel";
import type { ProcEntrega, Cobertura } from "./entregas";
import { estruturaSchema } from "./layout-aneel";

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
  const { data, error } = await supabaseAdmin.from("entregas_aneel").select("id,layout_id,distribuidora,referencia,tipo_laudo,periodo_inicio,periodo_fim,abas,created_at").order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error("Não foi possível listar as entregas.");
  const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
  const scopes = new Map<string | null, string[]>();
  for (const e of data ?? []) if (!scopes.has(e.layout_id)) scopes.set(e.layout_id, (await lerAbasAtivas(e.layout_id)).map(a => a.aba));
  const { idsDuplicados } = await import("./periodo-entrega");
  const dup = idsDuplicados(data ?? []);
  return (data ?? []).map(e => ({ ...e, abas: scopes.get(e.layout_id) ?? [], duplicada: dup.has(e.id) }));
});

export const criarEntrega = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ distribuidora: z.string().trim().min(1).max(200), tipo_laudo: z.enum(["Mensal", "Anual", "Prévio", "Final"]), inicio: z.string().max(10), fim: z.string().max(10), confirmarSobreposicao: z.boolean().default(false) }).parse(d))
  .handler(async ({ data: entrada }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { validarPeriodo, referenciaDoPeriodo, conflitosPeriodo, rotuloPeriodo } = await import("./periodo-entrega");
    const erroPeriodo = validarPeriodo(entrada);
    if (erroPeriodo) throw new Error(erroPeriodo);
    const { data: existentes, error: erroEx } = await supabaseAdmin.from("entregas_aneel").select("id,distribuidora,referencia,tipo_laudo,periodo_inicio,periodo_fim").eq("distribuidora", entrada.distribuidora).eq("tipo_laudo", entrada.tipo_laudo);
    if (erroEx) throw new Error("Não foi possível verificar as entregas existentes.");
    const c = conflitosPeriodo(entrada, existentes ?? []);
    if (c.duplicada.length) throw new Error(`Já existe uma entrega ${rotuloPeriodo(c.duplicada[0]!)} para ${entrada.distribuidora}.`);
    if (c.sobrepostas.length && !entrada.confirmarSobreposicao) return { id: null as string | null, sobreposicao: c.sobrepostas.map(rotuloPeriodo) };
    const data = { distribuidora: entrada.distribuidora, tipo_laudo: entrada.tipo_laudo, referencia: referenciaDoPeriodo(entrada), periodo_inicio: entrada.inicio, periodo_fim: entrada.fim };
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("id,estrutura,abas_habilitadas").eq("atual", true).maybeSingle();
    if (!l) throw new Error("Carregue o layout Aneel antes de abrir uma entrega.");
    const { abasPermitidas } = await import("./configuracao-administrativa");
    const abas = abasPermitidas(estruturaSchema.parse(l.estrutura), l.abas_habilitadas).map(a => a.aba);
    if (!abas.length) throw new Error("Habilite pelo menos uma aba no painel administrativo antes de abrir a entrega.");
    const { data: e, error } = await supabaseAdmin.from("entregas_aneel").insert({ ...data, layout_id: l.id, abas, criado_por: user.displayName ?? user.userId }).select("id").single();
    if (error || !e) throw new Error("Falha ao abrir a entrega.");
    return { id: e.id as string | null, sobreposicao: [] as string[] };
  });

export const detalharEntrega = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => idSchema.parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: e, error } = await supabaseAdmin.from("entregas_aneel").select("*").eq("id", data.id).single();
    if (error || !e) throw new Error("Entrega não encontrada.");
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    const ativas = await lerAbasAtivas(e.layout_id);
    const nomesAtivos = ativas.map(a => a.aba);
    const { data: ps, error: erroPs } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,nome,linhas,created_at,cobertura,dados_path").is("excluido_em", null).eq("entrega_id", e.id);
    if (erroPs) throw new Error("Não foi possível ler os preenchimentos da entrega.");
    const { data: justificativas, error: erroJs } = await supabaseAdmin.from("entrega_justificativas").select("aba,coluna,justificativa,aprovado_por,aprovado_em").eq("entrega_id", e.id);
    if (erroJs) throw new Error("Não foi possível ler as justificativas da entrega.");
    const ids = (ps ?? []).filter(p => nomesAtivos.includes(p.aba)).map((p) => p.id);
    const { data: ach } = ids.length ? await supabaseAdmin.from("analise_achados").select("processamento_id,status").in("processamento_id", ids).limit(50000) : { data: [] };
    const procs = (ps ?? []).filter(p => nomesAtivos.includes(p.aba)).map((p) => {
      const a = (ach ?? []).filter((x) => x.processamento_id === p.id);
      return { ...p, cobertura: p.cobertura as unknown as Cobertura | null, achados: a.length, pendentes: a.filter((x) => x.status === "pendente").length } satisfies ProcEntrega & { nome: string; linhas: number; cobertura: Cobertura | null };
    });
    let layout: AbaLayout[] = [];
    let modeloPath: string | null = null;
    if (e.layout_id) {
      const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura,arquivo_path").eq("id", e.layout_id).maybeSingle();
      layout = ativas;
      modeloPath = l?.arquivo_path ?? null;
    }
    // Older processings have no cached coverage. Measure only the chosen ones, one file at a time.
    const { escolherPorAba, medirCobertura, chaveVazios } = await import("./entregas");
    const { configAbaLayout } = await import("./criticas-config.server");
    const { lerLinhas, lerFrentesModelo } = await import("./formatacao.server");
    const regioes = modeloPath ? await lerFrentesModelo(modeloPath, layout) : {};
    layout = layout.map((a) => ({ ...a, colunas: [...new Map((regioes[a.aba]?.flatMap((f) => f.colunas) ?? a.colunas).map((c) => [c.codigo, c])).values()] }));
    for (const p of escolherPorAba(procs, (e.escolhas ?? {}) as Record<string, string>).values()) {
      const proc = procs.find((x) => x.id === p.id), aba = layout.find((a) => a.aba === p.aba);
      const mapaCols = Object.fromEntries((regioes[p.aba] ?? []).map((f) => [f.nome, f.colunas]));
      const nomes = regioes[p.aba]?.map((f) => f.nome) ?? ["Principal"];
      const compativel = proc?.cobertura?.frentesEsperadas?.join("\u001f") === nomes.join("\u001f") && Object.entries(mapaCols).every(([f, cs]) => cs.length === proc?.cobertura?.colunasPorFrente?.[f]?.length && cs.every((c, i) => c.codigo === proc?.cobertura?.colunasPorFrente?.[f]?.[i]?.codigo));
      const vazios = aba ? (await configAbaLayout(e.layout_id, p.aba, aba.colunas.map((c) => c.codigo))).vaziosEsperados ?? [] : [];
      const mesmosVazios = (proc?.cobertura?.vaziosChave ?? chaveVazios([])) === chaveVazios(vazios);
      if (proc && (!compativel || !mesmosVazios) && proc.dados_path && aba) {
        const anterior = proc.cobertura;
        proc.cobertura = medirCobertura(aba, (await lerLinhas(proc.dados_path)) as never, nomes, mapaCols, vazios);
        let update = supabaseAdmin.from("processamentos_aneel").update({ cobertura: proc.cobertura }).eq("id", proc.id).eq("dados_path", proc.dados_path);
        update = anterior ? update.eq("cobertura", JSON.stringify(anterior)) : update.is("cobertura", null);
        const { data: gravada, error: erroCobertura } = await update.select("id").maybeSingle();
        if (erroCobertura || !gravada) throw new Error("O preenchimento mudou durante a leitura da cobertura. Reabra a entrega.");
      }
    }
    const { lerConclusoes } = await import("./conclusao-manual.server");
    const conclusoes = await lerConclusoes([e.id]);
    return { conclusoes, entrega: { id: e.id, layout_id: e.layout_id, distribuidora: e.distribuidora, referencia: e.referencia, tipo_laudo: e.tipo_laudo, abas: nomesAtivos, escolhas: (e.escolhas ?? {}) as Record<string, string> }, procs: procs.map(({ dados_path, ...p }) => p), layout, justificativas: (justificativas ?? []).filter(j => nomesAtivos.includes(j.aba)) };
  });

export const escolherProcessamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), aba: z.string().max(120), processamento: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: e } = await supabaseAdmin.from("entregas_aneel").select("escolhas,layout_id").eq("id", data.id).single();
    const { data: p } = await supabaseAdmin.from("processamentos_aneel").select("id").is("excluido_em", null).eq("id", data.processamento).eq("entrega_id", data.id).eq("aba", data.aba).maybeSingle();
    if (!e || !p) throw new Error("Este processamento não pertence à aba desta entrega.");
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    if (!(await lerAbasAtivas(e.layout_id)).some(a => a.aba === data.aba)) throw new Error("Aba desabilitada no painel administrativo.");
    const escolhas = { ...((e?.escolhas ?? {}) as Record<string, string>), [data.aba]: data.processamento };
    const { data: atualizada, error } = await supabaseAdmin.from("entregas_aneel").update({ escolhas }).eq("id", data.id).eq("escolhas", JSON.stringify(e.escolhas ?? {})).select("id").maybeSingle();
    if (error || !atualizada) throw new Error("A entrega mudou. Reabra antes de salvar a escolha.");
    return { ok: true };
  });

/** Dados (já com correções aceitas) dos processamentos indicados, para montar a planilha da entrega. */
export const dadosProcessamentos = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()).max(60) }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerLinhas } = await import("./formatacao.server");
    const { data: ps } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,layout_id,dados_path").in("id", data.ids);
    const out: Record<string, Record<string, string | number | boolean | null>[]> = {};
    const { filtrarRegistrosAtivos } = await import("./configuracao-administrativa.server");
    for (const p of await filtrarRegistrosAtivos(ps ?? [])) if (p.dados_path) out[p.aba] = await lerLinhas(p.dados_path);
    return out;
  });

/** Resumo de todas as entregas (para acompanhamento sem abrir cada uma). */
export const resumirEntregas = createServerFn({ method: "GET" }).handler(async () => {
  await exigirUsuario();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { progressoEntrega } = await import("./entregas");
  const { data: es } = await supabaseAdmin.from("entregas_aneel").select("id,layout_id,distribuidora,referencia,tipo_laudo,periodo_inicio,periodo_fim,abas,escolhas,created_at").order("created_at", { ascending: false }).limit(200);
  const ids = (es ?? []).map((e) => e.id);
  const { data: ps, error: erroPs } = ids.length ? await supabaseAdmin.from("processamentos_aneel").select("id,aba,created_at,entrega_id,cobertura").is("excluido_em", null).in("entrega_id", ids) : { data: [], error: null };
  const { data: js, error: erroJs } = ids.length ? await supabaseAdmin.from("entrega_justificativas").select("entrega_id,aba,coluna,justificativa,aprovado_por,aprovado_em").in("entrega_id", ids) : { data: [], error: null };
  if (erroPs || erroJs) throw new Error("Não foi possível calcular o progresso das entregas.");
  const { lerConclusoes } = await import("./conclusao-manual.server");
  const { situacaoEntrega } = await import("./conclusao-manual");
  const conclusoes = await lerConclusoes(ids);
  const { idsDuplicados } = await import("./periodo-entrega");
  const dup = idsDuplicados(es ?? []);
  const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
  const scopes = new Map<string | null, string[]>();
  for (const e of es ?? []) if (!scopes.has(e.layout_id)) scopes.set(e.layout_id, (await lerAbasAtivas(e.layout_id)).map(a => a.aba));
  return (es ?? []).map((e) => {
    const abas = scopes.get(e.layout_id) ?? [];
    const procs = (ps ?? []).filter((p) => p.entrega_id === e.id).map((p) => ({ id: p.id, aba: p.aba, created_at: p.created_at, cobertura: p.cobertura as unknown as Cobertura | null, achados: 0, pendentes: 0 }));
    const r = progressoEntrega(abas, procs, (e.escolhas ?? {}) as Record<string, string>, (js ?? []).filter((j) => j.entrega_id === e.id));
    return { id: e.id, distribuidora: e.distribuidora, referencia: e.referencia, tipo_laudo: e.tipo_laudo, periodo_inicio: e.periodo_inicio, periodo_fim: e.periodo_fim, duplicada: dup.has(e.id), total: abas.length, feitas: r.feitas, faltam: r.faltam, completa: r.completa, percentual: r.percentual, situacao: situacaoEntrega(r.completa, conclusoes.filter((c) => c.entrega_id === e.id)) };
  });
});

export const aprovarNaoAplicavel = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), aba: z.string().min(1).max(120), coluna: z.string().max(120), justificativa: z.string().trim().min(10).max(2000), revogar: z.boolean().default(false) }).parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: e } = await supabaseAdmin.from("entregas_aneel").select("layout_id,abas").eq("id", data.id).single();
    if (!e) throw new Error("Entrega não encontrada.");
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    if (!(await lerAbasAtivas(e.layout_id)).some(a => a.aba === data.aba)) throw new Error("Aba desabilitada no painel administrativo.");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura,arquivo_path").eq("id", e.layout_id ?? "").maybeSingle();
    const aba = estruturaSchema.parse(l?.estrutura ?? []).find((a) => a.aba === data.aba);
    if (!aba) throw new Error("Coluna não pertence ao layout desta entrega.");
    if (data.coluna && !aba.colunas.some((c) => c.codigo === data.coluna)) {
      const { lerFrentesModelo } = await import("./formatacao.server");
      const fs = l?.arquivo_path ? (await lerFrentesModelo(l.arquivo_path, [aba]))[aba.aba] : [];
      if (!fs?.some((f) => f.colunas.some((c) => c.codigo === data.coluna))) throw new Error("Coluna não pertence ao layout desta entrega.");
    }
    if (data.revogar) {
      const { error } = await supabaseAdmin.from("entrega_justificativas").delete().eq("entrega_id", data.id).eq("aba", data.aba).eq("coluna", data.coluna);
      if (error) throw new Error("Não foi possível revogar a justificativa.");
    } else {
      const { error } = await supabaseAdmin.from("entrega_justificativas").upsert({ entrega_id: data.id, aba: data.aba, coluna: data.coluna, justificativa: data.justificativa, aprovado_por: user.displayName ?? user.userId, aprovado_user_id: user.userId, aprovado_em: new Date().toISOString() }, { onConflict: "entrega_id,aba,coluna" });
      if (error) throw new Error("Não foi possível aprovar a justificativa.");
    }
    return { ok: true };
  });

/** Export the selected delivery snapshot, verified on the server including the completion gate. */
export const prepararCopiaEntrega = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), final: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { link, linksLinhas, lerFrentesModelo } = await import("./formatacao.server");
    const { progressoEntrega } = await import("./entregas");
    const { data: e } = await supabaseAdmin.from("entregas_aneel").select("layout_id,abas,escolhas").eq("id", data.id).single();
    if (!e) throw new Error("Entrega não encontrada.");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura,arquivo_path,quadros_fixos,criticas_config").eq("id", e.layout_id ?? "").single();
    if (!l?.arquivo_path) throw new Error("O arquivo de layout original não está disponível.");
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    const original = await lerAbasAtivas(e.layout_id);
    const abas = original.map(a => a.aba);
    if (!abas.length) throw new Error("Habilite pelo menos uma aba para preparar ou concluir a entrega.");
    const fs = await lerFrentesModelo(l.arquivo_path, original);
    const layout = original.map((a) => ({ ...a, colunas: fs[a.aba]?.[0]?.colunas ?? a.colunas }));
    const { data: ps, error } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,created_at,dados_path,layout_id,cobertura,mapeamento").is("excluido_em", null).eq("entrega_id", data.id);
    if (error) throw new Error("Não foi possível ler os preenchimentos.");
    const { escolherPorAba } = await import("./entregas");
    const selecionados = escolherPorAba((ps ?? []).filter(p => abas.includes(p.aba)).map((p) => ({ ...p, achados: 0, pendentes: 0 })), (e.escolhas ?? {}) as Record<string, string>);
    const { politicaDoMapa } = await import("./sem-valor-roa");
    const fontes: { aba: string; url: string; partes?: string[]; politicaSemValor: import("./sem-valor-roa").PoliticaSemValor }[] = [];
    const procs: (ProcEntrega & { cobertura: Cobertura | null })[] = [];
    for (const p of selecionados.values()) {
      const original = ps?.find((x) => x.id === p.id), aba = layout.find((a) => a.aba === p.aba);
      if (!aba || !original?.dados_path || original.layout_id !== e.layout_id) throw new Error("Preenchimento incompatível com o layout da entrega.");
      fontes.push({ aba: p.aba, ...(await linksLinhas(original.dados_path)), politicaSemValor: politicaDoMapa(original.mapeamento) });
      const cobertura = original.cobertura as unknown as Cobertura | null;
      const esperadas = fs[p.aba]?.map((f) => f.nome) ?? ["Principal"];
      const compativel = cobertura?.frentesEsperadas?.join("\u001f") === esperadas.join("\u001f") && (fs[p.aba] ?? []).every((f) => {
        const cs = cobertura?.colunasPorFrente?.[f.nome];
        return cs?.length === f.colunas.length && cs.every((c, i) => c.codigo === f.colunas[i]?.codigo);
      });
      procs.push({ ...p, cobertura: compativel ? cobertura : null });
    }
    const { data: js, error: erroJs } = await supabaseAdmin.from("entrega_justificativas").select("aba,coluna,justificativa,aprovado_por,aprovado_em").eq("entrega_id", data.id);
    if (erroJs) throw new Error("Não foi possível verificar as justificativas.");
    const { lerConclusoes } = await import("./conclusao-manual.server");
    const { finalLiberado } = await import("./conclusao-manual");
    if (data.final && !finalLiberado(progressoEntrega(abas, procs, (e.escolhas ?? {}) as Record<string, string>, js ?? []).completa, await lerConclusoes([data.id]))) throw new Error("A entrega ainda possui campos ou abas pendentes.");
    const { formatosDataExportacao, linhasPorArquivoExportacao, ehColunasRoa } = await import("./criticas-config");
    return { layout, fontes, url: await link(l.arquivo_path), quadrosFixos: l.quadros_fixos, formatosData: formatosDataExportacao(l.criticas_config, layout), porArquivo: linhasPorArquivoExportacao(l.criticas_config, layout.find((a) => ehColunasRoa(a.colunas.map((c) => c.codigo)))?.aba) };
  });
