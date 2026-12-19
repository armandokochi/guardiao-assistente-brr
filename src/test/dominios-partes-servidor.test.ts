import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { Blob } from "node:buffer";
const m = vi.hoisted(() => ({ user: vi.fn(), assinar: vi.fn(), baixar: vi.fn(), upload: vi.fn(), listar: vi.fn(), rpc: vi.fn(), from: vi.fn(), ler: vi.fn() }));
vi.mock("@/lib/configuracao-de-para.server", () => ({ exigirEquipe: m.user }));
vi.mock("@/lib/dominios.server", () => ({ lerTabelaDominio: m.ler }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: m.from, rpc: m.rpc, storage: { from: () => ({ createSignedUploadUrl: m.assinar, download: m.baixar, upload: m.upload, list: m.listar }) } } }));
import { assinarParteReferencia, confirmarParteReferencia, iniciarEnvioReferencia, salvarReferenciaDominio } from "@/lib/dominios-partes.server";
import { hashDominio, hashMetaDominio, serializarParteDominio } from "@/lib/dominios-partes";
const userId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const prefixo = `dominios-partes/${userId}/bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb`;
const meta = { nome: "Materiais", descricao: "Base C5", colunasChave: ["REGISTRO_MATERIAL"], colunasResultado: ["COD_ITEM"] };
beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("crypto", webcrypto); m.user.mockResolvedValue({ userId, displayName: "Equipe" }); m.assinar.mockResolvedValue({ data: { signedUrl: "privado" }, error: null }); m.upload.mockResolvedValue({ error: null }); m.rpc.mockResolvedValue({ data: "id", error: null }); m.ler.mockResolvedValue({ id: "id" }); });
async function parte() {
  const bytes = serializarParteDominio([{ valores: { REGISTRO_MATERIAL: 1, COD_ITEM: "001" }, status: "validado" }]);
  return { bytes, data: { prefixo, modelo: "materiais" as const, meta, indice: 0, hash: await hashDominio(bytes), linhas: 1 } };
}
describe("acesso e publicação de bases privadas", () => {
  it("verifica identidade antes de assinar ou publicar", async () => {
    m.user.mockRejectedValue(new Error("Acesso restrito"));
    await expect(iniciarEnvioReferencia()).rejects.toThrow("Acesso restrito");
    await expect(assinarParteReferencia({ prefixo, indice: 0 })).rejects.toThrow("Acesso restrito");
    expect(m.assinar).not.toHaveBeenCalled(); expect(m.rpc).not.toHaveBeenCalled();
  });
  it("assina caminho novo por usuário e nunca autoriza recibos nem outro usuário", async () => {
    const a = await iniciarEnvioReferencia(), b = await iniciarEnvioReferencia();
    expect(a.prefixo).not.toEqual(b.prefixo);
    await assinarParteReferencia({ prefixo, indice: 2 });
    expect(m.assinar).toHaveBeenCalledWith(`${prefixo}/dados/2.json`);
    await expect(assinarParteReferencia({ prefixo: prefixo.replace(userId, "outro"), indice: 0 })).rejects.toThrow("não autorizado");
    expect(m.assinar).toHaveBeenCalledOnce();
  });
  it("confirma hash, quantidade e colunas antes de emitir recibo privado", async () => {
    const p = await parte(); m.baixar.mockResolvedValue({ data: new Blob([Uint8Array.from(p.bytes).buffer]), error: null });
    await confirmarParteReferencia(p.data);
    expect(m.upload.mock.calls[0]?.[0]).toContain(`${prefixo}/recibos/`);
    m.upload.mockClear();
    await expect(confirmarParteReferencia({ ...p.data, hash: "0".repeat(64) })).rejects.toThrow("alterada");
    await expect(confirmarParteReferencia({ ...p.data, linhas: 2 })).rejects.toThrow("Contagem");
    expect(m.upload).not.toHaveBeenCalled();
  });
  it("base incompleta não chama salvamento nem muda versão", async () => {
    const p = await parte(); m.listar.mockResolvedValue({ data: [], error: null });
    await expect(salvarReferenciaDominio({ ...meta, versaoAnterior: 0, motivo: "Cadastro", referencia: { modelo: "materiais", prefixo, total: 1, partes: [{ hash: p.data.hash, linhas: 1 }] } })).rejects.toThrow("incompleto");
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("publica referência e histórico pela operação atômica sem transportar as linhas", async () => {
    const p = await parte(), h = await hashMetaDominio("materiais", meta);
    m.listar.mockResolvedValue({ data: [{ name: `${h}-0-${p.data.hash}-1.json` }], error: null });
    const data = { ...meta, versaoAnterior: 0, motivo: "Cadastro", referencia: { modelo: "materiais" as const, prefixo, total: 1, partes: [{ hash: p.data.hash, linhas: 1 }] } };
    await salvarReferenciaDominio(data);
    expect(m.rpc).toHaveBeenCalledWith("salvar_tabela_dominio_referencia", expect.objectContaining({ p_referencia: data.referencia, p_esperada: 0, p_autor: "Equipe" }));
    expect(m.rpc.mock.calls[0]?.[1]).not.toHaveProperty("linhas");
    m.rpc.mockResolvedValue({ data: null, error: { message: "A tabela foi alterada por outra pessoa" } });
    await expect(salvarReferenciaDominio(data)).rejects.toThrow("outra pessoa");
  });
});