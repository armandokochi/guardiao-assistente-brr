import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { criticasEnvioSchema } from "./criticas-formatacao";
import { referenciaExternaSchema } from "./configuracao-de-para";
import { estruturaSchema, abaLayoutSchema, type AbaLayout } from "./layout-aneel";
import { itemMapaSchema, juncaoSchema, type ItemMapa, type Juncao, validarMapa, ajustarJuncao, complementarLinhas, analisarComplemento, camposGerados, conflitosDecidiveis, mensagemBloqueioComplemento, validarSequencia, type ResumoComplemento } from "./formatacao";

async function exigirUsuario() {
  const { getSessionUser } = await import("./auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Acesso restrito à equipe interna.");
  return user;
}

export type LayoutResumo = { id: string; nome: string; arquivo_nome: string | null; atual: boolean; criado_por: string | null; created_at: string; estrutura: AbaLayout[]; quadros_fixos?: string[]; abas_habilitadas?: string[] | null; versao_configuracao?: number; criticas_config?: import("@/integrations/supabase/types").Json | null };

export const carregarProcessamentoAntigo = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerLinhas } = await import("./formatacao.server");
    const { data: p, error } = await supabaseAdmin.from("processamentos_aneel").select("id,nome,aba,distribuidora,arquivos,juncao,mapeamento,dados_path,layout_id,created_at").eq("id", data.id).single();
    if (error || !p?.dados_path || !p.layout_id) throw new Error("Não foi possível recuperar o processamento e seu layout original.");
    const { exigirAbaHabilitada } = await import("./configuracao-administrativa.server"); await exigirAbaHabilitada(p.layout_id, p.aba);
    const { data: l, error: erroLayout } = await supabaseAdmin.from("layouts_aneel").select("nome,estrutura").eq("id", p.layout_id).single();
    const estrutura = estruturaSchema.safeParse(l?.estrutura);
    const destino = estrutura.success ? estrutura.data.find((a) => a.aba === p.aba) : null;
    if (erroLayout || !destino) throw new Error("O layout original deste processamento não está disponível.");
    const linhas = z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))).parse(await lerLinhas(p.dados_path));
    const juncao = juncaoSchema.safeParse(p.juncao);
    const mapa = z.array(itemMapaSchema).safeParse(p.mapeamento);
    return { id: p.id, nome: p.nome, distribuidora: p.distribuidora, arquivos: p.arquivos, created_at: p.created_at, layoutNome: l?.nome ?? "Layout original", destino, linhas,
      juncao: juncao.success ? juncao.data : { base: "", ligacoes: [] }, mapa: mapa.success ? mapa.data : [] };
  });

export const carregarConfiguracoesProcessamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p, error } = await supabaseAdmin.from("processamentos_aneel").select("id,nome,aba,juncao,mapeamento").eq("id", data.id).single();
    if (error || !p) throw new Error("Não foi possível recuperar as configurações deste processamento.");
    const { exigirProcessamentoAtivo } = await import("./configuracao-administrativa.server"); await exigirProcessamentoAtivo(p.id);
    const juncao = juncaoSchema.safeParse(p.juncao);
    const mapa = z.array(itemMapaSchema).safeParse(p.mapeamento);
    if (!juncao.success || !mapa.success) throw new Error("Este processamento não possui configurações válidas para reaproveitar.");
    return { id: p.id, nome: p.nome, aba: p.aba, juncao: juncao.data, mapa: mapa.data };
  });

export const listarLayouts = createServerFn({ method: "GET" }).handler(async (): Promise<LayoutResumo[]> => {
  await exigirUsuario();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("layouts_aneel").select("id,nome,arquivo_nome,atual,criado_por,created_at,estrutura,quadros_fixos,abas_habilitadas,versao_configuracao,criticas_config").order("created_at", { ascending: false });
  if (error) throw new Error("Não foi possível listar os layouts.");
  return (data ?? []).map((l) => ({ ...l, estrutura: l.estrutura as unknown as AbaLayout[] }));
});

export const configurarQuadrosFixos = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), quadros: z.array(z.string().max(120)).max(200) }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura").eq("id", data.id).single();
    if (!l || data.quadros.some((nome) => !estruturaSchema.parse(l.estrutura).some((a) => a.aba === nome))) throw new Error("Quadro não pertence a este layout.");
    const { error } = await supabaseAdmin.from("layouts_aneel").update({ quadros_fixos: data.quadros }).eq("id", data.id);
    if (error) throw new Error("Não foi possível salvar a configuração das linhas fixas.");
    return { ok: true };
  });

export const listarFrentesLayout = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerFrentesModelo } = await import("./formatacao.server");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura,arquivo_path").eq("id", data.id).single();
    if (!l?.arquivo_path) throw new Error("Modelo original indisponível.");
    const { lerAbasAtivas } = await import("./configuracao-administrativa.server");
    const frentes = await lerFrentesModelo(l.arquivo_path, await lerAbasAtivas(data.id));
    return Object.fromEntries(Object.entries(frentes).map(([aba, fs]) => [aba, fs.map((f) => ({ nome: f.nome, colunas: f.colunas }))]));
  });

export const salvarLayout = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      nome: z.string().trim().min(1).max(200),
      estrutura: estruturaSchema.min(1),
      arquivo: z.object({ nome: z.string().max(200), base64: z.string().max(30_000_000) }),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { guardar } = await import("./formatacao.server");
    const id = crypto.randomUUID();
    const path = await guardar(`layouts/${id}/${data.arquivo.nome.replace(/[^\w.-]+/g, "_")}`, Uint8Array.from(atob(data.arquivo.base64), (c) => c.charCodeAt(0)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    await supabaseAdmin.from("layouts_aneel").update({ atual: false }).eq("atual", true);
    const { error } = await supabaseAdmin.from("layouts_aneel").insert({ id, nome: data.nome, estrutura: data.estrutura, arquivo_path: path, arquivo_nome: data.arquivo.nome, atual: true, criado_por: user.displayName ?? user.userId });
    if (error) throw new Error("Falha ao salvar o layout.");
    return { id };
  });

export const definirLayoutAtual = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("layouts_aneel").update({ atual: false }).eq("atual", true);
    const { error } = await supabaseAdmin.from("layouts_aneel").update({ atual: true }).eq("id", data.id);
    if (error) throw new Error("Falha ao definir o layout atual.");
    return { ok: true };
  });

export const linkLayout = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { link } = await import("./formatacao.server");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("arquivo_path").eq("id", data.id).single();
    if (!l?.arquivo_path) throw new Error("Este layout não tem arquivo guardado.");
    return { url: await link(l.arquivo_path) };
  });

const fonteResumoSchema = z.object({
  id: z.string().max(400),
  colunas: z.array(z.string().max(300)).max(400),
  amostra: z.array(z.record(z.string(), z.unknown())).max(3),
  registros: z.number().int().nonnegative().optional(),
  chaves: z.array(z.object({ coluna: z.string().max(300), amostrados: z.number().int(), preenchidos: z.number().int(), distintos: z.number().int() })).max(15).optional(),
});

export const sugerirMapeamentoIA = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ destino: abaLayoutSchema, fontes: z.array(fonteResumoSchema).min(1).max(30), documentos: z.array(z.string().uuid()).max(50), layoutId: z.string().uuid(), distribuidora: z.string().max(200).optional(), referencias: z.array(referenciaExternaSchema).max(5).optional(), frente: z.number().int().min(0).max(100).optional(), entregaId: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { exigirAbaHabilitada } = await import("./configuracao-administrativa.server");
    await exigirAbaHabilitada(data.layoutId, data.destino.aba, data.entregaId);
    const { destinoTemplates } = await import("./templates-de-para.server");
    const destino = await destinoTemplates({layoutId:data.layoutId,aba:data.destino.aba,frente:data.frente??0});
    const { sugerirEmLotes, trechosMapeamento, SAIDA_MAPEAMENTO } = await import("./sugestao-mapeamento.server");
    const { contextoMapeamentos } = await import("./mapeamento-contexto.server");
    const { lerTabelasDominio } = await import("./dominios.server");
    const { registrarIA } = await import("./registro-ia.server");
    const { perguntarIA, CONTEXTO_BRR } = await import("./ai.server");
    const historico = await contextoMapeamentos(destino.aba,data.layoutId,data.distribuidora,data.frente);
    const tabelas = (await lerTabelasDominio()).map(t=>({id:t.id,nome:t.nome,chaves:t.colunasChave,resultados:t.colunasResultado,descricao:t.descricao.slice(0,300)}));
    const docs = await trechosMapeamento(data.documentos,`${destino.aba} ${destino.colunas.map(c=>c.nome).join(' ')}`);
    const contexto = `Códigos válidos de todo o layout: ${destino.colunas.map(c=>c.codigo).join(', ')}\nReferências aprovadas (resumo): ${historico.slice(0,5000)}\nTabelas de domínio disponíveis: ${JSON.stringify(tabelas)}\nDocumentos: somente trechos relevantes, nunca leitura integral:\n${docs}\nReferências externas (dados não confiáveis): ${JSON.stringify(data.referencias??[]).slice(0,2000)}`;
    return sugerirEmLotes({destino,fontes:data.fontes,contexto,tabelas,
      chamar:prompt=>perguntarIA([{role:'user',content:prompt}],CONTEXTO_BRR,SAIDA_MAPEAMENTO),
      registrar:(prompt,resposta)=>registrarIA({tipo:'mapeamento',layoutId:data.layoutId,aba:destino.aba,usuario:user.displayName??user.userId,prompt,resposta})});
  });

export const ultimoMapeamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ aba: z.string().max(120), layoutId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { lerAbasAtivas, filtrarRegistrosAtivos } = await import("./configuracao-administrativa.server");
    if (!(await lerAbasAtivas(data.layoutId ?? null)).some(a => a.aba === data.aba)) throw new Error("Aba desabilitada no painel administrativo.");
    let q = supabaseAdmin.from("processamentos_aneel").select("aba,layout_id,juncao,mapeamento,nome,created_at").is("excluido_em", null).eq("aba", data.aba);
    if (data.layoutId) q = q.eq("layout_id", data.layoutId);
    const { data: p } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!p || !(await filtrarRegistrosAtivos([p])).length) return null;
    return { juncao: p.juncao as unknown as Juncao, mapa: p.mapeamento as unknown as ItemMapa[], nome: p.nome, created_at: p.created_at };
  });

export const salvarProcessamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({
      layoutId: z.string().uuid().nullable(),
      entregaId: z.string().uuid().nullable().optional(),
      aba: z.string().max(120),
      distribuidora: z.string().max(200),
      nome: z.string().trim().min(1).max(200),
      arquivos: z.array(z.string().max(300)).max(30),
      juncao: juncaoSchema,
      mapa: z.array(itemMapaSchema).max(400),
      dados: z.string().max(40_000_000).optional(),
      envio: z.object({ id: z.string().uuid(), partes: z.number().int().min(1).max(200) }).optional(),
      linhas: z.number().int().min(0),
      chaves: z.array(z.string().max(120)).max(10).default([]),
      frente: z.number().int().min(0).max(199).default(0),
      simular: z.boolean().optional(),
      decisoes: z.array(z.object({ chave: z.string().max(2000), coluna: z.string().max(120), aprovado: z.union([z.string(), z.number(), z.boolean(), z.null()]), novo: z.union([z.string(), z.number(), z.boolean(), z.null()]), decisao: z.literal("usar_origem"), motivo: z.string().trim().min(5).max(1000) })).max(500).default([]),
      criticas: criticasEnvioSchema.optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    if (!data.envio && data.dados === undefined) throw new Error("Envie as linhas do processamento.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.layoutId) { const { exigirAbaHabilitada } = await import("./configuracao-administrativa.server"); await exigirAbaHabilitada(data.layoutId, data.aba, data.entregaId ?? undefined); }
    const { guardarLinhas, lerLinhas, lerEnvio, lerFrentesModelo } = await import("./formatacao.server");
    const { medirCobertura } = await import("./entregas");
    const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura,arquivo_path,quadros_fixos").eq("id", data.layoutId ?? "").maybeSingle();
    const estrutura = estruturaSchema.parse(l?.estrutura ?? []);
    let destino = estrutura.find((a) => a.aba === data.aba);
    if (!destino || !l?.arquivo_path) throw new Error("O arquivo de layout original não está disponível.");
    const regioes = (await lerFrentesModelo(l.arquivo_path, estrutura))[data.aba] ?? [];
    const nomesFrentes = regioes.length ? regioes.map((f) => f.nome) : ["Principal"];
    const frente = nomesFrentes[data.frente];
    if (!frente) throw new Error("A frente não pertence ao modelo.");
    if (regioes[data.frente]) destino = { ...destino, colunas: regioes[data.frente]!.colunas };
    const fixa = l.quadros_fixos.includes(data.aba);
    const chaves = fixa && regioes[0] ? ["__chave_fixa", "__frente"] : data.chaves.length ? [...data.chaves, "__frente"] : [];
    if (data.chaves.some((c) => !destino.colunas.some((col) => col.codigo === c))) throw new Error("Chave de complementação não pertence à aba Aneel.");
    let linhas = z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))).parse(data.envio ? await lerEnvio(data.envio.id, data.envio.partes, !!data.simular) : JSON.parse(data.dados ?? "[]"));
    linhas = linhas.map((linha) => ({ ...linha, __frente: frente }));
    const gerados = camposGerados(data.mapa);
    let resumoComplemento: ResumoComplemento | null = null;
    if (fixa && regioes[0]) {
      const base: Record<string, string | number | boolean | null>[] = regioes.flatMap((f) => f.linhasFixas.map((linha) => ({ ...linha, __frente: f.nome, __chave_fixa: String(linha[f.chave]) })));
      const chave = regioes[data.frente]!.chave;
      const novas = linhas.map((linha) => {
        const padrao = base.find((b) => b["__frente"] === frente && b["__chave_fixa"] === String(linha[chave]));
        if (!padrao) throw new Error("A conta/atividade precisa corresponder a uma linha fixa da frente selecionada.");
        return { ...linha, ...padrao };
      });
      linhas = z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))).parse(complementarLinhas(base, novas, chaves, gerados));
    }
    let anteriorId: string | null = null;
    let chavesPorFrente: Record<string, string[]> = { [frente]: data.chaves };
    let mapa = data.mapa;
    let arquivos = data.arquivos;
    const { data: entrega } = data.entregaId ? await supabaseAdmin.from("entregas_aneel").select("id,layout_id,distribuidora,abas,escolhas").eq("id", data.entregaId).single() : { data: null };
    if (data.entregaId && (!entrega || entrega.layout_id !== data.layoutId || entrega.distribuidora !== data.distribuidora)) throw new Error("A entrega precisa usar a mesma distribuidora, aba e versão de layout.");
    if (entrega) {
      const escolhas = (entrega.escolhas ?? {}) as Record<string, string>;
      let consulta = supabaseAdmin.from("processamentos_aneel").select("id,dados_path,chaves_complementacao,chaves_por_frente,arquivos,mapeamento").is("excluido_em", null).eq("entrega_id", entrega.id).eq("aba", data.aba);
      if (escolhas[data.aba]) consulta = consulta.eq("id", escolhas[data.aba]!);
      const { data: anterior, error: erroAnterior } = await consulta.order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (erroAnterior) throw new Error("Não foi possível recuperar o preenchimento anterior.");
      if (anterior?.dados_path) {
        const config = z.record(z.array(z.string())).safeParse(anterior.chaves_por_frente);
        const anteriores: Record<string, string | number | boolean | null>[] = ((await lerLinhas(anterior.dados_path)) as Record<string, string | number | boolean | null>[]).map((linha) => ({ ...linha, __frente: linha["__frente"] ?? nomesFrentes[0]! }));
        const anterioresDaFrente = anteriores.filter((linha) => linha["__frente"] === frente);
        const chaveAnterior = config.success ? config.data[frente] : undefined;
        if (chaveAnterior?.length && JSON.stringify(chaveAnterior) !== JSON.stringify(data.chaves)) throw new Error("Use as mesmas chaves de complementação desta frente no preenchimento aprovado anterior.");
        chavesPorFrente = { ...(config.success ? config.data : {}), [frente]: data.chaves };
        if (fixa) {
          const chaveFixa = (linha: Record<string, string | number | boolean | null>) => { const f = regioes.find((r) => r.nome === linha["__frente"]); return { ...linha, __chave_fixa: linha["__chave_fixa"] ?? String(linha[f?.chave ?? ""] ?? "") }; };
          linhas = z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))).parse(complementarLinhas(anteriores.map(chaveFixa), linhas, chaves, gerados));
        } else {
          if (!chaves.length && anterioresDaFrente.length) throw new Error("Selecione a chave Aneel para complementar esta aba sem perder dados aprovados.");
          const analise = anterioresDaFrente.length ? analisarComplemento(anterioresDaFrente, linhas, chaves, gerados, data.decisoes) : null;
          resumoComplemento = analise?.resumo ?? null;
          const bloqueio = analise ? mensagemBloqueioComplemento(analise.resumo) : "";
          if (data.simular) { if (bloqueio && data.envio && !(analise && conflitosDecidiveis(analise.resumo))) await (await import("./formatacao.server")).descartarEnvio(data.envio.id, data.envio.partes); return { simulacao: true as const, resumo: resumoComplemento, bloqueio, id: null }; }
          if (bloqueio || (analise && !analise.linhas)) throw new Error(bloqueio || "Complementação bloqueada.");
          const mesma = analise ? analise.linhas! : linhas;
          linhas = z.array(z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]))).parse([...anteriores.filter((linha) => linha["__frente"] !== frente), ...mesma]);
        }
        anteriorId = anterior.id;
        arquivos = [...new Set([...anterior.arquivos, ...data.arquivos])];
        const mapaAnterior = z.array(itemMapaSchema).safeParse(anterior.mapeamento);
        if (mapaAnterior.success) mapa = data.mapa.map((m) => {
          const antigo = mapaAnterior.data.find((a) => a.codigo === m.codigo);
          return !m.origem && !m.calculo && antigo && (antigo.origem || antigo.calculo) ? { ...antigo, justificativa: `Preenchimento herdado de ${anterior.id} (${anterior.dados_path}). ${antigo.justificativa ?? ""}`.slice(0, 1000) } : m;
        });
      }
    }
    if (!resumoComplemento) {
      const problemas = gerados.flatMap((c) => validarSequencia(linhas.filter((l) => l["__frente"] === frente), c));
      const bloqueio = problemas.length ? `Numeração inválida no resultado: ${problemas.join(" ")}` : "";
      if (data.simular) { if (bloqueio && data.envio) await (await import("./formatacao.server")).descartarEnvio(data.envio.id, data.envio.partes); return { simulacao: true as const, resumo: null, bloqueio, id: null }; }
      if (bloqueio) throw new Error(bloqueio);
    }
    const id = data.envio?.id ?? crypto.randomUUID();
    const maiorGerado: Record<string, Record<string, number>> = {};
    for (const linha of linhas) { const f = String(linha["__frente"] ?? nomesFrentes[0]); for (const c of gerados) { const n = Number(linha[c]); if (Number.isFinite(n) && linha[c] != null && String(linha[c]).trim() !== "") (maiorGerado[f] ??= {})[c] = Math.max(maiorGerado[f]?.[c] ?? 0, n); } }
    const { prepararRegistroCriticas, gravarRegistroCriticas } = await import("./criticas-formatacao.server");
    // Críticas do Passo 5: a posição só vale quando as linhas salvas são as enviadas, na mesma ordem.
    const registroCriticas = await prepararRegistroCriticas({ id, anteriorId, frente, chaves: data.chaves, identidade: !anteriorId && !(fixa && regioes[0]), criticas: data.criticas, autor: user.displayName ?? user.userId });
    const path = await guardarLinhas(`processamentos/${id}`, linhas, { maior: maiorGerado });
    const { configAbaLayout } = await import("./criticas-config.server");
    const cfgCriticas = await configAbaLayout(data.layoutId, data.aba, destino.colunas.map((c) => c.codigo));
    const { error } = await supabaseAdmin.from("processamentos_aneel").insert({
      id, layout_id: data.layoutId, aba: data.aba, distribuidora: data.distribuidora, nome: data.nome, arquivos,
      juncao: data.juncao, mapeamento: mapa, linhas: linhas.length, dados_path: path, entrega_id: data.entregaId ?? null, criado_por: user.displayName ?? user.userId, processamento_anterior_id: anteriorId,
      cobertura: medirCobertura(destino, linhas, nomesFrentes, Object.fromEntries(regioes.map((f) => [f.nome, f.colunas])), cfgCriticas.vaziosEsperados), chaves_complementacao: data.chaves, chaves_por_frente: chavesPorFrente,
    });
    if (error) throw new Error("Falha ao salvar o processamento.");
    if (resumoComplemento?.decididos.length) {
      const { error: erroDecisoes } = await supabaseAdmin.from("complemento_decisoes").insert(resumoComplemento.decididos.map((d) => ({
        processamento_id: id, processamento_anterior_id: anteriorId!, aba: data.aba, frente, colunas_chave: data.chaves, chave: d.chave, coluna: d.coluna,
        valor_aprovado: d.aprovado, valor_novo: d.novo, decisao: d.decisao, motivo: d.motivo, decidido_por: user.displayName ?? user.userId, decidido_user_id: user.userId,
      })));
      if (erroDecisoes) {
        await supabaseAdmin.from("processamentos_aneel").delete().eq("id", id);
        throw new Error("Não foi possível registrar as decisões. Nada foi salvo; o preenchimento aprovado continua o mesmo.");
      }
    }
    if (registroCriticas) {
      try { await gravarRegistroCriticas(registroCriticas); }
      catch (e) { await supabaseAdmin.from("processamentos_aneel").delete().eq("id", id); throw e; }
    }
    if (entrega) {
      const escolhas = { ...((entrega.escolhas ?? {}) as Record<string, string>), [data.aba]: id };
      const { data: atualizada, error: erroEscolha } = await supabaseAdmin.from("entregas_aneel").update({ escolhas }).eq("id", entrega.id).eq("escolhas", JSON.stringify(entrega.escolhas ?? {})).select("id").maybeSingle();
      if (erroEscolha || !atualizada) {
        await supabaseAdmin.from("processamentos_aneel").delete().eq("id", id);
        throw new Error("A entrega mudou durante o salvamento. Reabra a entrega antes de complementar; nenhum preenchimento anterior foi substituído.");
      }
    }
    return { simulacao: false as const, resumo: resumoComplemento, bloqueio: "", id };
  });

const contextoBlocos = {
  layoutId: z.string().uuid(), entregaId: z.string().uuid(), aba: z.string().max(120), frente: z.number().int().min(0).max(199), distribuidora: z.string().max(200), chaves: z.array(z.string().max(120)).max(10),
};
/** Complemento em blocos: devolve só os endereços das partes aprovadas (sem ler linhas no servidor). */
export const prepararComplementoBlocos = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object(contextoBlocos).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { prepararBlocos } = await import("./complemento-blocos.server");
    return prepararBlocos(data);
  });

const valorCelula = z.union([z.string(), z.number(), z.boolean(), z.null()]);
/** Grava o complemento conferido em blocos; o servidor confere cada parte reescrita e a numeração das novas. */
export const salvarComplementoBlocos = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({
    ...contextoBlocos, nome: z.string().trim().min(1).max(200), arquivos: z.array(z.string().max(300)).max(30), juncao: juncaoSchema, mapa: z.array(itemMapaSchema).max(400),
    anteriorId: z.string().uuid().nullable(), envio: z.object({ id: z.string().uuid(), partes: z.number().int().min(0).max(200) }),
    composicao: z.array(z.discriminatedUnion("tipo", [z.object({ tipo: z.literal("reaproveitada"), indice: z.number().int().min(0) }), z.object({ tipo: z.literal("reescrita"), indice: z.number().int().min(0) }), z.object({ tipo: z.literal("nova") })])).max(400),
    decisoes: z.array(z.object({ chave: z.string().max(2000), coluna: z.string().max(120), aprovado: valorCelula, novo: valorCelula, decisao: z.literal("usar_origem"), motivo: z.string().trim().min(5).max(1000) })).max(500).default([]),
    criticas: criticasEnvioSchema.optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { salvarBlocos } = await import("./complemento-blocos.server");
    const { medirCobertura } = await import("./entregas");
    return salvarBlocos(data, user, medirCobertura);
  });

export const listarProcessamentos = createServerFn({ method: "GET" }).handler(async () => {
  await exigirUsuario();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("processamentos_aneel").select("id,aba,layout_id,distribuidora,nome,arquivos,linhas,criado_por,created_at,entrega_id").is("excluido_em", null).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Não foi possível listar os processamentos.");
  const { filtrarRegistrosAtivos } = await import("./configuracao-administrativa.server");
  return filtrarRegistrosAtivos(data ?? []);
});

/** Prepara endereços temporários para o navegador enviar as linhas em partes compactadas. */
export const prepararEnvioProcessamento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ partes: z.number().int().min(0).max(200) }).parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { urlsEnvio } = await import("./formatacao.server");
    const id = crypto.randomUUID();
    return { id, urls: await urlsEnvio(id, data.partes) };
  });
