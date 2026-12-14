import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ResultadoCriticasRoa as Resultado } from "@/lib/criticas-roa";

vi.mock("@tanstack/react-router", () => ({ getRouteApi: () => ({
  useSearch: () => search,
  useNavigate: () => ({ search: mudar }: { search: (s: typeof search) => typeof search }) => { search = mudar(search); atualizar?.(); },
}) }));
vi.mock("@/lib/exportar-criticas-roa", () => ({ prepararExcelCriticas: vi.fn(async () => new Uint8Array([1, 2])), baixarExcelCriticas: vi.fn() }));
import { ResultadoCriticasRoa } from "@/components/ResultadoCriticasRoa";
import { prepararExcelCriticas, baixarExcelCriticas } from "@/lib/exportar-criticas-roa";
let search: { crBusca?: string; crRegra?: string; crSeveridade?: string; crCampo?: string; crVisao?: string; crPagina?: number } = {};
let atualizar: (() => void) | undefined;
const resultado: Resultado = {
  achados: Array.from({ length: 65 }, (_, i) => ({ regra_codigo: i === 64 ? "ROA-C5" : "ROA-C1", severidade: i === 64 ? "Média" : "Alta", linha: i, coluna: i === 64 ? "COD_ITEM" : "VL_TOT", valor_original: null, valor_sugerido: null, comentario: `Comentário completo ${i + 1}`, origem: "automatica" })),
  obras: Array.from({ length: 61 }, (_, i) => ({ obra: `OBRA-${i + 1}`, roa: 12.34, origem: 0, diferenca: 12.34, saldo: null, fechada: false })),
  naoExecutadas: [{ codigo: "C7", motivo: "Falta a coluna de complemento do movimento" }],
};
const contexto = { contexto: "Teste ROA", linhas: Array.from({ length: 65 }, (_, i) => ({ TXT_DOC: `DOC-${i + 1}` })) };
function Tela({ valor = resultado }: { valor?: Resultado }) { const [, atualizarEstado] = useState(0); atualizar = () => atualizarEstado(n => n + 1); return <ResultadoCriticasRoa resultado={valor} contexto={contexto} />; }
function abrir(valor?: Resultado) { render(<Tela {...(valor ? { valor } : {})} />); fireEvent.click(screen.getByRole("button", { name: "Ver críticas completas" })); return within(screen.getByRole("dialog")); }
afterEach(() => { cleanup(); search = {}; atualizar = undefined; vi.clearAllMocks(); });

describe("Consulta completa antes da aprovação", () => {
  it("pagina todos os achados, incluindo o 65º, sem montar a lista inteira", () => {
    const d = abrir();
    expect(d.getAllByRole("row")).toHaveLength(51);
    expect(d.queryByText("Comentário completo 65")).not.toBeInTheDocument();
    fireEvent.click(d.getByRole("button", { name: "Próxima página" }));
    expect(d.getByText("Comentário completo 65")).toBeInTheDocument();
    expect(d.getByText("DOC-65")).toBeInTheDocument();
    expect(d.getByRole("button", { name: "Próxima página" })).toBeDisabled();
    expect(search.crPagina).toBe(2);
  });
  it("filtra por regra, severidade, campo e busca; nova consulta volta à primeira página", () => {
    const d = abrir();
    fireEvent.click(d.getByRole("button", { name: "Próxima página" }));
    fireEvent.change(d.getByLabelText("Regra", { exact: true }), { target: { value: "ROA-C5" } });
    fireEvent.change(d.getByLabelText("Severidade", { exact: true }), { target: { value: "Média" } });
    fireEvent.change(d.getByLabelText("Campo", { exact: true }), { target: { value: "COD_ITEM" } });
    fireEvent.change(d.getByLabelText("Buscar", { exact: true }), { target: { value: "DOC-65" } });
    expect(d.getAllByRole("row")).toHaveLength(2);
    expect(d.getByText("Comentário completo 65")).toBeInTheDocument();
    expect(search.crPagina).toBe(1);
    fireEvent.change(d.getByLabelText("Buscar"), { target: { value: "não existe" } });
    expect(d.getByText("Nenhum resultado nesta consulta.")).toBeInTheDocument();
  });
  it("acessa a 61ª obra e os motivos das críticas não executadas", () => {
    const d = abrir();
    fireEvent.change(d.getByLabelText("Consulta"), { target: { value: "obras" } });
    fireEvent.click(d.getByRole("button", { name: "Próxima página" }));
    expect(d.getByText("OBRA-61")).toBeInTheDocument();
    fireEvent.change(d.getByLabelText("Consulta"), { target: { value: "naoExecutadas" } });
    expect(d.getByRole("cell", { name: "Falta a coluna de complemento do movimento" })).toBeInTheDocument();
  });
  it("prepara o Excel integral mesmo com filtros ativos; baixar é ação explícita e não aprovação", async () => {
    search = { crRegra: "ROA-C5", crPagina: 2 };
    render(<Tela />);
    fireEvent.click(screen.getByRole("button", { name: "Exportar críticas em Excel" }));
    fireEvent.click(await screen.findByRole("button", { name: "Baixar Excel completo" }));
    expect(prepararExcelCriticas).toHaveBeenCalledWith(resultado, contexto);
    expect(baixarExcelCriticas).toHaveBeenCalledOnce();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
  it("permite consultar resultados vazios e mantém a indicação de não executada", () => {
    render(<Tela valor={{ achados: [], obras: [], naoExecutadas: resultado.naoExecutadas }} />);
    fireEvent.click(screen.getByRole("button", { name: "Expandir críticas" }));
    expect(screen.getByText("C7: Falta a coluna de complemento do movimento")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver críticas completas" }));
    const d = within(screen.getByRole("dialog"));
    expect(d.getByText("Nenhum resultado nesta consulta.")).toBeInTheDocument();
  });
});
it("achado agregado não usa linha 1/TXT_DOC/valor fictício e ODI expande sub-obras", () => {
  const d = abrir({ achados: [{ regra_codigo: "ROA-C1", severidade: "Alta", linha: null, escopo: "obra", identificacao: "001-02", coluna: "", valor_original: null, valor_sugerido: null, comentario: "Diferença agregada", origem: "automatica" }], obras: [{ obra: "001-02", odi: "001", roa: 100, origem: 99, diferenca: 1, referenciaAssinada: -99, saldo: 1, fechada: false, mistoDC: true }], naoExecutadas: [] });
  expect(d.queryByText("DOC-1")).not.toBeInTheDocument();
  expect(d.getByRole("cell", { name: /^obra$/ })).toBeInTheDocument();
  const row = d.getByRole("row", { name: /Diferença agregada/ });
  expect(within(row).getAllByRole("cell").slice(4, 8).map(c => c.textContent)).toEqual(["—", "—", "", "—"]);
  fireEvent.change(d.getByLabelText("Consulta"), { target: { value: "odis" } });
  expect(d.getByText(/ODI 001 · 0\/1 sub-obras/)).toBeInTheDocument();
  expect(d.getByRole("cell", { name: "001-02" })).toBeInTheDocument();
});
it("consulta o resultado real sem C8 e filtra somente as datas inválidas sem mudar os totais", async () => {
  const { criticasRoa } = await import("@/lib/criticas-roa");
  const linhas = [45300, null, "inválida"].map((d, i) => ({ IDE_RO_ANALITICO: i + 1, CD_ODI: "926", CD_SUBODI: "926-399", VL_TOT: 10, DT_LCMTO: d }));
  const antes = JSON.stringify(linhas);
  const r = criticasRoa(linhas, ["IDE_RO_ANALITICO", "CD_ODI", "CD_SUBODI", "VL_TOT", "DT_LCMTO"]);
  const d = abrir(r);
  expect(d.queryByRole("option", { name: "ROA-C8" })).not.toBeInTheDocument();
  fireEvent.change(d.getByLabelText("Regra", { exact: true }), { target: { value: "ROA-DATA" } });
  expect(d.getAllByRole("row")).toHaveLength(3);
  expect(d.getAllByRole("cell", { name: "ROA: DT_LCMTO ausente ou inválida." })).toHaveLength(2);
  expect(JSON.stringify(linhas)).toBe(antes);
});
