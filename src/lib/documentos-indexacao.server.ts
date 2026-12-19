import { generateEmbeddings } from '@lovable.dev/ai-gateway';
import { supabaseAdmin as db } from '@/integrations/supabase/client.server';
import { iniciarIndexacaoSchema, totalBlocosDocumento, trechosDoBloco, type IndexacaoDocumento } from './documentos';
import { conferirArquivoDocumento } from './documentos.server';
const bucket = () => db.storage.from('documentos');
/** Cleanup is bounded and never turns a committed publication into a failed upload. */
async function limparLegados(id: string) {
  try {
    const { error } = await db.rpc('limpar_trechos_legados', { p_documento: id });
    if (error) console.error('Limpeza documental pendente', error.message);
  } catch (e) {
    console.error('Limpeza documental pendente', e instanceof Error ? e.message : 'Falha de conexão');
  }
}
export async function iniciarIndexacao(usuario: string, input: unknown) {
  const d = iniciarIndexacaoSchema.parse(input);
  await conferirArquivoDocumento(usuario, d.arquivoEnviado);
  let esperada: string | null = null;
  if (d.id) {
    const { data, error } = await db.from('documentos').select('updated_at').eq('id', d.id).single();
    if (error || !data) throw new Error('Documento não encontrado.');
    esperada = data.updated_at;
  }
  const { hashes, caracteres, ...meta } = d;
  const { data, error } = await db.from('documento_indexacoes').insert({ usuario_id: usuario, documento_id: d.id ?? crypto.randomUUID(), substitui: !!d.id, esperada, meta, partes: hashes, caracteres, total: totalBlocosDocumento(caracteres) }).select('id').single();
  if (error || !data) throw new Error('Não foi possível preparar a indexação.');
  return { id: data.id };
}
async function ler(usuario: string, id: string) {
  const { data, error } = await db.from('documento_indexacoes').select('*').eq('id', id).eq('usuario_id', usuario).single();
  if (error || !data) throw new Error('Indexação indisponível para este usuário.');
  return data;
}
function caminho(usuario: string, id: string, bloco: number) { return `indexacoes/${usuario}/${id}/${bloco}.json`; }
export async function assinarBloco(usuario: string, id: string, bloco: number) {
  const j = await ler(usuario, id);
  if (j.status !== 'preparado' || bloco >= j.total) throw new Error('Indexação não aceita novos envios.');
  const { data, error } = await bucket().createSignedUploadUrl(caminho(usuario, id, bloco));
  if (error || !data) throw new Error('Não foi possível autorizar o bloco privado.');
  return { url: data.signedUrl };
}
async function textoBloco(usuario: string, id: string, bloco: number, hash: string) {
  const { data, error } = await bucket().download(caminho(usuario, id, bloco));
  if (error || !data || data.size > 1_100_000) throw new Error('Bloco privado ausente ou inválido. Reenvie o arquivo.');
  const bytes = await data.arrayBuffer();
  const calculado = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
  if (calculado !== hash) throw new Error('O bloco enviado diverge do texto original.');
  const texto: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof texto !== 'string') throw new Error('Bloco de texto inválido.');
  return texto;
}
export async function listarIndexacoes(usuario: string): Promise<IndexacaoDocumento[]> {
  const { data, error } = await db.from('documento_indexacoes').select('id,meta,concluido,total,status,erro').eq('usuario_id', usuario).neq('status', 'concluido').order('created_at', { ascending: false }).limit(20);
  if (error) throw new Error('Não foi possível consultar o andamento.');
  return (data ?? []).map(j => ({ id: j.id, nome: typeof j.meta === 'object' && j.meta && !Array.isArray(j.meta) ? String(j.meta['nome'] ?? 'Documento') : 'Documento', concluido: j.concluido, total: j.total, status: j.status, erro: j.erro }));
}
export async function retomarIndexacao(usuario: string, id: string) {
  const j = await ler(usuario, id);
  if (j.status === 'executando' && (!j.lease_em || Date.now() - new Date(j.lease_em).getTime() < 600_000)) throw new Error('Há um bloco em execução. Aguarde 10 minutos antes de retomar um pedido cuja resposta se perdeu; ele pode ter sido cobrado.');
  if (j.status === 'pausado' || j.status === 'executando') {
    const { error } = await db.from('documento_indexacoes').update({ status: 'preparado', erro: null, lease: null, lease_em: null }).eq('id', id).eq('status', j.status);
    if (error) throw new Error('Não foi possível retomar.');
  }
  return { ok: true };
}
export async function executarBloco(usuario: string, id: string) {
  const j = await ler(usuario, id);
  if (j.status === 'concluido') {
    await limparLegados(j.documento_id);
    return { id: j.documento_id, concluido: j.total, total: j.total, pronto: true };
  }
  if (j.status !== 'preparado') throw new Error(j.erro ?? 'Indexação pausada ou em execução; não repetimos chamadas automaticamente.');
  const hashes = j.partes;
  if (!Array.isArray(hashes)) throw new Error('Manifesto inválido.');
  if (j.concluido === j.total) {
    let texto = '';
    if (j.caracteres <= 300_000) {
      for (let i = 0; i < j.total; i++) texto += (await textoBloco(usuario, id, i, String(hashes[i]))).slice(0, 90_000);
    }
    const { data, error } = await db.rpc('publicar_documento_indexado', { p_id: id, p_usuario: usuario, p_texto: texto });
    if (error || !data) {
      const mensagem = error?.message ?? 'Não foi possível publicar. A versão anterior foi preservada.';
      await db.from('documento_indexacoes').update({ status: 'pausado', erro: mensagem }).eq('id', id).eq('status', 'preparado');
      throw new Error(mensagem);
    }
    await limparLegados(data);
    return { id: data, concluido: j.total, total: j.total, pronto: true };
  }
  const lease = crypto.randomUUID();
  const { data: lock, error } = await db.from('documento_indexacoes').update({ status: 'executando', lease, lease_em: new Date().toISOString() }).eq('id', id).eq('status', 'preparado').eq('concluido', j.concluido).select('id').maybeSingle();
  if (error || !lock) throw new Error('Outro pedido já está executando este bloco.');
  try {
    const texto = await textoBloco(usuario, id, j.concluido, String(hashes[j.concluido]));
    const trechos = trechosDoBloco(texto, j.caracteres, j.concluido);
    const resposta = await generateEmbeddings({ model: 'google/gemini-embedding-2', input: trechos });
    const vetores = [...resposta.data].sort((a, b) => a.index - b.index);
    if (vetores.length !== trechos.length || vetores.some((v, i) => v.index !== i || typeof v.embedding === 'string' || v.embedding.length !== 3072 || v.embedding.some(n => !Number.isFinite(n)))) throw new Error('A IA devolveu vetores incompletos.');
    const { data: ok, error: falha } = await db.rpc('confirmar_bloco_documento', { p_id: id, p_lease: lease, p_bloco: j.concluido, p_trechos: trechos.map((conteudo, i) => ({ conteudo, embedding: JSON.stringify(vetores[i]!.embedding) })) });
    if (falha || !ok) throw new Error('Não foi possível registrar o bloco. Não repetimos a IA automaticamente.');
    return { id: j.documento_id, concluido: j.concluido + 1, total: j.total, pronto: false };
  } catch (e) {
    const mensagem = 'Indexação pausada. A versão anterior está intacta. Confira créditos/permissões e a conexão antes de retomar; o último pedido pode ter sido cobrado.';
    console.error('Falha no bloco documental', e instanceof Error ? e.message : 'erro');
    await db.from('documento_indexacoes').update({ status: 'pausado', erro: mensagem, lease: null, lease_em: null }).eq('id', id).eq('lease', lease);
    throw new Error(mensagem);
  }
}

/** Compatibility-only inline text is capped; all new UI uploads use one bounded RPC per block. */
export async function publicarTextoLegado(usuario: string, meta: Record<string, unknown>, texto: string, id?: string) {
  if (!texto.trim() || texto.length > 5_000_000) throw new Error('Use o envio privado em blocos para este texto.');
  let esperada: string | null = null;
  if (id) {
    const { data, error } = await db.from('documentos').select('updated_at').eq('id', id).single();
    if (error || !data) throw new Error('Documento não encontrado.');
    esperada = data.updated_at;
  }
  const partes: string[] = [];
  const total = totalBlocosDocumento(texto.length);
  const jobId = crypto.randomUUID();
  for (let i = 0; i < total; i++) {
    const bytes = new TextEncoder().encode(JSON.stringify(texto.slice(i * 90_000, (i + 1) * 90_000 + 200)));
    partes.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join(''));
    const { error } = await bucket().upload(caminho(usuario, jobId, i), bytes, { contentType: 'application/json' });
    if (error) throw new Error('Falha ao guardar o texto privado. A versão atual está intacta.');
  }
  const { error } = await db.from('documento_indexacoes').insert({ id: jobId, usuario_id: usuario, documento_id: id ?? crypto.randomUUID(), substitui: !!id, esperada, meta: JSON.parse(JSON.stringify(meta)), partes, caracteres: texto.length, total });
  if (error) throw new Error('Não foi possível preparar o texto.');
  for (let i = 0; i <= total; i++) {
    const r = await executarBloco(usuario, jobId);
    if (r.pronto) return { id: r.id };
  }
  throw new Error('Indexação incompleta. Retome pela tela de documentos.');
}
