import { beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ lerEnvio: vi.fn(), lerLinhas: vi.fn(), guardarLinhas: vi.fn(), registro: { data: null as unknown, error: null as unknown }, insert: vi.fn(), update: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => m.registro }) }),
  insert: m.insert,
  update: (v: unknown) => ({ eq: async () => m.update(v) }),
}) } }));
vi.mock("@/lib/formatacao.server", () => ({ lerEnvio: m.lerEnvio, lerLinhas: m.lerLinhas, guardarLinhas: m.guardarLinhas }));
import { criticasParaAnalise, prepararRegistroCriticas } from "@/lib/criticas-formatacao.server";
import { unirComFormatacao } from "@/lib/criticas-formatacao";

const ID = "33333333-3333-4333-8333-333333333333";
const ANT = "44444444-4444-4444-8444-444444444444";
const RODADA = "55555555-5555-4555-8555-555555555555";
// Formato colunar: cada registro volta com os campos do outro tipo em null.
const vazioC = { escopo: null, identificacao: null };
const vazioG = { linha: null, coluna: null, chave: null, vo: null, vs: null };
const cel = { t: "c", codigo: "ROA-C5", texto: null, sev: "Média", linha: 0, coluna: "COD_ITEM", chave: JSON.stringify(["A"]), vo: "X1", vs: null, com: "Sem cadastro", ...vazioC };
const grp = { t: "g", codigo: "ROA-C1", texto: null, sev: "Alta", escopo: "obra", identificacao: "926-399", com: "Diferença", ...vazioG };
const envio = (celulas = 1, conjunto = 1) => ({ envio: { id: ANT, partes: 1 }, celulas, conjunto, naoExecutadas: [], resumo: { obras: 1, obrasDivergentes: 1, registrosSemObra: null } });
const base = { id: ID, anteriorId: null, frente: "Principal", chaves: ["TXT_DOC"], identidade: true, autor: "Equipe" };

beforeEach(() => {
  vi.clearAllMocks();
  m.registro = { data: null, error: null };
  m.lerEnvio.mockResolvedValue([cel, grp]);
  m.guardarLinhas.mockResolvedValue(`criticas-formatacao/${ID}.manifest.json`);
  m.update.mockReturnValue({ error: null });
});

describe("registro das críticas da Formatação no servidor", () => {
  it("guarda célula com frente, chaves e posição válida só neste processamento; conjunto fica no registro", async () => {
    const r = await prepararRegistroCriticas({ ...base, criticas: envio() });
    expect(m.guardarLinhas).toHaveBeenCalledWith(`criticas-formatacao/${ID}`, [{ codigo: "ROA-C5", texto: null, sev: "Média", linha: 0, coluna: "COD_ITEM", chave: JSON.stringify(["A"]), vo: "X1", vs: null, com: "Sem cadastro", frente: "Principal", chaves: JSON.stringify(["TXT_DOC"]), proc: ID, registrado: ID }]);
    expect(r).toMatchObject({ processamento_id: ID, situacao: "registrada", total: 2, celulas: 1, herdado_de: null, conjunto: [{ codigo: "ROA-C1", identificacao: "926-399", frente: "Principal", registrado: ID }] });
  });

  it("recusa envio com quantidade diferente da declarada, sem gravar nada", async () => {
    await expect(prepararRegistroCriticas({ ...base, criticas: envio(2, 1) })).rejects.toThrow("não confere");
    expect(m.guardarLinhas).not.toHaveBeenCalled();
  });

  it("herda as críticas do preenchimento anterior e mantém o limite explícito quando ele foi excedido", async () => {
    const herdada = { codigo: "ROA-C5", texto: null, sev: "Média", linha: 5, coluna: "COD_ITEM", chave: JSON.stringify(["B"]), vo: "Y", vs: null, com: "Anterior", frente: "Principal", chaves: JSON.stringify(["TXT_DOC"]), proc: ANT, registrado: ANT };
    m.registro = { data: { situacao: "registrada", dados_path: "p", celulas: 1, conjunto: [], nao_executadas: [], resumo: {} }, error: null };
    m.lerLinhas.mockResolvedValue([herdada]);
    const r = await prepararRegistroCriticas({ ...base, anteriorId: ANT, identidade: false, criticas: envio() });
    expect(r).toMatchObject({ celulas: 2, herdado_de: ANT, situacao: "registrada" });
    expect(m.guardarLinhas.mock.calls[0]?.[1]).toEqual([herdada, expect.objectContaining({ proc: null, chave: JSON.stringify(["A"]) })]);

    vi.clearAllMocks();
    m.lerEnvio.mockResolvedValue([cel, grp]);
    m.registro = { data: { situacao: "acima_limite", dados_path: null, celulas: 250000, conjunto: [], nao_executadas: [], resumo: {} }, error: null };
    const limite = await prepararRegistroCriticas({ ...base, anteriorId: ANT, identidade: false, criticas: envio() });
    expect(limite).toMatchObject({ situacao: "acima_limite", dados_path: null, celulas: 250001 });
    expect(m.guardarLinhas).not.toHaveBeenCalled();
  });

  it("não cria registro para aba sem críticas e sem registro anterior", async () => {
    expect(await prepararRegistroCriticas({ ...base, criticas: undefined })).toBeNull();
  });

  it("inclui na Análise só as localizadas, registra o resultado antes da aplicação e falha sem disfarçar erro", async () => {
    m.registro = { data: { situacao: "registrada", dados_path: "p" }, error: null };
    m.lerLinhas.mockResolvedValue([
      { codigo: "ROA-C5", texto: null, sev: "Média", linha: 0, coluna: "COD_ITEM", chave: JSON.stringify(["A"]), vo: "X1", vs: null, com: "Sem cadastro", frente: "Principal", chaves: JSON.stringify(["TXT_DOC"]), proc: ID, registrado: ID },
      { codigo: "ROA-C5", texto: null, sev: "Média", linha: 1, coluna: "COD_ITEM", chave: JSON.stringify(["B"]), vo: "antigo", vs: null, com: "Sem cadastro", frente: "Principal", chaves: JSON.stringify(["TXT_DOC"]), proc: ID, registrado: ID },
    ]);
    const linhas = [{ TXT_DOC: "A", COD_ITEM: "X1", __frente: "Principal" }, { TXT_DOC: "B", COD_ITEM: "corrigido", __frente: "Principal" }];
    const r = await criticasParaAnalise({ id: ID, rodada: RODADA, linhas, colunas: ["TXT_DOC", "COD_ITEM"], chavesPorFrente: { Principal: ["TXT_DOC"] }, repetidasCom: (f) => unirComFormatacao([], f) });
    expect(r.achados).toEqual([expect.objectContaining({ linha: 0, origem: "formatacao" })]);
    expect(m.update).toHaveBeenCalledWith({ resolucao: expect.objectContaining({ rodada: RODADA, incluidas: 1, repetidas: 0, naoLocalizadas: 1, exemplos: [expect.objectContaining({ motivo: "valor_alterado" })] }) });
    m.update.mockReturnValue({ error: { message: "x" } });
    await expect(criticasParaAnalise({ id: ID, rodada: RODADA, linhas, colunas: ["TXT_DOC", "COD_ITEM"], chavesPorFrente: { Principal: ["TXT_DOC"] }, repetidasCom: (f) => unirComFormatacao([], f) })).rejects.toThrow("Nada foi aplicado");
  });
});
