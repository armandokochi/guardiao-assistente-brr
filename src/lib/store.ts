import { useEffect, useState } from "react";

export type Regra = { id: string; codigo: string; descricao: string; tipo: string; provisoria: boolean };
export type Analise = { id: string; data: string; arquivo: string; tipo: string; distribuidora: string; linhas: number; resultado: string };

export const REGRAS_EXEMPLO: Regra[] = [
  { id: "r1", codigo: "RN-EX01", descricao: "Toda obra deve ter número da ODI preenchido e único.", tipo: "Todos", provisoria: true },
  { id: "r2", codigo: "RN-EX02", descricao: "Valores contábeis não podem ser negativos.", tipo: "Todos", provisoria: true },
  { id: "r3", codigo: "RN-EX03", descricao: "Obra em curso com data de início há mais de 24 meses deve ser sinalizada.", tipo: "Obras em Curso", provisoria: true },
  { id: "r4", codigo: "RN-EX04", descricao: "Ativo deve possuir TUC e etiqueta informados.", tipo: "AIS", provisoria: true },
  { id: "r5", codigo: "RN-EX05", descricao: "Data de unitização não pode ser anterior à data de início da obra.", tipo: "Obras Encerradas (ODI)", provisoria: true },
];

function useLocal<T>(chave: string, inicial: T) {
  const [valor, setValor] = useState<T>(inicial);
  useEffect(() => {
    const salvo = localStorage.getItem(chave);
    if (salvo) setValor(JSON.parse(salvo));
  }, [chave]);
  const salvar = (v: T) => {
    setValor(v);
    localStorage.setItem(chave, JSON.stringify(v));
  };
  return [valor, salvar] as const;
}

export const useRegras = () => useLocal<Regra[]>("gab.regras", REGRAS_EXEMPLO);
export const useAnalises = () => useLocal<Analise[]>("gab.analises", []);

export const regrasParaTexto = (regras: Regra[], tipo: string) =>
  regras
    .filter((r) => r.tipo === "Todos" || r.tipo === tipo)
    .map((r) => `${r.codigo}: ${r.descricao}`)
    .join("\n");
