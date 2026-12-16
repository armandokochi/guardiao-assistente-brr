import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowLeftRight, PackageCheck, ArrowRight, BrainCircuit, FileSearch, FileSpreadsheet, LibraryBig, ShieldAlert, Wand2 } from "lucide-react";
import { Fragment } from "react";
import { telaVisivel } from "@/lib/exibicao-telas";
import { useExibicaoTelas } from "@/components/ExibicaoTelas";

const ETAPAS = [
  { to: "/layout-aneel", i: FileSpreadsheet, t: "Layout Aneel", d: "Carregar o modelo oficial dos quadros." },
  { to: "/documentos", i: LibraryBig, t: "Documentos contábeis", d: "Leis e normas que embasam a IA." },
  { to: "/entregas", i: PackageCheck, t: "Entregas Aneel", d: "Abrir a entrega do mês e acompanhar a cobertura." },
  { to: "/configuracao-de-para", i: ArrowLeftRight, t: "Configuração DE × PARA", d: "Definir regras, ligações e tabelas de domínio por campo." },
  { to: "/formatacao", i: Wand2, t: "Formatação Aneel", d: "Juntar as extrações e aprovar o mapeamento sugerido pela IA." },
  { to: "/analise", i: FileSearch, t: "Análise", d: "Aplicar as regras e aceitar ou recusar cada crítica." },
  { to: "/relatorios", i: ShieldAlert, t: "Risco de glosa", d: "Auditoria e comparação com a nova extração." },
  { to: "/assistente", i: BrainCircuit, t: "Aprendizado", d: "As decisões orientam o próximo processamento e o Assistente." },
] as const;

/** Fluxograma resumido da operação, desenhado na página para ficar nítido e clicável. */
export function FluxoOperacao() {
  const { ocultas } = useExibicaoTelas();
  const etapas = ETAPAS.filter((e) => telaVisivel(e, ocultas));
  if (!etapas.length) return null;
  return (
    <section className="mt-8 rounded-md border border-border bg-card p-5" aria-labelledby="fluxo-titulo">
      <h2 id="fluxo-titulo" className="text-sm font-medium">Como funciona a operação</h2>
      <p className="mb-4 mt-1 text-xs text-muted-foreground">Do layout oficial à auditoria: cada processamento ensina o próximo.</p>
      <ol className="flex flex-col items-stretch gap-2 xl:flex-row xl:items-stretch">
        {etapas.map((e, n) => (
          <Fragment key={e.to}>
            <li className="min-w-0 xl:flex-1">
              <Link to={e.to} className="group flex h-full items-start gap-3 rounded-md border border-border bg-background p-3 transition-colors hover:border-primary/50 xl:flex-col xl:items-center xl:text-center">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <e.i className="h-5 w-5" />
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card text-[10px] font-semibold text-primary">{n + 1}</span>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium group-hover:text-primary">{e.t}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{e.d}</span>
                </span>
              </Link>
            </li>
            {n < etapas.length - 1 && (
              <li aria-hidden className="flex justify-center self-center text-primary/60">
                <ArrowDown className="h-4 w-4 xl:hidden" /><ArrowRight className="hidden h-4 w-4 xl:block" />
              </li>
            )}
          </Fragment>
        ))}
      </ol>
      <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">↺ O Aprendizado retroalimenta a Configuração DE × PARA e a Formatação no processamento seguinte.</p>
    </section>
  );
}
