import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calcularValidacao, ErroValidacao, MENSAGEM_SEM_MEMORIA, validarEmSegundoPlano, memoriaParaValidar, type EntradaValidacao } from "@/lib/validacao-formatacao";
import { colunasDaValidacao, criarReceptorValidacao, ehErroMemoria, montarTabelas, type DoWorker, type ParaWorker } from "@/lib/validacao-blocos";
import { consolidar, lerFontes, type Fonte } from "@/lib/formatacao";
import { criticasRoa, colunasUsadasPorArquivo } from "@/lib/criticas-roa";
import { lerLayoutArquivo, type AbaLayout } from "@/lib/layout-aneel";
import { tabelaNatureza, tabelaUnidade, lerPlanilhaDominio } from "@/lib/dominios";
import { aplicarPerfil, reconhecer } from "@/lib/perfis";
import { NOME_PERFIL_ROA, PERFIL_ROA_PADRAO } from "@/lib/perfil-roa-padrao";
import { medirCobertura } from "@/lib/entregas";
import { PADRAO_ROA, type VazioEsperado } from "@/lib/criticas-config";

const campos = ["CD_ODI", "CD_SUBODI", "VL_TOT", "DT_LCMTO", "CD_NG", "COD_ITEM"];
const entrada: EntradaValidacao = {
  fontes: [{ id: "base", arquivo: "movimento.xlsx", aba: "DE", colunas: [...campos, "SOBRA"], linhas: [
    { CD_ODI: "1", CD_SUBODI: "1-1", VL_TOT: 10, DT_LCMTO: null, CD_NG: "1", COD_ITEM: null, SOBRA: "x" },
    { CD_ODI: "1", CD_SUBODI: "1-1", VL_TOT: 20, DT_LCMTO: 45300, CD_NG: "3", COD_ITEM: "123", SOBRA: "y" },
    { CD_ODI: "2", CD_SUBODI: "2-1", VL_TOT: -5, DT_LCMTO: 45301, CD_NG: "1", COD_ITEM: "9", SOBRA: "z" },
  ] }],
  juncao: { base: "base", ligacoes: [] },
  mapa: campos.map(codigo => ({ codigo, origem: { fonte: "base", coluna: codigo }, semValorSaida: "N/A" })),
  destino: { aba: "ROA", titulo: "ROA", colunas: campos.map(codigo => ({ codigo, nome: codigo })) },
  dominios: [], roa: true, opcoes: {},
};

/** Worker simulado que roda o receptor real, com cópia estruturada e entrega assíncrona como no navegador. */
function workerEmProcesso(falha?: (m: ParaWorker) => void) {
  const postados: ParaWorker[] = [], devolvidos: DoWorker[] = [];
  let emVoo = 0, maxEmVoo = 0;
  const w = {
    onmessage: null as ((e: MessageEvent<DoWorker>) => void) | null,
    onerror: null as ((e: ErrorEvent) => void) | null,
    onmessageerror: null as ((e: MessageEvent) => void) | null,
    terminate: vi.fn(),
    postMessage: vi.fn((m: ParaWorker) => {
      falha?.(m);
      const copia = structuredClone(m); postados.push(copia);
      if (m.tipo === "bloco" || m.tipo === "inicio") { emVoo++; maxEmVoo = Math.max(maxEmVoo, emVoo); }
      setTimeout(() => receber(copia));
    }),
  };
  const receber = criarReceptorValidacao((m) => {
    if (m.tipo === "recebido") emVoo--;
    const copia = structuredClone(m); devolvidos.push(copia);
    setTimeout(() => w.onmessage?.({ data: copia } as MessageEvent<DoWorker>));
  });
  return { w, postados, devolvidos, maxEmVoo: () => maxEmVoo };
}
const semMemoria = () => null;
afterEach(() => vi.unstubAllGlobals());

describe("colunas usadas", () => {
  it("envia só as colunas citadas pela configuração e mantém auxiliares inteiras", () => {
    const aux = { arquivo: "origem-65.xlsx", colunas: ["codreg_ano", "numobra", "vallct_lct", "outra"], linhas: [{ codreg_ano: "1", numobra: "1", vallct_lct: 10, outra: "a" }] };
    const e = { ...entrada, opcoes: { movimento: entrada.fontes[0]!, origem65: aux } };
    const { tabelas, movimentoDaFonte } = montarTabelas(e, colunasDaValidacao(e));
    expect(tabelas[0]!.meta.dados["colunas"]).toEqual(campos);
    expect(tabelas[0]!.colunas).toEqual(campos);
    expect(movimentoDaFonte).toBe(0); // o movimento que é a própria fonte não viaja duas vezes
    expect(tabelas).toHaveLength(2);
    expect(tabelas[1]!.meta.papel).toEqual({ opcao: "origem65" });
    expect(tabelas[1]!.colunas).toBeNull();
    expect(tabelas[1]!.meta.dados["colunas"]).toEqual(aux.colunas);
  });
  it("mantém as referências do movimento usadas pelas críticas", () => {
    const usadas = colunasDaValidacao({ ...entrada, opcoes: { referenciasMovimento: { chave: "CHAVE_X", complemento: "COMPL_Y", chaveRoa: "TXT_DOC" } } });
    expect([...usadas]).toEqual(expect.arrayContaining(["CHAVE_X", "COMPL_Y", "CD_ODI", "VL_TOT"]));
    expect(usadas.has("SOBRA")).toBe(false);
  });
});

describe("blocos entre a página e o segundo plano", () => {
  it("envia e recebe em blocos, um por vez, e confere as contagens", async () => {
    const sim = workerEmProcesso();
    const progresso = vi.fn();
    const r = await validarEmSegundoPlano(entrada, progresso, new AbortController().signal, { bloco: 2, criarWorker: () => sim.w, memoria: semMemoria });
    const blocosIda = sim.postados.filter(m => m.tipo === "bloco");
    expect(blocosIda.map(b => b.tipo === "bloco" && b.linhas.length)).toEqual([2, 1]);
    expect(blocosIda.every(b => b.tipo === "bloco" && b.linhas.every(l => !("SOBRA" in l)))).toBe(true);
    expect(sim.maxEmVoo()).toBe(1);
    const blocosVolta = sim.devolvidos.filter(m => m.tipo === "bloco" && m.campo === "linhas");
    expect(blocosVolta.map(b => b.tipo === "bloco" && b.itens.length)).toEqual([2, 1]);
    expect(r).toEqual(calcularValidacao(entrada));
    const etapas = progresso.mock.calls.map(([e]) => e);
    expect(etapas).toContain("Enviando ao segundo plano só as colunas usadas: 3 de 3 linhas…");
    expect(etapas).toContain("Recebendo o resultado: 3 de 3 linhas…");
    expect(sim.w.terminate).toHaveBeenCalledOnce();
  });
  it("preserva a linha original do Excel (__rowNum__) e linhasExcel nos avisos", async () => {
    const linhas = entrada.fontes[0]!.linhas.map((l, i) => Object.defineProperty({ ...l }, "__rowNum__", { value: i + 4, enumerable: false }));
    const e = { ...entrada, fontes: [{ ...entrada.fontes[0]!, linhas }] };
    const sim = workerEmProcesso();
    expect(await validarEmSegundoPlano(e, vi.fn(), new AbortController().signal, { bloco: 2, criarWorker: () => sim.w, memoria: semMemoria })).toEqual(calcularValidacao(e));
  });
  it("resultado incompleto é recusado, sem conclusão", async () => {
    const sim = workerEmProcesso();
    const original = sim.w.onmessage;
    const p = validarEmSegundoPlano(entrada, vi.fn(), new AbortController().signal, { bloco: 2, criarWorker: () => sim.w, memoria: semMemoria });
    const tratar = sim.w.onmessage!;
    expect(original).toBeNull();
    sim.w.onmessage = (ev) => tratar(ev.data.tipo === "concluido" ? { data: { ...ev.data, totais: { ...ev.data.totais, saida: { ...ev.data.totais.saida, linhas: 99 } } } } as unknown as MessageEvent<DoWorker> : ev);
    await expect(p).rejects.toThrow("O resultado chegou incompleto");
  });
  it("cancelamento encerra o trabalho e rejeita", async () => {
    const sim = workerEmProcesso();
    const controle = new AbortController();
    const p = validarEmSegundoPlano(entrada, vi.fn(), controle.signal, { bloco: 1, criarWorker: () => sim.w, memoria: semMemoria });
    controle.abort();
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
    expect(sim.w.terminate).toHaveBeenCalled();
  });
});

describe("falta de memória", () => {
  it("cópia recusada pelo navegador vira aviso de memória, sem cálculo na página", async () => {
    const sim = workerEmProcesso((m) => { if (m.tipo === "bloco") throw new DOMException("Failed to execute 'postMessage' on 'Worker': Data cannot be cloned, out of memory.", "DataCloneError"); });
    const p = validarEmSegundoPlano(entrada, vi.fn(), new AbortController().signal, { bloco: 2, criarWorker: () => sim.w, memoria: semMemoria });
    await expect(p).rejects.toMatchObject({ memoria: true, message: MENSAGEM_SEM_MEMORIA });
    expect(sim.w.terminate).toHaveBeenCalled();
  });
  it("estimativa acima da memória da aba não abre o segundo plano", async () => {
    const criar = vi.fn();
    const p = validarEmSegundoPlano(entrada, vi.fn(), new AbortController().signal, { criarWorker: criar, memoria: () => ({ usado: 4_000 * 1048576, limite: 4_192 * 1048576 }) });
    await expect(p).rejects.toBeInstanceOf(ErroValidacao);
    await expect(p).rejects.toMatchObject({ memoria: true, paginaArriscada: true }); // 4.000 de 4.192 MB: nem a página comporta
    expect(criar).not.toHaveBeenCalled();
  });
  it("estima memória por células e linhas", () => {
    expect(memoriaParaValidar(1, 1, 1, 1, null, null).cabe).toBe(true);
    // Medido: grupo de 813.460 linhas (34 colunas usadas) com 727 MB em uso passou; 3.253.840 de uma vez fechou a aba nos dois caminhos.
    const grupo = memoriaParaValidar(813_460 * 34, 813_460, 813_460 * 32, 813_460, 727 * 1048576, 4_192 * 1048576);
    expect(grupo.cabe).toBe(true);
    expect(grupo.cabeNaPagina).toBe(true);
    const inteiro = memoriaParaValidar(3_253_840 * 34, 3_253_840, 3_253_840 * 32, 3_253_840, 2_803 * 1048576, 4_192 * 1048576);
    expect(inteiro.cabe).toBe(false);
    expect(inteiro.cabeNaPagina).toBe(false);
  });
  it("erros do segundo plano: memória é distinguida de erro de configuração", async () => {
    expect(ehErroMemoria(new RangeError("Array buffer allocation failed"))).toBe(true);
    expect(ehErroMemoria(new DOMException("Data cannot be cloned, out of memory.", "DataCloneError"))).toBe(true);
    expect(ehErroMemoria(new Error("Escolha a planilha base da junção."))).toBe(false);
    const sim = workerEmProcesso();
    const p = validarEmSegundoPlano({ ...entrada, juncao: { base: "ausente", ligacoes: [] } }, vi.fn(), new AbortController().signal, { criarWorker: () => sim.w, memoria: semMemoria });
    await expect(p).rejects.toMatchObject({ memoria: false, message: "Escolha a planilha base da junção." });
    expect(sim.devolvidos.some(m => m.tipo === "concluido")).toBe(false);
  });
  it("falha inesperada do worker com sinal de memória oferece a alternativa", async () => {
    const sim = workerEmProcesso();
    const p = validarEmSegundoPlano(entrada, vi.fn(), new AbortController().signal, { criarWorker: () => sim.w, memoria: semMemoria });
    sim.w.onerror?.({ message: "Uncaught RangeError: Invalid array length", preventDefault: () => {} } as unknown as ErrorEvent);
    await expect(p).rejects.toMatchObject({ memoria: true });
  });
});

describe("handler real do worker", () => {
  it("responde pelo protocolo em blocos", async () => {
    const enviar = vi.fn();
    const escopo = { postMessage: enviar, onmessage: null as ((e: { data: ParaWorker }) => void) | null };
    vi.stubGlobal("self", escopo);
    await import("@/lib/validacao-formatacao.worker");
    const e = { ...entrada, fontes: [{ ...entrada.fontes[0]!, colunas: campos, linhas: entrada.fontes[0]!.linhas.map(({ SOBRA: _, ...l }) => l) }] };
    escopo.onmessage?.({ data: { tipo: "inicio", inicio: { juncao: e.juncao, mapa: e.mapa, destino: e.destino, dominios: [], roa: true, opcoes: {}, bloco: 10, tabelas: [{ papel: { fonte: 0 }, dados: { id: "base", arquivo: "movimento.xlsx", aba: "DE", colunas: campos }, total: 3, excel: false }] } } });
    escopo.onmessage?.({ data: { tipo: "bloco", tabela: 0, linhas: e.fontes[0]!.linhas } });
    escopo.onmessage?.({ data: { tipo: "fim" } });
    await vi.waitFor(() => expect(enviar.mock.calls.some(([m]) => m.tipo === "bloco")).toBe(true));
    expect(enviar.mock.calls.slice(0, 4).map(([m]) => m)).toEqual([{ tipo: "recebido" }, { tipo: "recebido" }, { tipo: "progresso", etapa: "Preparando os dados para validação…" }, { tipo: "progresso", etapa: "Executando críticas sobre todas as linhas…" }]);
  });
});

// ---------- Paridade com a prévia nos arquivos do pacote ----------
const fi = (p: string) => new Uint8Array(readFileSync(join(__dirname, "fixtures", p)));
const file = (p: string) => ({ name: p.split("/").pop()!, arrayBuffer: async () => fi(p).buffer }) as File;
let real: EntradaValidacao;
beforeAll(async () => {
  const fontes: Fonte[] = (await Promise.all(["origem-65", "movimento-obra-odi", "materiais", "origem-86", "origem-51"].map(n => lerFontes(file(`pacote/DE/${n}.xlsx`))))).flat();
  const destino: AbaLayout = (await lerLayoutArquivo(file("pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx"))).find(a => a.aba === "ROA")!;
  const dominio = [{ ...tabelaNatureza(lerPlanilhaDominio(fi("natureza.csv"), "natureza.csv"), "natureza.csv"), id: "nat" }, { ...tabelaUnidade(lerPlanilhaDominio(fi("unidade-medida.xlsb"), "unidade-medida.xlsb", "Planilha2"), "unidade-medida.xlsb"), id: "um" }];
  const cfg = aplicarPerfil(NOME_PERFIL_ROA, PERFIL_ROA_PADRAO, reconhecer(PERFIL_ROA_PADRAO, fontes, ["origem-51.xlsx"]), fontes, destino, dominio);
  const fonte = (n: string) => fontes.find(f => f.arquivo === `${n}.xlsx`)!;
  const nomes = [...new Set(fontes.map(f => f.arquivo))];
  real = { fontes, juncao: cfg.juncao, mapa: cfg.mapa, destino, dominios: dominio, roa: true, opcoes: {
    origem65: fonte("origem-65"), materiais: fonte("materiais"), movimento: fonte("movimento-obra-odi"), natureza: dominio[0]!,
    arquivosRecebidos: nomes.map(arquivo => ({ arquivo, colunas: fontes.find(f => f.arquivo === arquivo)!.colunas })),
  } };
});
describe("resultado igual ao da prévia (pacote real)", () => {
  it("mesmas linhas, avisos, críticas e contagens da prévia, com blocos pequenos", async () => {
    const sim = workerEmProcesso();
    const r = await validarEmSegundoPlano(real, vi.fn(), new AbortController().signal, { bloco: 97, criarWorker: () => sim.w, memoria: semMemoria });
    // Prévia: o mesmo cálculo de `gerar()` na página, com todas as colunas.
    const { rastros: _, ...previa } = consolidar(real.fontes, real.juncao, real.mapa, real.destino, { dominios: real.dominios ?? [] });
    const criticas = criticasRoa(previa.linhas, real.destino.colunas.map(c => c.codigo), { ...real.opcoes, arquivosEsperados: colunasUsadasPorArquivo([...new Set(real.fontes.map(f => f.arquivo))], real.juncao, real.mapa) });
    expect(r.saida.linhas.length).toBeGreaterThan(97);
    expect(r.saida.linhas).toEqual(previa.linhas);
    expect(r.saida.avisos).toEqual(previa.avisos);
    expect(r.saida.semMapeamento).toEqual(previa.semMapeamento);
    expect(r.saida.semLigacao).toBe(previa.semLigacao);
    expect(r.resultado).toEqual(criticas);
    expect(r).toEqual(calcularValidacao(real));
    const porRegra = (x: typeof criticas) => Object.entries(x.achados.reduce<Record<string, number>>((t, a) => ({ ...t, [a.regra_codigo]: (t[a.regra_codigo] ?? 0) + 1 }), {})).sort();
    expect(porRegra(r.resultado!)).toEqual(porRegra(criticas));
    expect(r.resultado!.obras).toHaveLength(criticas.obras.length);
    // Só colunas usadas viajaram, e o movimento (que é fonte) não foi duplicado.
    const ida = sim.postados.find(m => m.tipo === "inicio");
    const mov = real.fontes.find(f => f.arquivo === "movimento-obra-odi.xlsx")!;
    const metaMov = ida?.tipo === "inicio" ? ida.inicio.tabelas.find(t => t.dados["arquivo"] === mov.arquivo) : undefined;
    expect((metaMov?.dados["colunas"] as string[]).length).toBeLessThan(mov.colunas.length);
    expect(ida?.tipo === "inicio" && ida.inicio.movimentoDaFonte).toBe(real.fontes.indexOf(mov));
  });
  it("cobertura com vazios esperados (padrão e configurados) é idêntica à da prévia", async () => {
    const sim = workerEmProcesso();
    const r = await validarEmSegundoPlano(real, vi.fn(), new AbortController().signal, { bloco: 500, criarWorker: () => sim.w, memoria: semMemoria });
    const previa = consolidar(real.fontes, real.juncao, real.mapa, real.destino, { dominios: real.dominios ?? [] }).linhas;
    const configurados: VazioEsperado[] = [...(PADRAO_ROA.vaziosEsperados ?? []),
      { campos: ["COD_UAR"], quando: { coluna: "CD_NG", operador: "diferente", valores: ["1"] }, motivo: "Tela" },
      { campos: ["CD_CA"], quando: { coluna: "CD_NG", operador: "diferente", valores: ["3", "4"] }, motivo: "Tela" }];
    for (const regras of [undefined, PADRAO_ROA.vaziosEsperados, configurados]) {
      const a = medirCobertura(real.destino, r.saida.linhas, undefined, undefined, regras);
      expect(a).toEqual(medirCobertura(real.destino, previa, undefined, undefined, regras));
    }
    expect(medirCobertura(real.destino, r.saida.linhas, undefined, undefined, configurados).vaziosEsperados).toBeGreaterThan(0);
  });
});
