import { describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { compativelMateriais, compativelOrigem65, converterModeloDominio, LINHAS_PARTE_DOMINIO, referenciaDominioSchema, tabelaReferencia, validarTabela, type TabelaDominio } from "@/lib/dominios";
import { carregarPartesDominio, hashDominio, serializarParteDominio, validarLinhasParte } from "@/lib/dominios-partes";
import { criticasRoa } from "@/lib/criticas-roa";
vi.stubGlobal("crypto", webcrypto);
const origem = [{ codreg_ano: "0926", numobra: "0399", vallct_lct: -10, codntz_lct: "9" }, { codreg_ano: "0926", numobra: "0399", vallct_lct: -20, codntz_lct: "9" }];
describe("modelos comparativos sem IA e sem cortes", () => {
  it("preserva lançamentos repetidos e sinais na C1, com chaves de registro distintas", () => {
    const t = tabelaReferencia("origem65", origem, "original.xlsx");
    expect(validarTabela(t)).toEqual([]);
    expect(t.linhas.map(l => l.valores["REGISTRO_ORIGEM65"])).toEqual([1, 2]);
    expect(t.linhas.map(l => l.valores["vallct_lct"])).toEqual([-10, -20]);
    expect(t.linhas[0]?.valores["codreg_ano"]).toBe("0926");
    const result = criticasRoa([{ CD_SUBODI: "0926-0399", VL_TOT: 30 }], ["CD_SUBODI", "VL_TOT"], { origem65: { arquivo: t.nome, colunas: [...t.colunasChave, ...t.colunasResultado], linhas: t.linhas.map(l => l.valores) } });
    expect(result.obras).toMatchObject([{ origem: 30, diferenca: 0, saldo: 0, fechada: true }]);
    expect(origem[0]?.vallct_lct).toBe(-10);
  });
  it("preserva 102.739 registros de materiais e verifica o último código na C5", () => {
    const input = Array.from({ length: 102739 }, (_, i) => ({ codmat: String(i + 1).padStart(7, "0"), descricao: "Não necessária à crítica" }));
    const t = tabelaReferencia("materiais", input, "materiais.xlsx");
    expect(t.linhas).toHaveLength(102739);
    expect(t.linhas.at(-1)?.valores["COD_ITEM"]).toBe("0102739");
    expect(validarTabela(t)).toEqual([]);
    const r = criticasRoa([{ CD_NG: "1", COD_ITEM: "0102739" }], ["CD_NG", "COD_ITEM"], { materiais: { arquivo: t.nome, colunas: t.colunasResultado, linhas: t.linhas.map(l => l.valores) } });
    expect(r.achados.filter(a => a.regra_codigo === "ROA-C5")).toHaveLength(0);
  });
  it("preserva códigos repetidos e vazios, rejeita cabeçalho ausente ou ambíguo", () => {
    const t = tabelaReferencia("materiais", [{ codmat: "001" }, { codmat: "001" }, { codmat: null }], "f");
    expect(t.linhas.map(l => l.valores["COD_ITEM"])).toEqual(["001", "001", null]);
    expect(validarTabela(t)).toEqual([]);
    expect(() => tabelaReferencia("materiais", [{ A: "x" }], "f")).toThrow("não reconhecido");
    expect(() => tabelaReferencia("materiais", [{ codmat: "1", cdmat: "2" }], "f")).toThrow("ambíguo");
    expect(() => tabelaReferencia("origem65", [{ codreg_ano: "1" }], "f")).toThrow("Cabeçalho");
  });
  it("usa codmat do cadastro real sem confundir codmat_suc ou cod_material_equivalente", () => {
    const t = tabelaReferencia("materiais", [{ codmat: "001", codmat_suc: "999", cod_material_equivalente: "888" }], "materiais.xlsx");
    expect(t.linhas[0]?.valores["COD_ITEM"]).toBe("001");
  });
  it("não oferece Natureza/Unidade no lugar de bases C1/C5 e mantém importação genérica", () => {
    const natureza = { colunasChave: ["CODNTZ_LCT"], colunasResultado: ["CD_NG", "CD_CA"] };
    expect(compativelOrigem65(natureza)).toBe(false);
    expect(compativelMateriais(natureza)).toBe(false);
    expect(compativelOrigem65(tabelaReferencia("origem65", origem, "f"))).toBe(true);
    expect(compativelMateriais(tabelaReferencia("materiais", [{ codmat: "1" }], "f"))).toBe(true);
    expect(converterModeloDominio("generica", [{ CHAVE: "001", RESULTADO: "A" }], "f", "Antiga", ["CHAVE"], ["RESULTADO"]).linhas[0]?.valores).toEqual({ CHAVE: "001", RESULTADO: "A" });
  });
  it("impede críticas quando a base selecionada ainda não está completa", () => {
    expect(() => criticasRoa([], [], { erroReferencia: "Base incompleta" })).toThrow("Base incompleta");
  });
});
describe("leitura de partes com hash e contagem", () => {
  async function fixture() {
    const t = tabelaReferencia("materiais", Array.from({ length: 2001 }, (_, i) => ({ codmat: String(i) })), "f");
    const partes = [t.linhas.slice(0, LINHAS_PARTE_DOMINIO), t.linhas.slice(LINHAS_PARTE_DOMINIO)].map(serializarParteDominio);
    const referencia = referenciaDominioSchema.parse({ modelo: "materiais", prefixo: "dominios-partes/u/11111111-1111-4111-8111-111111111111", total: 2001, partes: await Promise.all(partes.map(async (p, i) => ({ hash: await hashDominio(p), linhas: i ? 1 : 2000 }))) });
    const tabela: TabelaDominio = { ...t, linhas: [], id: "t", versao: 1, atualizadoPor: "Equipe", motivo: "Cadastro", updatedAt: "", referenciaPartes: referencia };
    return { tabela, partes, links: { referencia, urls: ["p0", "p1"] } };
  }
  it("lê todos os registros parte por parte, sem alterar tabela original", async () => {
    const f = await fixture();
    const fetcher = vi.fn(async (url: string) => new Response(f.partes[url === "p0" ? 0 : 1] as BodyInit));
    const lido = await carregarPartesDominio(f.tabela, f.links, fetcher as typeof fetch);
    expect(lido.linhas).toHaveLength(2001);
    expect(lido.linhas.at(-1)?.valores["COD_ITEM"]).toBe("2000");
    expect(f.tabela.linhas).toEqual([]);
    expect(fetcher.mock.calls.map(c => c[0])).toEqual(["p0", "p1"]);
  });
  it("não retorna resultado parcial quando a segunda parte falta ou foi alterada", async () => {
    const f = await fixture();
    await expect(carregarPartesDominio(f.tabela, f.links, vi.fn(async (url: string) => url === "p0" ? new Response(f.partes[0] as BodyInit) : new Response("", { status: 404 })) as typeof fetch)).rejects.toThrow("não foi usada parcialmente");
    await expect(carregarPartesDominio(f.tabela, f.links, vi.fn(async () => new Response("[]")) as typeof fetch)).rejects.toThrow("alterada");
  });
  it("rejeita versão diferente, total divergente e identificador repetido", async () => {
    const f = await fixture();
    await expect(carregarPartesDominio(f.tabela, { ...f.links, referencia: { ...f.links.referencia, total: 9 } })).rejects.toThrow("versão");
    expect(referenciaDominioSchema.safeParse({ ...f.links.referencia, total: 9 }).success).toBe(false);
    expect(() => validarLinhasParte([{ valores: { REGISTRO_MATERIAL: 1, COD_ITEM: "x" }, status: "validado" }], 1, "materiais", f.tabela)).toThrow("identificadores");
  });
});