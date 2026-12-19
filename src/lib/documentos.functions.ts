import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { buscaSchema, iniciarIndexacaoSchema, documentoSchema, envioDocumentoSchema, type Busca, type DocumentoResumo } from "./documentos";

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
    let amostra = doc.texto.slice(0, 100_000);
    if (!amostra) {
      const { data: trechos, error } = await supabaseAdmin.from("documento_trechos").select("conteudo").eq("documento_id", data.id).order("ordem").limit(50);
      if (error) throw new Error("Não foi possível carregar a amostra do texto.");
      amostra = (trechos ?? []).map(t => t.conteudo).join("\n\n").slice(0, 100_000);
    }
    return {
      texto: amostra,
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
    const { conferirArquivoDocumento, guardarArquivo } = await import("./documentos.server");
    if (data.arquivo && data.arquivoEnviado) throw new Error("Informe apenas um arquivo.");
    let path = data.arquivoEnviado ? await conferirArquivoDocumento(user.userId, data.arquivoEnviado) : null;
    const meta = { nome: data.nome, tipo: data.tipo, orgao: data.orgao, versao: data.versao, data_publicacao: data.data_publicacao, url_origem: data.url_origem };
    if (data.texto !== undefined) {
      if (data.arquivo) path = await guardarArquivo(data.id ?? crypto.randomUUID(), data.arquivo);
      if (!path && data.id) {
        const { data: atual } = await supabaseAdmin.from("documentos").select("arquivo_path,arquivo_nome").eq("id", data.id).single();
        path = atual?.arquivo_path ?? null;
        const { publicarTextoLegado } = await import("./documentos-indexacao.server");
        return publicarTextoLegado(user.userId, { ...meta, arquivoEnviado: { path, nome: atual?.arquivo_nome ?? null } }, data.texto, data.id);
      }
      const { publicarTextoLegado } = await import("./documentos-indexacao.server");
      return publicarTextoLegado(user.userId, { ...meta, arquivoEnviado: { path, nome: data.arquivoEnviado?.nome ?? data.arquivo?.nome ?? null } }, data.texto, data.id);
    }
    if (!data.id) throw new Error("O documento não tem texto legível.");
    const { error } = await supabaseAdmin.from("documentos").update({ ...meta, updated_at: new Date().toISOString(), ...(path ? { arquivo_path: path, arquivo_nome: data.arquivoEnviado?.nome ?? null } : {}) }).eq("id", data.id);
    if (error) throw new Error("Falha ao atualizar o documento.");
    return { id: data.id };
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
    await decidirBusca(data.buscaId, data.aceitar, user.userId);
    return { ok: true };
  });

export const iniciarIndexacaoDocumento = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => iniciarIndexacaoSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { iniciarIndexacao } = await import('./documentos-indexacao.server');
    return iniciarIndexacao(user.userId, data);
  });
export const prepararBlocoDocumento = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), bloco: z.number().int().min(0).max(666) }).parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { assinarBloco } = await import('./documentos-indexacao.server');
    return assinarBloco(user.userId, data.id, data.bloco);
  });
export const executarBlocoDocumento = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { executarBloco } = await import('./documentos-indexacao.server');
    return executarBloco(user.userId, data.id);
  });
export const retomarIndexacaoDocumento = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => idSchema.parse(d))
  .handler(async ({ data }) => {
    const user = await exigirUsuario();
    const { retomarIndexacao } = await import('./documentos-indexacao.server');
    return retomarIndexacao(user.userId, data.id);
  });
export const listarIndexacoesDocumento = createServerFn({ method: 'GET' }).handler(async () => {
  const user = await exigirUsuario();
  const { listarIndexacoes } = await import('./documentos-indexacao.server');
  return listarIndexacoes(user.userId);
});
