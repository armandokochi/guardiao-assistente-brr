import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Selecao({ valor, onChange, opcoes, label, rotulo }: { valor: string; onChange: (v: string) => void; opcoes: readonly string[]; label: string; rotulo?: (v: string) => string }) {
  return (
    <div className="w-full space-y-1.5 sm:w-56">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>{opcoes.map((o) => <SelectItem key={o} value={o}>{rotulo ? rotulo(o) : o}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}
