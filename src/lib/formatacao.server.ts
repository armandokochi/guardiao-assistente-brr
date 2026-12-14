import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "planilhas";

export async function guardar(path: string, bytes: Uint8Array, tipo: string) {
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: tipo, upsert: true });
  if (error) throw new Error(`Falha ao guardar o arquivo: ${error.message}`);
  return path;
}

export async function ler(path: string) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("Arquivo indisponível.");
  return data.text();
}

export async function link(path: string) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error) throw new Error("Arquivo indisponível.");
  return data.signedUrl;
}

export async function lerFrentesModelo(path: string, estrutura: import("./layout-aneel").AbaLayout[]) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path);
  if (error || !data || data.size > 25_000_000) throw new Error("Não foi possível verificar as frentes do modelo.");
  const XLSX = await import("xlsx");
  const { frentesLayout, lerEstrutura } = await import("./layout-aneel");
  const wb = XLSX.read(await data.arrayBuffer(), { type: "array", cellStyles: true });
  const atual = lerEstrutura(wb.SheetNames.map((aba) => ({ aba, linhas: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba]!, { header: 1, defval: null, range: 0 }).slice(0, 12) })));
  return frentesLayout(wb, atual.filter((a) => estrutura.some((s) => s.aba === a.aba)));
}

/** Recupera JSON sem executar conteúdo; compartilhado com a validação de propostas. */
export { extrairJsonTolerante as extrairJson } from "./validacao-proposta-ia";

async function baixarBytes(path: string) {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("Arquivo indisponível.");
  return new Uint8Array(await data.arrayBuffer());
}
/** Lê linhas salvas em qualquer formato: JSON antigo, manifesto de partes ou parte compactada. */
export async function lerLinhas(path: string) {
  const { lerProcessamentoSalvo } = await import("./processamento-compacto");
  return lerProcessamentoSalvo(await baixarBytes(path), baixarBytes);
}
/** Grava linhas em partes compactadas + manifesto; devolve o caminho do manifesto (dados_path). */
export async function guardarLinhas(prefixo: string, linhas: import("./processamento-compacto").LinhaSalva[], extra: Record<string, unknown> = {}) {
  const { partesCompactadas } = await import("./processamento-compacto");
  const partes: string[] = [];
  const blocos = partesCompactadas(linhas);
  for (let i = 0; i < blocos.length; i++) partes.push(await guardar(`${prefixo}/parte-${i + 1}.json.gz`, blocos[i]!, "application/gzip"));
  return guardar(`${prefixo}.manifest.json`, new TextEncoder().encode(JSON.stringify({ ...extra, formato: "partes-v1", linhas: linhas.length, partes })), "application/json");
}
/** Endereços temporários para o navegador enviar as partes de um novo processamento. */
export async function urlsEnvio(id: string, partes: number) {
  const urls: string[] = [];
  for (let i = 1; i <= partes; i++) {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUploadUrl(`envios/${id}/parte-${i}.json.gz`);
    if (error || !data) throw new Error("Não foi possível preparar o envio das linhas.");
    urls.push(data.signedUrl);
  }
  return urls;
}
/** Lê as partes enviadas pelo navegador e as remove depois. */
export async function lerEnvio(id: string, partes: number, manter = false) {
  const { lerParte } = await import("./processamento-compacto");
  const linhas: import("./processamento-compacto").LinhaSalva[] = [];
  const caminhos = Array.from({ length: partes }, (_, i) => `envios/${id}/parte-${i + 1}.json.gz`);
  for (const p of caminhos) for (const l of lerParte(await baixarBytes(p))) linhas.push(l);
  if (!manter) await supabaseAdmin.storage.from(BUCKET).remove(caminhos);
  return linhas;
}
/** Remove partes enviadas que não serão salvas. */
export async function descartarEnvio(id: string, partes: number) {
  await supabaseAdmin.storage.from(BUCKET).remove(Array.from({ length: partes }, (_, i) => `envios/${id}/parte-${i + 1}.json.gz`));
}
/** Para downloads no navegador: endereços das partes quando o caminho é um manifesto. */
export async function linksLinhas(path: string): Promise<{ url: string; partes?: string[] }> {
  if (!path.endsWith(".manifest.json")) return { url: await link(path) };
  const m = JSON.parse(new TextDecoder().decode(await baixarBytes(path))) as { partes: string[] };
  return { url: await link(path), partes: await Promise.all(m.partes.map(link)) };
}
/** Lê só o manifesto (contagem de linhas) e a primeira linha da primeira parte; null para JSON antigo. */
export async function lerManifesto(path: string): Promise<{ linhas: number; primeira?: Record<string, unknown> } | null> {
  if (!path.endsWith(".manifest.json")) return null;
  const m = JSON.parse(new TextDecoder().decode(await baixarBytes(path))) as { linhas: number; partes: string[] };
  if (!m.partes[0]) return { linhas: m.linhas };
  const { strFromU8, gunzipSync } = await import("fflate");
  const p = JSON.parse(strFromU8(gunzipSync(await baixarBytes(m.partes[0])))) as { colunas: string[] };
  return { linhas: m.linhas, primeira: Object.fromEntries(p.colunas.map((c) => [c, null])) };
}
