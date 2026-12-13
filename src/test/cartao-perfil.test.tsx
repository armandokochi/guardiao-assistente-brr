import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { CartaoPerfilReconhecido } from "@/components/CartaoPerfilReconhecido";
import { PERFIL_ROA_PADRAO } from "@/lib/perfil-roa-padrao";
import type { Perfil } from "@/lib/perfis";

const perfil: Perfil = { id: "p", nome: "ROA · padrão", aba: "ROA", layoutNome: "L", versao: 1, definicao: PERFIL_ROA_PADRAO, atualizadoPor: "Área", motivo: "Inicial", updatedAt: "2026-12-13T00:00:00Z" };
const rec = { reconhecido: true, faltas: [], arquivos: ["movimento-obra-odi", "materiais", "origem-65", "origem-86", "origem-51"].map((n, i) => ({ chave: n, papel: i ? "cadastro" as const : "base" as const, padraoNome: n, obrigatorio: true, fonte: `${n}.xlsx › ${n}`, arquivo: `${n}.xlsx`, faltam: [], vazio: false })) };

describe("Cartão de perfil reconhecido", () => {
  it("mostra o resumo e só aplica ao clicar", () => {
    const aplicar = vi.fn();
    render(<CartaoPerfilReconhecido perfil={perfil} reconhecimento={rec} previa={{ juncao: { base: "", ligacoes: [] }, mapa: [], configurados: 32, total: 32, faltas: [], base: "" }} onAplicar={aplicar} />);
    expect(screen.getByText("Padrão reconhecido: ROA · padrão v1 — 5 arquivos, base movimento-obra-odi, 32 de 32 campos")).toBeInTheDocument();
    expect(aplicar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ver detalhes" }));
    expect(screen.getByText("FLG_INCOR_OE")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar e continuar" }));
    expect(aplicar).toHaveBeenCalledTimes(1);
  });
});
