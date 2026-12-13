import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import type { Fonte } from "@/lib/formatacao";

type Valor = { fonte: string; coluna: string } | null;

/** Escolha da coluna de origem com busca, agrupada por fonte. Grava o mesmo valor de antes ({fonte, coluna}). */
export function SeletorOrigem({ codigo, fontes, atuais, valor, temCalculo, onChange, onSequencia }: { codigo: string; fontes: Fonte[]; atuais: Fonte[]; valor: Valor; temCalculo: boolean; onChange: (v: Valor) => void; onSequencia?: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const t = termo.trim().toLowerCase();
  const rotulo = temCalculo && !valor ? "Composição / cálculo / regra" : valor ? `${valor.coluna} · ${valor.fonte}` : "Deixar pendente";
  const escolher = (v: Valor) => { onChange(v); setAberto(false); setTermo(""); };
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button type="button" role="combobox" aria-expanded={aberto} aria-label={`Origem de ${codigo}`} className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-2 text-left text-xs">
          <span className="min-w-0 truncate">{rotulo}</span><ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-2" align="start">
        <Input autoFocus aria-label={`Buscar coluna para ${codigo}`} placeholder="Buscar coluna ou fonte" value={termo} onChange={(e) => setTermo(e.target.value)} className="mb-2 h-8 text-xs" />
        <div role="listbox" aria-label={`Colunas para ${codigo}`} className="max-h-72 overflow-y-auto text-xs">
          <button type="button" role="option" aria-selected={!valor} className="block w-full rounded px-2 py-1.5 text-left hover:bg-accent" onClick={() => escolher(null)}>Deixar pendente</button>
          {onSequencia && (!t || "gerado pelo sistema sequência automática 1..n".includes(t)) && <div role="group" aria-label="Gerado pelo sistema" className="mt-2">
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase text-muted-foreground">Gerado pelo sistema</p>
            <button type="button" role="option" aria-selected={false} className="block w-full rounded px-2 py-1.5 text-left hover:bg-accent" onClick={() => { onSequencia(); setAberto(false); setTermo(""); }}>Sequência automática · 1..n</button>
          </div>}
          {fontes.map((f) => {
            const cols = f.colunas.filter((c) => !t || c.toLowerCase().includes(t) || f.id.toLowerCase().includes(t));
            if (!cols.length) return null;
            return (
              <div key={f.id} role="group" aria-label={f.id} className="mt-2">
                <p className="px-2 pb-1 text-[10px] font-semibold uppercase text-muted-foreground">{f.id}</p>
                {cols.map((c) => {
                  const ausente = !atuais.some((a) => a.id === f.id && a.colunas.includes(c));
                  const sel = valor?.fonte === f.id && valor.coluna === c;
                  return <button key={c} type="button" role="option" aria-selected={sel} className={`block w-full rounded px-2 py-1.5 text-left hover:bg-accent ${sel ? "bg-accent font-medium" : ""}`} onClick={() => escolher({ fonte: f.id, coluna: c })}>{c}{ausente ? " · Fonte ausente" : ""}</button>;
                })}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
