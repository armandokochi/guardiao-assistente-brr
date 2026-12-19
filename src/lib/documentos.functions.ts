import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buscaSchema, documentoSchema, envioDocumentoSchema, type Busca, type DocumentoResumo } from "./documentos";

async function exigirUsuario() {
  const { getSessionUser } = await import("./auth.server");
  const user = await getSessionUser();
  if (!user) throw new Error("Acesso restrito à equipe interna.");
  return user;
}

const idSchema = z.object({ id: z.string().uuid() });

export const listarDocumentos = createServerFn({ method: "GET" }).handler(async (): Promise<DocumentoResumo[]> => {
  const { lerDocumentosPadrao } = await import('./documentos-padrao.server');
  return lerDocumentosPadrao();
});

export const obterDocumento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => idSchema.parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { linkArquivo } = await import("./documentos.server");
    const { data: doc } = await supabaseAdmin.from("documentos").select("texto,arquivo_path").eq("id", data.id).single();
    if (!doc) throw new Error("Documento não encontrado.");
    const { data: buscas } = await supabaseAdmin.from("documento_buscas").select("*").eq("documento_id", data.id).order("created_at", { ascending: false }).limit(10);
    const { data: versoes } = await supabaseAdmin.from("documento_versoes").select("id,versao,data_publicacao,url_origem,substituido_por,created_at").eq("documento_id", data.id).order("created_at", { ascending: false });
    return {
      texto: doc.texto,
      link: doc.arquivo_path ? await linkArquivo(doc.arquivo_path) : null,
      buscas: (buscas ?? []) as unknown as Busca[],
      versoes: versoes ?? [],
    };
  });

export const prepararEnvioDocumento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => envioDocumentoSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { prepararArquivoDocumento } = await import("./documentos.server");
    return prepararArquivoDocumento(user.userId, data);
  });

export const salvarDocumento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => documentoSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { conferirArquivoDocumento, guardarArquivo, indexarDocumento } = await import("./documentos.server");
    if (data.arquivo && data.arquivoEnviado) throw new Error("Informe apenas um arquivo.");
    const enviadoPath = data.arquivoEnviado ? await conferirArquivoDocumento(user.userId, data.arquivoEnviado) : null;
    const meta = { nome: data.nome, tipo: data.tipo, orgao: data.orgao, versao: data.versao, data_publicacao: data.data_publicacao, url_origem: data.url_origem, updated_at: new Date().toISOString() };
    let id = data.id;
    if (id) {
      const { error } = await supabaseAdmin.from("documentos").update(meta).eq("id", id);
      if (error) throw new Error("Falha ao atualizar o documento.");
    } else {
      if (!data.texto?.trim()) throw new Error("O documento não tem texto legível.");
      const { data: novo, error } = await supabaseAdmin.from("documentos").insert({ ...meta, criado_por: user.displayName ?? user.userId }).select("id").single();
      if (error || !novo) throw new Error("Falha ao salvar o documento.");
      id = novo.id;
    }
    if (data.texto !== undefined) {
      await supabaseAdmin.from("documentos").update({ texto: data.texto, caracteres: data.texto.length }).eq("id", id);
      await indexarDocumento(id, data.texto);
    }
    if (data.arquivo) {
      const path = await guardarArquivo(id, data.arquivo);
      await supabaseAdmin.from("documentos").update({ arquivo_path: path, arquivo_nome: data.arquivo.nome }).eq("id", id);
    }
    if (enviadoPath && data.arquivoEnviado) {
      const { error } = await supabaseAdmin.from("documentos").update({ arquivo_path: enviadoPath, arquivo_nome: data.arquivoEnviado.nome }).eq("id", id);
      if (error) throw new Error("Falha ao associar o arquivo ao documento.");
    }
    return { id };
  });

export const excluirDocumento = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => idSchema.parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("documentos").delete().eq("id", data.id);
    if (error) throw new Error("Falha ao excluir.");
    return { ok: true };
  });

export const buscarVersaoOficial = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => buscaSchema.parse(d))
  .handler(async ({ data }) => {
    await exigirUsuario();
    const { buscarVersao } = await import("./documentos.server");
    return buscarVersao(data.id, data.sites);
  });

export const decidirSubstituicao = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ buscaId: z.string().uuid(), aceitar: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { decidirBusca } = await import("./documentos.server");
    await decidirBusca(data.buscaId, data.aceitar, user.displayName ?? user.userId);
    return { ok: true };
  });
