import { Blob as NBlob, File as NFile } from "node:buffer";
const blob = (p: unknown[]) => new NBlob(p as never) as unknown as Blob;
const file = (p: unknown[], n: string) => new NFile(p as never, n) as unknown as File;
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { lerXlsxFluxo, escolherLeitura, LIMITE_LEITURA_PADRAO, type Linha } from "./xlsx-fluxo";
import { lerDelimitadoFluxo } from "./delimitado-fluxo";
import { lerFontes, type Fonte } from "./formatacao";
import { consolidarPartes, baseDaParte } from "./partes-origem";
import { conferirRgo } from "./rgo-roa";

const xlsx = (aoa: unknown[][]) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }), "Dados"); return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })); };
async function fluxo(b: Uint8Array, lote = 2) { const linhas: Linha[] = []; const abas = await lerXlsxFluxo(blob([b]), (l) => linhas.push(...l.linhas), { tamanhoLote: lote }); return { linhas, abas }; }
const fonte = (arquivo: string, colunas: string[], linhas: Linha[]): Fonte => ({ id: `${arquivo} › D`, arquivo, aba: "D", colunas, linhas });

describe("leitor XLSX por fluxo", () => {
  it("lê em lotes com o mesmo resultado do leitor padrão", async () => {
    const b = xlsx([["ODI", "Valor", "Data", "Texto"], ["001", 10.5, new Date(2026, 7, 31), "a & b"], [null, -3, null, "x"], ["003", 0, new Date(2026, 0, 1), null]]);
    const { linhas } = await fluxo(b);
    const [padrao] = await lerFontes({ name: "a.xlsx", arrayBuffer: async () => Uint8Array.from(b).buffer } as File);
    expect(linhas).toEqual(padrao!.linhas);
  });
  it("arquivo grande simulado: muitas linhas lidas em partes, sem montar a aba inteira", async () => {
    const n = 30000;
    const b = xlsx([["chave", "v"], ...Array.from({ length: n }, (_, i) => [`K${i}`, i])]);
    let lotes = 0; let total = 0;
    await lerXlsxFluxo(blob([b]), (l) => { lotes++; total += l.linhas.length; }, { tamanhoLote: 5000 });
    expect(total).toBe(n); expect(lotes).toBe(6);
  });
  it("arquivo só com cabeçalho continua sem registros", async () => {
    const { linhas, abas } = await fluxo(xlsx([["a", "b"]]));
    expect(linhas).toHaveLength(0); expect(abas[0]!.temCabecalho).toBe(true);
  });
  it("arquivo inválido gera erro explícito, nunca vazio", async () => {
    await expect(lerXlsxFluxo(blob([new Uint8Array([1, 2, 3, 4, 5])]), () => {})).rejects.toThrow("não é uma planilha");
  });
  it("arquivo .xlsb acima do limite mostra o tamanho e o limite", async () => {
    const grande = { name: "x.xlsb", size: 600 * 1024 * 1024, slice: () => blob([new Uint8Array([0, 0, 0, 0])]) };
    await expect(escolherLeitura(grande as unknown as File)).rejects.toThrow(/acima do limite de leitura \(600 MB; limite 512 MB/);
  });
  it("arquivos pequenos seguem o leitor padrão", async () => {
    expect(LIMITE_LEITURA_PADRAO).toBeGreaterThan(0);
    await expect(escolherLeitura(file([xlsx([["a"], [1]])], "p.xlsx"))).resolves.toEqual({ modo: "padrao" });
  });
});

describe("CSV por fluxo", () => {
  it("lê aspas, separador e mantém zeros à esquerda", async () => {
    const linhas: Linha[] = [];
    await lerDelimitadoFluxo(blob(['ODI;DESC\r\n00100;"Rede; nova"\r\n00200;\r\n']), "x", (l) => linhas.push(...l.linhas));
    expect(linhas).toEqual([{ ODI: "00100", DESC: "Rede; nova" }, { ODI: "00200", DESC: null }]);
  });
});

describe("partes do mesmo arquivo", () => {
  const cols = ["chave_primaria", "v"];
  it("hífen não é parte: origem-51/65/86 ficam separadas", () => {
    expect(baseDaParte("origem-51.xlsx").parte).toBe(false);
    expect(baseDaParte("movimento-obra-odi 4 e 5.xlsx")).toEqual({ base: "movimento-obra-odi", ext: ".xlsx", parte: true });
    const r = consolidarPartes([fonte("origem-51.xlsx", cols, [{ chave_primaria: 1 }]), fonte("origem-65.xlsx", cols, [{ chave_primaria: 1 }])]);
    expect(r.fontes).toHaveLength(2); expect(r.grupos).toHaveLength(0);
  });
  it("consolida partes com total por parte e total consolidado", () => {
    const r = consolidarPartes([fonte("movimento-obra-odi 3.xlsx", cols, [{ chave_primaria: "B" }]), fonte("movimento-obra-odi 1 e 2.xlsx", cols, [{ chave_primaria: "A" }, { chave_primaria: "A2" }])]);
    expect(r.fontes).toHaveLength(1);
    expect(r.fontes[0]!.arquivo).toBe("movimento-obra-odi.xlsx");
    expect(r.grupos[0]).toMatchObject({ total: 3, problema: null, partes: [{ arquivo: "movimento-obra-odi 1 e 2.xlsx", registros: 2 }, { arquivo: "movimento-obra-odi 3.xlsx", registros: 1 }] });
  });
  it("cabeçalho diferente bloqueia a origem", () => {
    const r = consolidarPartes([fonte("m 1.xlsx", cols, [{}]), fonte("m 2.xlsx", ["chave_primaria"], [{}])]);
    expect(r.fontes).toHaveLength(0); expect(r.grupos[0]!.problema).toMatch(/Cabeçalhos diferentes/);
  });
  it("chave_primaria repetida entre partes bloqueia a origem", () => {
    const r = consolidarPartes([fonte("m 1.xlsx", cols, [{ chave_primaria: "X" }]), fonte("m 2.xlsx", cols, [{ chave_primaria: "x " }])]);
    expect(r.fontes).toHaveLength(0); expect(r.grupos[0]!.problema).toMatch(/1 valor\(es\) de chave_primaria/);
  });
});

describe("RGO", () => {
  const mc = ["codreg_ano", "codobra", "codcps", "codas"];
  const mov = fonte("movimento-obra-odi.xlsx", mc, [
    { codreg_ano: 25, codobra: 1, codcps: "A", codas: "X" },
    { codreg_ano: 25, codobra: 2, codcps: "B", codas: "X" },
    { codreg_ano: 26, codobra: 3, codcps: "C", codas: "X" },
  ]);
  const rgo = fonte("relacao-geral-obra.xlsx", mc, [{ codreg_ano: "25", codobra: "1", codcps: "A", codas: "X" }, { codreg_ano: 25, codobra: 2, codcps: "Z", codas: "Y" }]);
  it("obra presente, ausente e divergente", () => {
    const c = conferirRgo(mov, rgo);
    expect(c).toMatchObject({ obrasMovimento: 3, encontradas: 2, naoEncontradas: 1, divergencias: { codcps: 1, codas: 1 } });
    expect(c.amostra[0]).toEqual({ chave: "25-2", coluna: "codcps", movimento: "B", rgo: "Z" });
  });
});
