import { describe, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { confirmarSalvamentoOculto, indicesPassosExibidos, vizinhoExibido, motivoPerfilAutomatico, passoAtual, passoVisivel, passoLiberado, situacoesPassos, type EntradaPassos } from "@/lib/passos-formatacao";
import { PassosFormatacao } from "@/components/PassosFormatacao";
import { useConfirmarIA, MENSAGEM_IA } from "@/components/ConfirmarIA";
import { coberturaRoa } from "@/components/EntregaEmAndamento";

const base: EntradaPassos = { destino: false, lendo: false, arquivos: 0, falhaLeitura: false, configurados: 0, totalCampos: 32, iaEmAndamento: false, previa: false, avisosPrevia: 0, criticasExecutadas: false, criticasAplicaveis: true, criticasAlta: 0, criticasOutras: 0, ciente: false, salvando: false, aprovado: false, baixado: false };

describe("Passos da Formatação", () => {
  it("mantém a etapa escolhida ao concluir, sem avançar automaticamente", () => {
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configurados: 32, previa: true });
    expect(passoVisivel(s, 0)).toBe(0);
    expect(passoVisivel(s, 1)).toBe(1);
    expect(passoVisivel(s, 3)).toBe(3);
  });
  it("recua uma seleção bloqueada e não volta a ela quando a pendência é resolvida", () => {
    const bloqueados = situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: false });
    const recuado = passoVisivel(bloqueados, 5);
    expect(recuado).toBe(2);
    expect(passoVisivel(situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: true, previa: true }), recuado)).toBe(2);
  });
  it("cartões não permitem saltar por clique ou teclado", () => {
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configurados: 32, previa: true });
    const tela = render(<PassosFormatacao situacoes={s} atual={1} />);
    const nav = screen.getByRole("navigation", { name: "Passos da formatação" });
    expect(nav.querySelectorAll("button,a,[tabindex]")).toHaveLength(0);
    fireEvent.click(nav.querySelectorAll("li")[3]!);
    fireEvent.keyDown(nav.querySelectorAll("li")[3]!, { key: "Enter" });
    expect(nav.querySelector('[aria-current="step"]')).toHaveTextContent("Arquivos (DE)");
    tela.unmount();
  });
  it("bloqueia o passo seguinte até o anterior concluir", () => {
    const s = situacoesPassos(base);
    expect(s[0]).toBe("Pendente");
    expect(s[1]).toBe("Bloqueado");
    expect(passoLiberado(s, 1)).toBe(false);
    expect(passoAtual(s)).toBe(0);
  });
  it("libera em sequência e marca Atenção com campos pendentes", () => {
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configurados: 20 });
    expect(s.slice(0, 4)).toEqual(["Concluído", "Concluído", "Atenção", "Pendente"]);
    expect(passoLiberado(s, 3)).toBe(true);
    expect(passoLiberado(s, 4)).toBe(true);
  });
  it("pendências explícitas bloqueiam a Prévia e configuração justificada libera", () => {
    expect(passoLiberado(situacoesPassos({...base,destino:true,arquivos:5,configurados:20,configuracaoPronta:false}),3)).toBe(false);
    expect(passoLiberado(situacoesPassos({...base,destino:true,arquivos:5,configurados:20,configuracaoPronta:true}),3)).toBe(true);
  });
  it("abre Críticas sem concluir nem gerar prévia e mantém aprovação bloqueada", () => {
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: true });
    expect(s[3]).toBe("Pendente");
    expect(s[4]).toBe("Pendente");
    expect(passoLiberado(s, 4)).toBe(true);
    expect(passoVisivel(s, 4)).toBe(4);
    expect(passoLiberado(s, 5)).toBe(false);
    expect(passoLiberado(s, 6)).toBe(false);
  });
  it("não libera Críticas com configuração pendente nem aprovação sem prévia em abas sem críticas", () => {
    expect(passoLiberado(situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: false }), 4)).toBe(false);
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: true, criticasAplicaveis: false });
    expect(passoLiberado(s, 4)).toBe(true);
    expect(passoLiberado(s, 5)).toBe(false);
  });
  it("libera aprovação com críticas concluídas sem concluir a prévia visual", () => {
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: true, resultadoPreparado: true, criticasExecutadas: true });
    expect(s[3]).toBe("Pendente");
    expect(s[4]).toBe("Concluído");
    expect(passoLiberado(s, 5)).toBe(true);
    expect(passoVisivel(s, 5)).toBe(5);
    expect(passoLiberado(s, 6)).toBe(false);
    const aprovado = situacoesPassos({ ...base, destino: true, arquivos: 5, configuracaoPronta: true, resultadoPreparado: true, criticasExecutadas: true, aprovado: true });
    expect(passoLiberado(aprovado, 6)).toBe(true);
  });
  it("bloqueia aprovação durante validação e após crítica alta sem confirmação, mesmo sem prévia", () => {
    const pronto = { ...base, destino: true, arquivos: 5, configuracaoPronta: true, resultadoPreparado: true, criticasExecutadas: true };
    expect(situacoesPassos({ ...pronto, validando: true })[4]).toBe("Em andamento");
    expect(passoLiberado(situacoesPassos({ ...pronto, validando: true }), 5)).toBe(false);
    expect(passoLiberado(situacoesPassos({ ...pronto, criticasAlta: 1 }), 5)).toBe(false);
    expect(passoLiberado(situacoesPassos({ ...pronto, criticasAlta: 1, ciente: true }), 5)).toBe(true);
  });
  it("aba sem críticas só libera aprovação depois de preparar dados", () => {
    const pronto = { ...base, destino: true, arquivos: 5, configuracaoPronta: true, criticasAplicaveis: false };
    expect(passoLiberado(situacoesPassos(pronto), 5)).toBe(false);
    expect(passoLiberado(situacoesPassos({ ...pronto, resultadoPreparado: true }), 5)).toBe(true);
  });
  it("crítica alta bloqueia a aprovação até a revisão ser confirmada", () => {
    const pronto = { ...base, destino: true, arquivos: 5, configurados: 32, previa: true, criticasExecutadas: true, criticasAlta: 2 };
    expect(situacoesPassos(pronto)[4]).toBe("Bloqueado");
    expect(passoLiberado(situacoesPassos(pronto), 5)).toBe(false);
    expect(situacoesPassos({ ...pronto, ciente: true })[4]).toBe("Atenção");
    expect(passoLiberado(situacoesPassos({ ...pronto, ciente: true }), 5)).toBe(true);
  });
  it("passo concluído pode ser reaberto", () => {
    const s = situacoesPassos({ ...base, destino: true, arquivos: 5, configurados: 32, previa: true, criticasExecutadas: true, aprovado: true });
    expect(passoLiberado(s, 0)).toBe(true);
    expect(passoLiberado(s, 6)).toBe(true);
  });
});

function Botao({ chamar }: { chamar: () => void }) {
  const { confirmar, dialogo } = useConfirmarIA();
  return <>{dialogo}<button onClick={async () => { if (await confirmar()) chamar(); }}>Sugerir</button></>;
}

describe("Confirmação antes da IA", () => {
  it("não chama a IA ao cancelar e chama só depois de Continuar", async () => {
    window.sessionStorage.clear();
    const chamar = vi.fn();
    render(<Botao chamar={chamar} />);
    fireEvent.click(screen.getByText("Sugerir"));
    expect(await screen.findByText(MENSAGEM_IA)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText("Cancelar")); });
    expect(chamar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Sugerir"));
    await act(async () => { fireEvent.click(await screen.findByText("Continuar")); });
    expect(chamar).toHaveBeenCalledTimes(1);
  });
});

describe("Cobertura da aba ROA no Painel", () => {
  it("usa o processamento ROA mais recente", () => {
    expect(coberturaRoa([
      { aba: "ROA", created_at: "2026-01-01", cobertura: { total: 100, preenchidas: 50 } },
      { aba: "ROA", created_at: "2026-02-01", cobertura: { total: 200, preenchidas: 180 } },
      { aba: "RCO", created_at: "2026-03-01", cobertura: { total: 10, preenchidas: 1 } },
    ])).toBe(90);
    expect(coberturaRoa([])).toBeNull();
  });
});


describe("Navegação com passos ocultos", () => {
  it("dispensa a segunda confirmação somente por clique, com Passo 6 oculto e sem conflitos ou bloqueios", () => {
    const e = { oculto: true, porClique: true, bloqueio: "", conflitos: 0 };
    expect(confirmarSalvamentoOculto(e)).toBe(true);
    expect(confirmarSalvamentoOculto({ ...e, porClique: false })).toBe(false);
    expect(confirmarSalvamentoOculto({ ...e, oculto: false })).toBe(false);
    expect(confirmarSalvamentoOculto({ ...e, conflitos: 1 })).toBe(false);
    expect(confirmarSalvamentoOculto({ ...e, bloqueio: "Chave duplicada" })).toBe(false);
    expect(confirmarSalvamentoOculto({ ...e, bloqueio: "A entrega mudou" })).toBe(false);
  });
  it("mantém números e requisitos: 2 → 5 → 7 e retorno", () => {
    const indices=indicesPassosExibidos([1,3,4,6]); expect(indices).toEqual([1,4,6]);
    expect(vizinhoExibido(indices,1,1)).toBe(4); expect(vizinhoExibido(indices,4,1)).toBe(6); expect(vizinhoExibido(indices,6,-1)).toBe(4); expect(vizinhoExibido(indices,1,-1)).toBeUndefined();
    expect(indicesPassosExibidos([1,3,4,6],[3,6])).toEqual([1,2,4,5,6]);
  });
  it("só aplica ROA completo sem substituir configuração e sem risco de memória", () => {
    const e={roa:true,reconhecido:true,configurados:32,total:32,faltas:0,substitui:false,memoria:true};
    expect(motivoPerfilAutomatico(e)).toBe("");
    expect(motivoPerfilAutomatico({...e,configurados:15})).toContain("32 de 32");
    expect(motivoPerfilAutomatico({...e,faltas:1})).toContain("32 de 32");
    expect(motivoPerfilAutomatico({...e,substitui:true})).toContain("confirmação");
    expect(motivoPerfilAutomatico({...e,memoria:false})).toContain("memória");
    expect(motivoPerfilAutomatico({...e,roa:false})).toContain("exclusiva");
  });
  it("os cartões ocultos somem sem renumerar os exibidos", () => {
    const t=render(<PassosFormatacao situacoes={situacoesPassos(base)} atual={1} exibidos={[1,4,6]}/>);
    const nav=screen.getByRole("navigation",{name:"Passos da formatação"}); expect(nav.querySelectorAll("li")).toHaveLength(3); expect(nav).not.toHaveTextContent("Configuração (DE × PARA)"); expect(nav).toHaveTextContent("Críticas"); t.unmount();
  });
});
