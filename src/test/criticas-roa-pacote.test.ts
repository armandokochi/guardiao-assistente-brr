import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import snapshots from "./fixtures/conformidade-roa-tipos-saida-casos.json";
import { aplicarPerfil, reconhecer, definicaoPerfilSchema } from "@/lib/perfis";
import { criarDefinicaoTiposSaida } from "@/lib/perfil-roa-padrao";
import { consolidar, lerFontes, type Fonte } from "@/lib/formatacao";
import { lerLayoutArquivo, type AbaLayout } from "@/lib/layout-aneel";
import { tabelaNatureza, tabelaUnidade, tabelaReferencia, lerPlanilhaDominio } from "@/lib/dominios";
import { criticasRoa, colunasUsadasPorArquivo, subtotaisOdi, achadosDeCelula, type OpcoesCriticasRoa, type ResultadoCriticasRoa } from "@/lib/criticas-roa";
import { gerarArquivosLayout } from "@/lib/envio-processamento";
import { compararComGabarito, lerTabelaComChave } from "@/lib/comparar-gabarito";
import { auditarTiposROA } from "@/lib/auditoria-tipos-roa";
import { prepararExcelCriticas } from "@/lib/exportar-criticas-roa";

const fi = (p: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", p)));
const file = (p: string) => ({ name: p.split("/").pop()!, arrayBuffer: async () => fi(p).buffer }) as File;
const dominio = [{ ...tabelaNatureza(lerPlanilhaDominio(fi("natureza.csv"), "natureza.csv"), "natureza.csv"), id: "nat" }, { ...tabelaUnidade(lerPlanilhaDominio(fi("unidade-medida.xlsb"), "unidade-medida.xlsb", "Planilha2"), "unidade-medida.xlsb"), id: "um" }];
let fontes: Fonte[], destino: AbaLayout, linhas: Fonte["linhas"], r: ResultadoCriticasRoa, op: OpcoesCriticasRoa, avisos: string[];
beforeAll(async () => {
  fontes = (await Promise.all(["origem-65", "movimento-obra-odi", "materiais", "origem-86", "origem-51"].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
  destino = (await lerLayoutArquivo(file("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"))).find(a => a.aba === "ROA")!;
  const v3 = definicaoPerfilSchema.parse(snapshots.versoes.find(v => v.versao === 3)!.definicao);
  const v4 = criarDefinicaoTiposSaida(v3);
  const cfg = aplicarPerfil("ROA · padrão v4", v4, reconhecer(v4, fontes, ["origem-51.xlsx"]), fontes, destino, dominio);
  const saida = consolidar(fontes, cfg.juncao, cfg.mapa, destino, { dominios: dominio }); linhas = saida.linhas; avisos = saida.avisos;
  const fonte = (n: string) => fontes.find(f => f.arquivo === `${n}.xlsx`)!;
  const nomes = ["origem-65", "movimento-obra-odi", "materiais", "origem-86", "origem-51"].map(n => `${n}.xlsx`);
  op = { origem65: fonte("origem-65"), materiais: fonte("materiais"), movimento: fonte("movimento-obra-odi"), natureza: dominio[0]!, arquivosEsperados: colunasUsadasPorArquivo(nomes, cfg.juncao, cfg.mapa), arquivosRecebidos: nomes.map(arquivo => ({ arquivo, colunas: fontes.find(f => f.arquivo === arquivo)?.colunas ?? [] })) };
  r = criticasRoa(linhas, destino.colunas.map(c => c.codigo), op);
});
const achados = (codigo: string) => r.achados.filter(a => a.regra_codigo === `ROA-${codigo}`);
describe("Pacote oficial — correção das críticas sem mudar ROA", () => {
  it("modelos Origem-65/Materiais mantêm o resultado integral das críticas do pacote", () => {
    const original = JSON.stringify({ linhas, op });
    const o = tabelaReferencia("origem65", op.origem65!.linhas, "Origem-65");
    const m = tabelaReferencia("materiais", op.materiais!.linhas, "Materiais");
    const comparado = criticasRoa(linhas, destino.colunas.map(c => c.codigo), {
      ...op,
      origem65: { arquivo: op.origem65!.arquivo, colunas: [...o.colunasChave, ...o.colunasResultado], linhas: o.linhas.map(l => l.valores) },
      materiais: { arquivo: op.materiais!.arquivo, colunas: [...m.colunasChave, ...m.colunasResultado], linhas: m.linhas.map(l => l.valores) },
    });
    expect(comparado).toEqual(r);
    expect(o.linhas).toHaveLength(op.origem65!.linhas.length);
    expect(m.linhas).toHaveLength(op.materiais!.linhas.length);
    expect(JSON.stringify({ linhas, op })).toBe(original);
  });
  it("C1: 29/29 sub-obras e 17/17 ODIs, três valores separados e 60 registros sem obra", () => {
    expect(r.obras).toHaveLength(29); expect(r.obras.every(o => o.fechada && o.diferenca === 0 && o.saldo === 0)).toBe(true);
    expect(subtotaisOdi(r.obras)).toHaveLength(17); expect(subtotaisOdi(r.obras).every(g => g.fechada && g.diferenca === 0 && g.saldo === 0)).toBe(true);
    expect(Math.round(r.obras.reduce((s, o) => s + o.roa, 0) * 100)).toBe(377482195);
    expect(Math.round(r.obras.reduce((s, o) => s + (o.referenciaAssinada ?? 0), 0) * 100)).toBe(-377482195);
    expect(r.registrosSemObra).toBe(60); expect(achados("C1")).toHaveLength(0); expect(r.obras.some(o => o.mistoDC)).toBe(false);
  });
  it("C5 mantém 2 médios; C7 são 11 linhas e R$ 11.114,14, coerentes com fallback", () => {
    expect(achados("C5")).toHaveLength(2); expect(achados("C5").every(a => a.severidade === "Média")).toBe(true);
    expect(achados("C7")).toHaveLength(11);
    expect(new Set(achados("C7").map(a => a.linha)).size).toBe(11);
    expect(Math.round(achados("C7").reduce((s, a) => s + Number(linhas[a.linha!]?.["VL_TOT"] ?? 0), 0) * 100)).toBe(1111414);
    expect(avisos.find(a => a.includes("Premissa de fallback CA 5"))).toContain("11 registro(s) afetado(s); valor conhecido: R$ 11.114,14");
    expect(r.naoExecutadas).toHaveLength(0); expect(r.achados).toHaveLength(13);
  });
  it("ROA sem C8 inclusive com lançamento posterior ao encerramento", () => {
    expect(achados("C8")).toHaveLength(0);
    const origem = op.origem65!.linhas.find(l => `${l["codreg_ano"]}-${l["numobra"]}` === linhas[0]?.["CD_SUBODI"])!;
    const fim = origem["dataecr"] instanceof Date ? origem["dataecr"] as Date : new Date(String(origem["dataecr"]));
    const posteriores = linhas.map((l, i) => i === 0 ? { ...l, DT_LCMTO: new Date(fim.getTime() + 86400000) } : l);
    const teste = criticasRoa(posteriores, destino.colunas.map(c => c.codigo), op);
    expect(teste.achados.filter(a => a.regra_codigo === "ROA-C8")).toHaveLength(0);
    expect(teste.naoExecutadas.some(n => n.codigo === "C8")).toBe(false);
    expect(teste.achados).toEqual(r.achados);
  });
  it("C10 zero; derivadas exigem suas entradas nativas", () => {
    expect(achados("C10")).toHaveLength(0);
    expect(op.arquivosEsperados!.flatMap(a => a.colunas)).not.toContain("chave_perfil_86");
    expect(op.arquivosEsperados!.flatMap(a => a.colunas)).not.toContain("subodi_perfil");
    expect(op.arquivosEsperados!.find(a => a.arquivo === "origem-86.xlsx")?.colunas).toContain("numlin_lct");
  });
  it("contraprova de C1 e agregados não viram correção de célula", () => {
    const alteradas = linhas.map((l, i) => i === 0 ? { ...l, VL_TOT: Number(l["VL_TOT"]) + 1 } : l);
    const teste = criticasRoa(alteradas, destino.colunas.map(c => c.codigo), op);
    const c1 = teste.achados.filter(a => a.regra_codigo === "ROA-C1"); expect(c1).toHaveLength(1);
    expect(c1[0]).toMatchObject({ escopo: "obra", linha: null, coluna: "", valor_original: null });
    expect(achadosDeCelula(teste).some(a => a.regra_codigo === "ROA-C1")).toBe(false);
    expect(achadosDeCelula(teste)).toHaveLength(13);
  });
  it("gabarito 100% antes/releitura e 32/32 tipos; consulta/Excel não mutam nenhuma célula", async () => {
    const antes = JSON.stringify({ linhas, fontes, op });
    const gabarito = lerTabelaComChave(XLSX.read(fi("pacote/PARA/PARA_ROA_GABARITO.xlsx"), { cellDates: true }), "TXT_DOC");
    const oficiais = linhas.map(l => Object.fromEntries(destino.colunas.map(c => [c.codigoOficial ?? c.codigo, l[c.codigo]])));
    expect(compararComGabarito(oficiais, gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
    const [arquivo] = await gerarArquivosLayout(fi("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"), [destino], { ROA: linhas }, "pacote-roa", []);
    const bytes = arquivo!.bytes;
    expect(compararComGabarito(lerTabelaComChave(XLSX.read(bytes, { cellDates: true }), "TXT_DOC"), gabarito, { chave: "TXT_DOC", ignorar: ["IDE_RO_ANALITICO"] }).percentual).toBe(100);
    const tipos = auditarTiposROA(XLSX.read(bytes, { cellDates: false, cellNF: true }).Sheets["ROA"]!, destino.colunas, linhas.length, "v4 vigente");
    expect(tipos).toHaveLength(32); expect(tipos.every(t => t.status === "OK")).toBe(true);
    const excel = await prepararExcelCriticas(r, { contexto: "Pacote oficial ROA · v4 vigente", linhas });
    const wb = XLSX.read(excel); expect(XLSX.utils.sheet_to_json(wb.Sheets["Achados"]!)).toHaveLength(13);
    expect(XLSX.utils.sheet_to_json(wb.Sheets["Conciliação"]!)).toHaveLength(29);
    expect(XLSX.utils.sheet_to_json(wb.Sheets["Subtotais ODI"]!)).toHaveLength(17);
    expect(JSON.stringify({ linhas, fontes, op })).toBe(antes);
    if (process.env["ROA_CRITICAS_OUTPUT"]) { const dir = process.env["ROA_CRITICAS_OUTPUT"]!; mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "criticas-roa-pacote.xlsx"), excel); writeFileSync(join(dir, "resultado-pacote.json"), JSON.stringify({ r, avisos, tipos }, null, 2)); }
  });
});
