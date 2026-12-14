import { idFonte, type Fonte } from "./formatacao";

/** Arquivos enviados em partes ("movimento-obra-odi 1 e 2", "… 3") formam uma única origem. */
export type ResumoPartes = {
  base: string; arquivo: string; aba: string;
  partes: { arquivo: string; registros: number }[]; total: number;
  problema: string | null;
};

const EXT = /\.[a-z0-9]{2,5}$/i;
/** Nome-base de uma parte: sufixo numérico separado por espaço ("x 3", "x 4 e 5", "x (2)", "x parte 6"). Hífen não conta: "origem-51" não é parte de "origem". */
export function baseDaParte(arquivo: string): { base: string; ext: string; parte: boolean } {
  const ext = EXT.exec(arquivo)?.[0] ?? "";
  const nome = arquivo.slice(0, arquivo.length - ext.length).trim();
  const m = /^(.+?)(?:\s+(?:parte\s+)?\d+(?:\s*(?:e|,)\s*\d+)*|\s*\(\d+\))$/i.exec(nome);
  return m ? { base: m[1]!.trim(), ext, parte: true } : { base: nome, ext, parte: false };
}

const COLUNAS_CHAVE = ["chave_primaria"];
const txt = (v: unknown) => v == null ? "" : String(v).trim().toUpperCase();

/** Consolida partes do mesmo arquivo; valida cabeçalhos idênticos e chave repetida entre partes. */
export function consolidarPartes(fontes: Fonte[]): { fontes: Fonte[]; grupos: ResumoPartes[] } {
  const grupos = new Map<string, Fonte[]>();
  for (const f of fontes) {
    const b = baseDaParte(f.arquivo);
    const k = `${b.base.toLowerCase()}\u0001${b.ext.toLowerCase()}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }
  const saida: Fonte[] = [], resumos: ResumoPartes[] = [];
  for (const membros of grupos.values()) {
    const arquivos = new Set(membros.map((m) => m.arquivo));
    if (arquivos.size < 2 || !membros.some((m) => baseDaParte(m.arquivo).parte) || membros.length !== arquivos.size) { saida.push(...membros); continue; }
    const ordenados = [...membros].sort((a, b) => a.arquivo.localeCompare(b.arquivo, "pt-BR", { numeric: true }));
    const { base, ext } = baseDaParte(ordenados[0]!.arquivo);
    const arquivo = `${base}${ext}`, aba = ordenados[0]!.aba;
    const partes = ordenados.map((m) => ({ arquivo: m.arquivo, registros: m.linhas.length }));
    const total = partes.reduce((s, p) => s + p.registros, 0);
    const ref = ordenados[0]!.colunas;
    const diferentes = ordenados.slice(1).filter((m) => m.colunas.join("\u0001") !== ref.join("\u0001")).map((m) => {
      const faltam = ref.filter((c) => !m.colunas.includes(c)), sobram = m.colunas.filter((c) => !ref.includes(c));
      return `${m.arquivo}${faltam.length ? ` sem ${faltam.slice(0, 5).join(", ")}` : ""}${sobram.length ? ` com ${sobram.slice(0, 5).join(", ")} a mais` : ""}${!faltam.length && !sobram.length ? " com as colunas em outra ordem" : ""}`;
    });
    let problema: string | null = diferentes.length ? `Cabeçalhos diferentes entre as partes (referência: ${ordenados[0]!.arquivo}): ${diferentes.join("; ")}.` : null;
    if (!problema) {
      const chave = COLUNAS_CHAVE.find((c) => ref.includes(c));
      if (chave) {
        const visto = new Map<string, number>(); let repetidas = 0; const exemplos: string[] = [];
        ordenados.forEach((m, i) => {
          const daParte = new Set<string>();
          for (const l of m.linhas) {
            const k = txt(l[chave]); if (!k || daParte.has(k)) continue; daParte.add(k);
            const ant = visto.get(k);
            if (ant !== undefined && ant !== i) { repetidas++; if (exemplos.length < 10) exemplos.push(`${k} (${ordenados[ant]!.arquivo} e ${m.arquivo})`); }
            else visto.set(k, i);
          }
        });
        if (repetidas) problema = `${repetidas.toLocaleString("pt-BR")} valor(es) de ${chave} aparecem em mais de uma parte. Exemplos: ${exemplos.join("; ")}.`;
      }
    }
    resumos.push({ base, arquivo, aba, partes, total, problema });
    if (problema) continue;
    const linhas: Fonte["linhas"] = [], linhasExcel: number[] = [];
    let comNumeros = true;
    for (const m of ordenados) {
      for (const l of m.linhas) linhas.push(l);
      if (m.linhasExcel) for (const n of m.linhasExcel) linhasExcel.push(n); else comNumeros = false;
    }
    saida.push({ id: idFonte(arquivo, aba), arquivo, aba, colunas: [...ref], linhas, ...(comNumeros ? { linhasExcel } : {}), partes });
  }
  return { fontes: saida, grupos: resumos };
}
