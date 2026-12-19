import { z } from "zod";
import { referenciaDominioSchema, salvarReferenciaSchema } from "./dominios";
import { assinarParteSchema, confirmarParteSchema, caminhoParteDominio, hashDominio, hashMetaDominio, MAX_BYTES_PARTE_DOMINIO, parteDominioSchema, validarLinhasParte, validarMetaReferencia } from "./dominios-partes";

async function acesso() {
  const { exigirEquipe } = await import("./configuracao-de-para.server");
  const user = await exigirEquipe();
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  return { db, user };
}
function conferirAutor(prefixo: string, userId: string) {
  if (!prefixo.startsWith(`dominios-partes/${userId}/`)) throw new Error("Envio de tabela não autorizado para este usuário.");
}
export async function iniciarEnvioReferencia() {
  const { user } = await acesso();
  return { prefixo: `dominios-partes/${user.userId}/${crypto.randomUUID()}` };
}
export async function assinarParteReferencia(input: z.infer<typeof assinarParteSchema>) {
  const { db, user } = await acesso();
  conferirAutor(input.prefixo, user.userId);
  const r = await db.storage.from("documentos").createSignedUploadUrl(caminhoParteDominio(input.prefixo, input.indice));
  if (r.error || !r.data?.signedUrl) throw new Error("Não foi possível autorizar o envio privado da parte da tabela.");
  return { url: r.data.signedUrl };
}
export async function confirmarParteReferencia(input: z.infer<typeof confirmarParteSchema>) {
  const { db, user } = await acesso();
  conferirAutor(input.prefixo, user.userId);
  const bucket = db.storage.from("documentos");
  const r = await bucket.download(caminhoParteDominio(input.prefixo, input.indice));
  if (r.error || !r.data || r.data.size > MAX_BYTES_PARTE_DOMINIO) throw new Error("Parte da tabela ausente, incompleta ou acima de 2 MB.");
  const bytes = new Uint8Array(await r.data.arrayBuffer());
  if (await hashDominio(bytes) !== input.hash) throw new Error("Parte da tabela alterada ou incompleta.");
  const linhas = parteDominioSchema.parse(JSON.parse(new TextDecoder().decode(bytes)));
  if (linhas.length !== input.linhas) throw new Error("Contagem da parte da tabela divergente.");
  validarLinhasParte(linhas, input.indice, input.modelo, input.meta);
  const metaHash = await hashMetaDominio(input.modelo, input.meta);
  // Only the server can write receipts: upload signatures always target /dados/.
  const receipt = `${input.prefixo}/recibos/${metaHash}-${input.indice}-${input.hash}-${input.linhas}.json`;
  const salvo = await bucket.upload(receipt, "{}", { contentType: "application/json", upsert: true });
  if (salvo.error) throw new Error("Não foi possível confirmar a integridade da parte da tabela.");
  return { confirmado: true };
}
export async function salvarReferenciaDominio(input: z.infer<typeof salvarReferenciaSchema>) {
  const { db, user } = await acesso();
  conferirAutor(input.referencia.prefixo, user.userId);
  validarMetaReferencia(input.referencia.modelo, input);
  const metaHash = await hashMetaDominio(input.referencia.modelo, input);
  const r = await db.storage.from("documentos").list(`${input.referencia.prefixo}/recibos`, { limit: 1000 });
  if (r.error || !r.data) throw new Error("Não foi possível conferir as partes da tabela. Nenhuma versão foi salva.");
  const recibos = new Set(r.data.map(p => p.name));
  if (input.referencia.partes.some((p, i) => !recibos.has(`${metaHash}-${i}-${p.hash}-${p.linhas}.json`))) throw new Error("Envio incompleto da tabela. Nenhuma versão foi salva.");
  const salvo = await db.rpc("salvar_tabela_dominio_referencia", {
    p_id: input.id ?? null!, p_esperada: input.versaoAnterior, p_nome: input.nome, p_descricao: input.descricao,
    p_chaves: input.colunasChave, p_resultados: input.colunasResultado, p_referencia: input.referencia,
    p_autor: user.displayName || user.email || user.userId, p_motivo: input.motivo,
  });
  if (salvo.error || !salvo.data) throw new Error(/outra pessoa/.test(salvo.error?.message ?? "") ? "A tabela foi alterada por outra pessoa. Recarregue antes de salvar." : salvo.error?.code === "23505" ? "Já existe uma tabela com esse nome." : "Não foi possível salvar a tabela e seu histórico.");
  const { lerTabelaDominio } = await import("./dominios.server");
  return lerTabelaDominio(salvo.data);
}
export async function linksReferenciaDominio(id: string, versao: number) {
  const { db } = await acesso();
  const r = await db.from("tabelas_dominio").select("versao,referencia_partes").eq("id", id).single();
  if (r.error || !r.data || r.data.versao !== versao) throw new Error("A versão da tabela mudou. Selecione a base novamente.");
  const referencia = referenciaDominioSchema.parse(r.data.referencia_partes);
  const links = await db.storage.from("documentos").createSignedUrls(referencia.partes.map((_, i) => caminhoParteDominio(referencia.prefixo, i)), 600);
  if (links.error || !links.data || links.data.some(l => !l.signedUrl)) throw new Error("Não foi possível autorizar a leitura das partes privadas da tabela.");
  return { referencia, urls: links.data.map(l => l.signedUrl!) };
}