import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import origem from "./fixtures/roa-v4-sem-valor-origem.json";
import { acrescentarPoliticaSemValor, politicaDoMapa, valorExportacaoRoa, CAMPOS_SEM_VALOR_ROA } from "@/lib/sem-valor-roa";
import { definicaoPerfilSchema, aplicarPerfil, reconhecer, perfilDaConfiguracao } from "@/lib/perfis";
import { consolidar, lerFontes, valorCampoPrevia, validarMapa, type Fonte } from "@/lib/formatacao";
import { preencherLayout } from "@/lib/preencher-layout";
import { gerarArquivosLayout, gerarArquivosPorFluxo } from "@/lib/envio-processamento";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { tabelaNatureza, tabelaUnidade, lerPlanilhaDominio } from "@/lib/dominios";
import { compararComGabarito, lerTabelaComChave } from "@/lib/comparar-gabarito";
import { auditarTiposROA } from "@/lib/auditoria-tipos-roa";
const v4 = definicaoPerfilSchema.parse(origem), v5 = acrescentarPoliticaSemValor(v4);
const fi = (p: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", p)));
const file = (p: string) => ({ name: p.split("/").pop()!, arrayBuffer: async () => fi(p).buffer }) as File;
const politica = politicaDoMapa(v5.campos);
describe("v5: somente política dos 25 campos da v4 salva", () => {
  it("preserva exatamente definição, regras, tipos e sete outros campos", () => {
    expect(v5.campos.filter(c => c.semValorSaida)).toHaveLength(25);
    expect({ ...v5, campos: v5.campos.map(({ semValorSaida: _, ...c }) => c) }).toEqual(v4);
    expect(v4.campos.every(c => !c.semValorSaida)).toBe(true);
    expect(Object.values(politica).filter(v => v === "N/A")).toHaveLength(12);
    expect(Object.values(politica).filter(v => v === "Vazio")).toHaveLength(13);
  });
  it.each(Object.entries(CAMPOS_SEM_VALOR_ROA))("%s: substitui somente ausência", (codigo, esperado) => {
    for (const v of [null, undefined, "", "  "]) expect(valorExportacaoRoa("ROA", codigo, v, politica)).toBe(esperado === "N/A" ? "N/A" : null);
    for (const v of [0, 5, "00", "005", 46000]) expect(valorExportacaoRoa("ROA", codigo, v, politica)).toBe(v);
    expect(valorExportacaoRoa("AIS", codigo, null, politica)).toBeNull();
    expect(valorExportacaoRoa("ROA", codigo, null)).toBeNull();
  });
  it("mantém política na aplicação, edição validada e serialização, sem inserir N/A nas dependências", () => {
    const fs: Fonte[] = [{ id: "mov", arquivo: "mov.csv", aba: "Dados", colunas: ["id"], linhas: [{ id: 1 }] }];
    const d = { ...v5, arquivos: [{ chave: "mov", padraoNome: "mov", papel: "base" as const, obrigatorio: true, colunas: ["id"] }], juncao: { base: "mov", ligacoes: [] }, campos: [
      { codigo: "CD_NG", origem: null, semValorSaida: "N/A" as const, regra: { passos: [{ tipo: "constante" as const, valor: null }] } },
      { codigo: "QTD", origem: null, semValorSaida: "N/A" as const, regra: { passos: [{ tipo: "valor" as const, de: { tipo: "coluna" as const, fonte: "Campo Aneel", coluna: "CD_NG" } }] } },
    ] };
    const destino = { aba: "ROA", titulo: "ROA", colunas: d.campos.map(c => ({ codigo: c.codigo, nome: c.codigo })) };
    const cfg = aplicarPerfil("ROA · padrão v5", d, reconhecer(d, fs), fs, destino, []);
    const mapa = validarMapa(cfg.mapa, fs, destino);
    expect(mapa.every(c => c.semValorSaida === "N/A")).toBe(true);
    expect(perfilDaConfiguracao("ROA", "ROA", fs, cfg.juncao, mapa, []).campos.every(c => c.semValorSaida === "N/A")).toBe(true);
    const r = consolidar(fs, cfg.juncao, mapa, destino);
    expect(r.linhas[0]).toEqual({ CD_NG: null, QTD: null });
    expect(valorCampoPrevia("ROA", mapa[0], null)).toBe("N/A");
  });
  it("exporta ausência literal em texto sem alterar linhas e mantém a exportação histórica", async () => {
    const modelo = fi("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx");
    const layout = await lerLayoutArquivo(file("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"));
    const linhas = [{ IDE_RO_ANALITICO: 1, QTD: null, CD_NG: null, CD_CA: "5", VL_TOT: 0, DT_LCMTO: null }];
    const antes = JSON.stringify(linhas);
    const arquivos = await gerarArquivosLayout(modelo, layout, { ROA: linhas }, "teste", [], undefined, 500000, undefined, { ROA: politica });
    const ws = XLSX.read(arquivos[0]!.bytes).Sheets["ROA"]!;
    const r = lerTabelaComChave(XLSX.read(arquivos[0]!.bytes), "IDE_RO_ANALITICO")[0]!;
    expect(r["QTD"]).toBe("N/A"); expect(r["DT_LCMTO"]).toBe("N/A"); expect(r["CD_NG"]).toBe("N/A"); expect(r["CD_CA"]).toBe("5"); expect(r["VL_TOT"]).toBe(0);
    expect(Object.values(ws).some(c => c?.t === "s" && c?.v === "N/A")).toBe(true);
    expect(JSON.stringify(linhas)).toBe(antes);
    const antigo = preencherLayout(modelo, layout, { ROA: linhas }, []);
    expect(lerTabelaComChave(XLSX.read(antigo), "IDE_RO_ANALITICO")[0]?.["QTD"]).toBeNull();
    const url = URL.createObjectURL(new Blob([JSON.stringify(linhas)]));
    try {
      const a = await gerarArquivosPorFluxo(modelo, layout, [{ aba: "ROA", url, politicaSemValor: politica }], "fluxo", []);
      expect(lerTabelaComChave(XLSX.read(a[0]!.bytes), "IDE_RO_ANALITICO")[0]?.["QTD"]).toBe("N/A");
    } finally { URL.revokeObjectURL(url); }
  });
  it("gabarito oficial da v4 salva → v5: 100%, exportação relida e auditoria exata 32/32", async () => {
    const fs = (await Promise.all(["movimento-obra-odi", "materiais", "origem-65", "origem-86", "origem-51"].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
    const modelo = fi("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx");
    const layout = await lerLayoutArquivo(file("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx")), destino = layout.find(a => a.aba === "ROA")!;
    const dominios = [ { ...tabelaNatureza(lerPlanilhaDominio(fi("natureza.csv"), "natureza.csv"), "natureza.csv"), id: "nat", nome: "Natureza x NG/CA" }, { ...tabelaUnidade(lerPlanilhaDominio(fi("unidade-medida.xlsb"), "u.xlsb", "Planilha2"), "u.xlsb"), id: "um", nome: "Unidade de Medida" } ];
    const cfg = aplicarPerfil("ROA · padrão v5", v5, reconhecer(v5, fs), fs, destino, dominios);
    expect(cfg.faltas).toEqual([]);
    const r = consolidar(fs, cfg.juncao, cfg.mapa, destino, { dominios });
    const g = lerTabelaComChave(XLSX.read(fi("pacote/PARA/PARA_ROA_GABARITO.xlsx")), "TXT_DOC");
    const cmp = compararComGabarito(r.linhas.map(l => Object.fromEntries(destino.colunas.map(c => [c.codigoOficial ?? c.codigo, l[c.codigo]]))), g, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] });
    expect(r.linhas).toHaveLength(2786); expect(cmp.percentual).toBe(100);
    const bytes = preencherLayout(modelo, layout, { ROA: r.linhas }, [], undefined, { ROA: politica });
    const wb = XLSX.read(bytes, { cellNF: true, cellDates: false });
    expect(compararComGabarito(lerTabelaComChave(wb, "TXT_DOC"), g, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
    const audit = auditarTiposROA(wb.Sheets["ROA"]!, destino.colunas, 2786, "v5");
    expect(audit).toHaveLength(32); expect(audit.every(c => c.divergentes === 0 && c.espacos === 0 && !c.colunaAusente)).toBe(true);
    const evidencia = { tipo: "sem_valor_roa", suiteVerde: false, ausenciasVerificadas: 25, gabaritos: [{ versao: 5, antes: cmp.percentual, relido: 100, linhas: 2786 }], celulasV4: audit.map(c => [c.campo, c.esperado, c.preenchidas, c.corretas, c.vazias, c.divergentes, c.espacos]) };
    writeFileSync("/tmp/sem-valor-evidencia.json", JSON.stringify(evidencia));
    console.info("V5: gabarito 100%, 2786 linhas, exportação 100%, auditoria 32/32.");
  }, 30000);
});
