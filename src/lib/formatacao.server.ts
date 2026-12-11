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

/** Extrai o primeiro objeto JSON de um texto da IA. */
export function extrairJson(texto: string): unknown {
  const ini = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) throw new Error("A IA não devolveu um mapeamento legível.");
  return JSON.parse(texto.slice(ini, fim + 1));
}
