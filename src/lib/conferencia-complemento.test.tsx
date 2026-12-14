import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConferenciaComplemento } from "@/components/ConferenciaComplemento";
import type { ResumoComplemento } from "@/lib/formatacao";

const resumo = (c: number): ResumoComplemento => ({ colunasChave: ["TXT_DOC"], gerados: ["IDE_RO_ANALITICO"], preservadas: 2786, adicionadas: 38942, conflitos: c, porColuna: c ? { VL_TOT: c } : {}, amostra: c ? [{ chave: "X · Principal", coluna: "VL_TOT", aprovado: 3100, novo: 3100.01 }] : [], pendentes: c ? [{ chave: "X · Principal", coluna: "VL_TOT", aprovado: 100.5, novo: 0 }] : [], excedeLimite: false, decididos: [], decisoesDesatualizadas: 0, chaveDuplicada: { aprovada: 0, nova: 0, exemplos: [] }, chaveVazia: { aprovada: 0, nova: 0 }, sequencia: [{ coluna: "IDE_RO_ANALITICO", inicioNovas: 2787, fim: 41728 }], problemasSequencia: [] });

describe("conferência antes de salvar", () => {
  it("mostra preservadas, novas e numeração e libera confirmar sem conflito", () => {
    render(<ConferenciaComplemento conferencia={{ resumo: resumo(0), bloqueio: "", envio: { id: "a", partes: 1 }, nome: "n" }} ocupado={false} onConfirmar={vi.fn()} onCancelar={vi.fn()} />);
    expect(screen.getByText(/2\.786 linha\(s\) já aprovada\(s\) preservada\(s\) · 38\.942 nova\(s\) adicionada\(s\) · 0 conflito/)).toBeTruthy();
    expect(screen.getByText(/novas de 2\.787 a 41\.728/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirmar e salvar" })).toBeTruthy();
  });
  it("com conflito real não oferece confirmar e mostra aprovado × novo", () => {
    render(<ConferenciaComplemento conferencia={{ resumo: resumo(1), bloqueio: "Conflito em 1 valor(es)", envio: null, nome: "n" }} ocupado={false} onConfirmar={vi.fn()} onCancelar={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Confirmar e salvar" })).toBeNull();
    expect(screen.getByText("3100.01")).toBeTruthy();
  });
  it("conflito decidível exige marcar 'usar valor da origem' com motivo antes de confirmar", () => {
    const onConfirmar = vi.fn();
    render(<ConferenciaComplemento conferencia={{ resumo: resumo(1), bloqueio: "Conflito", envio: { id: "a", partes: 1 }, nome: "n", decidivel: true }} ocupado={false} onConfirmar={onConfirmar} onCancelar={vi.fn()} />);
    const botao = screen.getByRole("button", { name: "Confirmar e salvar" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /Usar valor da origem/ }));
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "abc" } });
    expect(botao.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Sem lançamento na origem" } });
    expect(botao.disabled).toBe(false);
    fireEvent.click(botao);
    expect(onConfirmar).toHaveBeenCalledWith([{ chave: "X · Principal", coluna: "VL_TOT", aprovado: 100.5, novo: 0, decisao: "usar_origem", motivo: "Sem lançamento na origem" }]);
  });
});
