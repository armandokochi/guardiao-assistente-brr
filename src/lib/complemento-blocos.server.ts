import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import { estruturaSchema } from "./layout-aneel";
import { camposGerados, type DecisaoComplemento, type ItemMapa, type Juncao, itemMapaSchema } from "./formatacao";
import { conferirParteReescrita, somarCobertura, type ItemComposicao, type LinhaBloco } from "./complemento-blocos";
import { fatiasParte, type Manifesto } from "./processamento-compacto";

const BUCKET = "planilhas";
type Usuario = { userId: string; displayName?: string | null };

async function baixar(path: string) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("Uma parte do processamento aprovado está indisponível.");
  return new Uint8Array(await data.arrayBuffer());
}
const fatias = fatiasParte;
const lerParte = (bytes: Uint8Array) => { const out: LinhaBloco[] = []; for (const f of fatias(bytes)) out.push(...(f as LinhaBloco[])); return out; };

async function lerManifestoCompleto(path: string): Promise<Manifesto & { maior?: Record<string, Record<string, number>> }> {
  if (!path.endsWith(".manifest.json")) throw new Error("O processamento aprovado usa o formato antigo; use a conferência completa.");
  const m = JSON.parse(new TextDecoder().decode(await baixar(path)));
  if (m?.formato !== "partes-v1" || !Array.isArray(m.partes)) throw new Error("Manifesto do processamento aprovado em formato desconhecido.");
  return m;
}

type Contexto = { layoutId: string; entregaId: string; aba: string; frente: number; distribuidora: string; chaves: string[] };
/** Resolve layout, frente, entrega e processamento anterior (o escolhido na entrega ou o último), como na conferência completa. */
async function resolver(d: Contexto) {
  const { exigirAbaHabilitada } = await import("./configuracao-administrativa.server"); await exigirAbaHabilitada(d.layoutId, d.aba, d.entregaId);
  const { lerFrentesModelo } = await import("./formatacao.server");
  const { data: l } = await supabaseAdmin.from("layouts_aneel").select("estrutura,arquivo_path,quadros_fixos").eq("id", d.layoutId).maybeSingle();
  const estrutura = estruturaSchema.parse(l?.estrutura ?? []);
  let destino = estrutura.find((a) => a.aba === d.aba);
  if (!destino || !l?.arquivo_path) throw new Error("O arquivo de layout original não está disponível.");
  const regioes = (await lerFrentesModelo(l.arquivo_path, estrutura))[d.aba] ?? [];
  const nomesFrentes = regioes.length ? regioes.map((f) => f.nome) : ["Principal"];
  const frente = nomesFrentes[d.frente];
  if (!frente) throw new Error("A frente não pertence ao modelo.");
  if (regioes[d.frente]) destino = { ...destino, colunas: regioes[d.frente]!.colunas };
  if (d.chaves.some((c) => !destino.colunas.some((col) => col.codigo === c))) throw new Error("Chave de complementação não pertence à aba Aneel.");
  const fixa = l.quadros_fixos.includes(d.aba);
  const { data: entrega } = await supabaseAdmin.from("entregas_aneel").select("id,layout_id,distribuidora,abas,escolhas").eq("id", d.entregaId).single();
  if (!entrega || entrega.layout_id !== d.layoutId || entrega.distribuidora !== d.distribuidora) throw new Error("A entrega precisa usar a mesma distribuidora, aba e versão de layout.");
  const escolhas = (entrega.escolhas ?? {}) as Record<string, string>;
  let consulta = supabaseAdmin.from("processamentos_aneel").select("id,dados_path,chaves_por_frente,arquivos,mapeamento,cobertura,linhas").is("excluido_em", null).eq("entrega_id", entrega.id).eq("aba", d.aba);
  if (escolhas[d.aba]) consulta = consulta.eq("id", escolhas[d.aba]!);
  const { data: anterior, error } = await consulta.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error("Não foi possível recuperar o preenchimento anterior.");
  const config = z.record(z.array(z.string())).safeParse(anterior?.chaves_por_frente);
  const chaveAnterior = config.success ? config.data[frente] : undefined;
  if (chaveAnterior?.length && JSON.stringify(chaveAnterior) !== JSON.stringify(d.chaves)) throw new Error("Use as mesmas chaves de complementação desta frente no preenchimento aprovado anterior.");
  return { destino, regioes, nomesFrentes, frente, fixa, entrega, anterior, chavesPorFrente: { ...(config.success ? config.data : {}), [frente]: d.chaves } };
}

/** Prepara a conferência em blocos: endereços temporários de cada parte aprovada; não lê nenhuma linha. */
export async function prepararBlocos(d: Contexto) {
  const r = await resolver(d);
  if (r.fixa) return { usar: false as const };
  if (!r.anterior) return { usar: true as const, anteriorId: null, frente: r.frente, frentePadrao: r.nomesFrentes[0]!, linhas: 0, urls: [] as string[] };
  if (!r.anterior.dados_path?.endsWith(".manifest.json") || !d.chaves.length) return { usar: false as const };
  const { link } = await import("./formatacao.server");
  const m = await lerManifestoCompleto(r.anterior.dados_path);
  const urls: string[] = [];
  for (const p of m.partes) urls.push(await link(p));
  return { usar: true as const, anteriorId: r.anterior.id, frente: r.frente, frentePadrao: r.nomesFrentes[0]!, linhas: m.linhas, urls };
}

export type DadosBlocos = Contexto & {
  nome: string; arquivos: string[]; juncao: Juncao; mapa: ItemMapa[]; anteriorId: string | null;
  envio: { id: string; partes: number }; composicao: ItemComposicao[]; decisoes: DecisaoComplemento[];
  criticas?: import("./criticas-formatacao").CriticasEnvio | undefined;
};

/**
 * Grava o complemento em blocos: partes aprovadas sem mudança são reaproveitadas pelo caminho (nunca copiadas
 * nem removidas), partes reescritas são conferidas uma a uma contra a aprovada e as novas têm numeração
 * conferida a partir do maior aprovado + 1. O processamento anterior não é alterado.
 */
export async function salvarBlocos(d: DadosBlocos, user: Usuario, medirCobertura: typeof import("./entregas").medirCobertura) {
  const r = await resolver(d);
  if (r.fixa || (r.anterior?.id ?? null) !== d.anteriorId || (r.anterior && !r.anterior.dados_path)) throw new Error("A entrega mudou durante a conferência. Refaça a conferência; nenhum preenchimento anterior foi substituído.");
  const m: Manifesto & { maior?: Record<string, Record<string, number>> } = r.anterior ? await lerManifestoCompleto(r.anterior.dados_path!) : { formato: "partes-v1", linhas: 0, partes: [], maior: {} };
  const gerados = camposGerados(d.mapa);
  // Composição: cada parte aprovada aparece uma vez, em ordem; as novas vêm depois.
  const aprovadas = d.composicao.filter((c) => c.tipo !== "nova");
  if (aprovadas.length !== m.partes.length || aprovadas.some((c, i) => "indice" in c && c.indice !== i) || d.composicao.slice(0, m.partes.length).some((c) => c.tipo === "nova")) throw new Error("A composição do complemento não corresponde às partes aprovadas.");
  const enviadas = d.composicao.filter((c) => c.tipo !== "reaproveitada").length;
  if (enviadas !== d.envio.partes) throw new Error("A quantidade de partes enviadas não confere.");
  const { configAbaLayout } = await import("./criticas-config.server");
  const cfg = await configAbaLayout(d.layoutId, d.aba, r.destino.colunas.map((c) => c.codigo));
  const colunasFrentes = Object.fromEntries(r.regioes.map((f) => [f.nome, f.colunas]));
  const medir = (linhas: LinhaBloco[]) => medirCobertura(r.destino, linhas, r.nomesFrentes, colunasFrentes, cfg.vaziosEsperados);
  const base = (r.anterior?.cobertura ?? null) as ReturnType<typeof medir> | null;
  const usarDelta = !r.anterior || !!base && typeof base.linhas === "number" && base.linhas === m.linhas && base.vaziosChave === medir([]).vaziosChave;
  let cobertura = r.anterior && usarDelta ? base! : medir([]);
  // Maior número gerado aprovado: do manifesto ou lendo as partes uma a uma (memória limitada a uma parte).
  const maior: Record<string, number> = Object.fromEntries(gerados.map((c) => [c, r.anterior ? m.maior?.[r.frente]?.[c] ?? NaN : 0]));
  const precisaLer = !usarDelta || gerados.some((c) => !Number.isFinite(maior[c]));
  if (precisaLer) {
    for (const c of gerados) maior[c] = 0;
    for (const p of m.partes) {
      for (const linhas of fatias(await baixar(p))) {
      for (const l of linhas) if ((l["__frente"] ?? r.nomesFrentes[0]) === r.frente) for (const c of gerados) { const n = Number(l[c]); if (Number.isFinite(n) && l[c] != null && String(l[c]).trim() !== "") maior[c] = Math.max(maior[c]!, n); }
      if (!usarDelta) cobertura = somarCobertura(cobertura, medir(linhas));
      }
    }
  }
  const caminho = (n: number) => `envios/${d.envio.id}/parte-${n}.json.gz`;
  const partes: string[] = []; const decididos: DecisaoComplemento[] = [];
  let enviada = 0, linhasNovas = 0; const proximo = { ...maior };
  const novaFinal = `processamentos/${d.envio.id}`;
  const mover: [string, string][] = [];
  for (const [pos, c] of d.composicao.entries()) {
    if (c.tipo === "reaproveitada") { partes.push(m.partes[c.indice]!); continue; }
    enviada++;
    const bytesEnvio = await baixar(caminho(enviada));
    if (c.tipo === "reescrita") {
      const linhas = lerParte(bytesEnvio);
      const antigas = lerParte(await baixar(m.partes[c.indice]!));
      const conf = conferirParteReescrita(antigas, linhas, d.chaves, r.frente, r.nomesFrentes[0]!, gerados, d.decisoes);
      if (conf.erro) throw new Error(`${conf.erro} Nada foi salvo; o preenchimento aprovado continua o mesmo.`);
      decididos.push(...conf.decididos);
      if (usarDelta) cobertura = somarCobertura(somarCobertura(cobertura, medir(antigas), -1), medir(linhas));
    } else {
      for (const linhas of fatias(bytesEnvio)) {
        for (const l of linhas) {
          if (l["__frente"] !== r.frente) throw new Error("Uma linha nova não pertence à frente selecionada. Nada foi salvo.");
          for (const g of gerados) { if (Number(l[g]) !== ++proximo[g]!) throw new Error(`Numeração de ${g} das linhas novas não continua do maior aprovado + 1 (esperado ${proximo[g]}). Nada foi salvo.`); }
        }
        linhasNovas += linhas.length;
        cobertura = somarCobertura(cobertura, medir(linhas));
      }
    }
    mover.push([caminho(enviada), `${novaFinal}/parte-${pos + 1}.json.gz`]);
    partes.push(`${novaFinal}/parte-${pos + 1}.json.gz`);
  }
  const decidiu = new Set(decididos.map((x) => JSON.stringify([x.chave, x.coluna])));
  const desatualizadas = d.decisoes.filter((x) => !decidiu.has(JSON.stringify([x.chave, x.coluna]))).length;
  if (desatualizadas) throw new Error(`${desatualizadas} decisão(ões) não corresponde(m) mais aos valores atuais. Refaça a conferência antes de salvar.`);
  for (const [de, para] of mover) { const { error } = await supabaseAdmin.storage.from(BUCKET).move(de, para); if (error) throw new Error("Não foi possível gravar as partes do complemento. Nada foi salvo; o preenchimento aprovado continua o mesmo."); }
  const total = m.linhas + linhasNovas;
  const { guardar } = await import("./formatacao.server");
  const manifesto = { formato: "partes-v1", linhas: total, partes, maior: { ...(m.maior ?? {}), [r.frente]: proximo }, reaproveitadas: d.composicao.filter((c) => c.tipo === "reaproveitada").length, anterior: r.anterior?.id ?? null };
  const path = await guardar(`${novaFinal}.manifest.json`, new TextEncoder().encode(JSON.stringify(manifesto)), "application/json");
  let mapa = d.mapa;
  const mapaAnterior = z.array(itemMapaSchema).safeParse(r.anterior?.mapeamento);
  if (mapaAnterior.success) mapa = d.mapa.map((x) => { const antigo = mapaAnterior.data.find((a) => a.codigo === x.codigo); return !x.origem && !x.calculo && antigo && (antigo.origem || antigo.calculo) ? { ...antigo, justificativa: `Preenchimento herdado de ${r.anterior!.id} (${r.anterior!.dados_path}). ${antigo.justificativa ?? ""}`.slice(0, 1000) } : x; });
  const id = d.envio.id;
  const { prepararRegistroCriticas, gravarRegistroCriticas } = await import("./criticas-formatacao.server");
  // Primeiro grupo: as linhas novas são gravadas na ordem enviada; nos seguintes, só a chave localiza a linha.
  const registroCriticas = await prepararRegistroCriticas({ id, anteriorId: r.anterior?.id ?? null, frente: r.frente, chaves: d.chaves, identidade: !r.anterior, criticas: d.criticas, autor: user.displayName ?? user.userId });
  const { error } = await supabaseAdmin.from("processamentos_aneel").insert({
    id, layout_id: d.layoutId, aba: d.aba, distribuidora: d.distribuidora, nome: d.nome, arquivos: [...new Set([...(r.anterior?.arquivos ?? []), ...d.arquivos])],
    juncao: d.juncao, mapeamento: mapa, linhas: total, dados_path: path, entrega_id: d.entregaId, criado_por: user.displayName ?? user.userId, processamento_anterior_id: r.anterior?.id ?? null,
    cobertura, chaves_complementacao: d.chaves, chaves_por_frente: r.chavesPorFrente,
  });
  if (error) throw new Error("Falha ao salvar o processamento.");
  if (decididos.length) {
    const { error: e2 } = await supabaseAdmin.from("complemento_decisoes").insert(decididos.map((x) => ({
      processamento_id: id, processamento_anterior_id: r.anterior!.id, aba: d.aba, frente: r.frente, colunas_chave: d.chaves, chave: x.chave, coluna: x.coluna,
      valor_aprovado: x.aprovado, valor_novo: x.novo, decisao: x.decisao, motivo: x.motivo, decidido_por: user.displayName ?? user.userId, decidido_user_id: user.userId,
    })));
    if (e2) { await supabaseAdmin.from("processamentos_aneel").delete().eq("id", id); throw new Error("Não foi possível registrar as decisões. Nada foi salvo; o preenchimento aprovado continua o mesmo."); }
  }
  if (registroCriticas) {
    try { await gravarRegistroCriticas(registroCriticas); }
    catch (e) { await supabaseAdmin.from("processamentos_aneel").delete().eq("id", id); throw e; }
  }
  const escolhas = { ...((r.entrega.escolhas ?? {}) as Record<string, string>), [d.aba]: id };
  const { data: atualizada, error: e3 } = await supabaseAdmin.from("entregas_aneel").update({ escolhas }).eq("id", r.entrega.id).eq("escolhas", JSON.stringify(r.entrega.escolhas ?? {})).select("id").maybeSingle();
  if (e3 || !atualizada) { await supabaseAdmin.from("processamentos_aneel").delete().eq("id", id); throw new Error("A entrega mudou durante o salvamento. Reabra a entrega antes de complementar; nenhum preenchimento anterior foi substituído."); }
  return { id, linhas: total, adicionadas: linhasNovas, reaproveitadas: manifesto.reaproveitadas, decididos: decididos.length };
}
