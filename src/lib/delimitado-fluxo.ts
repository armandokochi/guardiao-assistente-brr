import { nomesCabecalho } from "./sinonimos-vinculo";
import type { AbaFluxo, Linha, LoteFluxo } from "./xlsx-fluxo";

/**
 * Leitor de CSV/TXT por fluxo: decodifica em blocos e separa linhas respeitando aspas.
 * Alternativa para extrações acima do limite de leitura do XLSX. Valores ficam como
 * texto (zeros à esquerda preservados); vazio vira null.
 */
export async function lerDelimitadoFluxo(arquivo: Blob, aba: string, aoLote: (l: LoteFluxo) => void, opcoes: { tamanhoLote?: number; aoProgresso?: (n: number) => void } = {}): Promise<AbaFluxo[]> {
  const tamLote = opcoes.tamanhoLote ?? 20000;
  const inicio = new Uint8Array(await arquivo.slice(0, 4).arrayBuffer());
  const codificacao = inicio[0] === 0xff && inicio[1] === 0xfe ? "utf-16le" : inicio[0] === 0xfe && inicio[1] === 0xff ? "utf-16be" : await utf8Valido(arquivo) ? "utf-8" : "windows-1252";
  const dec = new TextDecoder(codificacao);
  let sep = "", chaves: string[] = [], temCabecalho = false, registros = 0, numLinha = 0;
  let lote: Linha[] = [], loteN: number[] = [];
  let campo = "", campos: string[] = [], aspas = false, primeiro = true;
  const emitir = () => { if (lote.length) { aoLote({ aba, colunas: chaves, linhas: lote, linhasExcel: loteN }); registros += lote.length; opcoes.aoProgresso?.(registros); lote = []; loteN = []; } };
  const fecharLinha = () => {
    campos.push(campo); campo = ""; numLinha++;
    const vals = campos; campos = [];
    if (!temCabecalho) {
      if (vals.every((v) => !v.trim())) return;
      chaves = nomesCabecalho(vals.map((v) => v.trim() || null));
      temCabecalho = true; return;
    }
    if (vals.every((v) => v === "")) return;
    const o: Linha = {};
    chaves.forEach((k, i) => { const v = vals[i]; o[k] = v === undefined || v === "" ? null : v; });
    lote.push(o); loteN.push(numLinha);
    if (lote.length >= tamLote) emitir();
  };
  const processar = (t: string) => {
    if (primeiro) {
      t = t.replace(/^\uFEFF/, "");
      const linha1 = t.split(/\r?\n/, 1)[0] ?? "";
      const contagem = ["\t", ";", ","].map((s) => [s, linha1.split(s).length - 1] as const).sort((a, b) => b[1] - a[1]);
      sep = contagem[0]![1] > 0 ? contagem[0]![0] : ";";
      primeiro = false;
    }
    for (let i = 0; i < t.length; i++) {
      const ch = t[i]!;
      if (aspas) {
        if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += ch;
      } else if (ch === '"' && campo === "") aspas = true;
      else if (ch === sep) { campos.push(campo); campo = ""; }
      else if (ch === "\n") { if (campo.endsWith("\r")) campo = campo.slice(0, -1); fecharLinha(); }
      else campo += ch;
    }
  };
  const leitor = arquivo.stream().getReader();
  for (;;) { const { done, value } = await leitor.read(); if (done) break; processar(dec.decode(value, { stream: true })); }
  processar(dec.decode());
  if (campo || campos.length) { if (campo.endsWith("\r")) campo = campo.slice(0, -1); fecharLinha(); }
  emitir();
  return [{ aba, colunas: chaves, registros, temCabecalho }];
}

async function utf8Valido(arquivo: Blob) {
  const dec = new TextDecoder("utf-8", { fatal: true });
  const leitor = arquivo.stream().getReader();
  try {
    for (;;) { const { done, value } = await leitor.read(); if (done) break; dec.decode(value, { stream: true }); }
    dec.decode(); return true;
  } catch { return false; } finally { leitor.releaseLock(); }
}
