import { it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lerLayoutArquivo } from "@/lib/layout-aneel";
import { gerarArquivosPorFluxo } from "@/lib/envio-processamento";
import { partesCompactadas } from "@/lib/processamento-compacto";
const MB = (b: number) => Math.round(b / 2 ** 20);
let pico = 0; const amostrar = () => { const h = process.memoryUsage().heapUsed; if (h > pico) pico = h; };
const linha = (i: number, cols: string[]) => { const o: Record<string, unknown> = {}; for (const [k, c] of cols.entries()) o[c] = k % 3 ? `V${(i * 7 + k) % 9973}` : i * 1.0 + k; return o; };
it.skip("memória: lote inteiro x só o grupo", () => {
  const cols = Array.from({ length: 22 }, (_, i) => `c${i}`);
  for (const [rot, n] of [["só grupo (maior: 798.016 + 595.673 fixas)", 798_016 + 595_673], ["lote inteiro (3.253.840 + 595.673)", 3_253_840 + 595_673]] as const) {
    (globalThis as { gc?: () => void }).gc?.(); const a = process.memoryUsage().heapUsed;
    const ls: unknown[] = []; for (let i = 0; i < n; i++) ls.push(linha(i, cols));
    console.log(`MEDICAO ${rot}: +${MB(process.memoryUsage().heapUsed - a)} MB`); ls.length = 0;
  }
}, 600_000);
it("download parte a parte de 3.253.840 linhas", async () => {
  const dir = join(__dirname, "fixtures/pacote/PARA/PARA_ROA_TEMPLATE_vazio.xlsx");
  const bytes = readFileSync(dir); const modelo = new Uint8Array(bytes);
  const layout = (await lerLayoutArquivo(({ name: "m.xlsx", arrayBuffer: async () => modelo.buffer } as File))).filter((a) => a.aba === "ROA");
  const cols = layout[0]!.colunas.map((c) => c.codigo);
  const N = 3_253_840, blocos: Uint8Array[] = [];
  for (let i = 0; i < N; i += 50_000) { const ls = []; for (let k = i; k < Math.min(N, i + 50_000); k++) { const o = linha(k, cols); o["IDE_RO_ANALITICO"] = k + 1; o["VL_TOT"] = 1.25; ls.push(o); } blocos.push(...partesCompactadas(ls as never)); }
  (globalThis as { gc?: () => void }).gc?.(); const base = process.memoryUsage().heapUsed; pico = base;
  const t = setInterval(amostrar, 200); const ini = Date.now();
  const buscar = (async (u: string) => new Response(blocos[Number(u.slice(1))] as BodyInit)) as typeof fetch;
  const arqs = await gerarArquivosPorFluxo(modelo, layout, [{ aba: "ROA", url: "m", partes: blocos.map((_, i) => `p${i}`) }], "razao-analitico", [], { porArquivo: 1_000_000, validar: { aba: "ROA" }, buscar, progresso: amostrar });
  clearInterval(t);
  console.log(`MEDICAO download: ${arqs.length} arquivos (${arqs.map((a) => `${a.nome} ${MB(a.bytes.length)} MB`).join(", ")}), ${Math.round((Date.now() - ini) / 1000)} s, pico +${MB(pico - base)} MB acima da base`);
}, 3_000_000);
