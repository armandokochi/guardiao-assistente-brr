/** Nomes por extenso das siglas das abas Aneel (5A aguarda confirmação da área). */
const NOMES: Record<string, string> = {
  AIS: "Ativo Imobilizado em Serviço",
  ROA: "Razão Analítico",
  ROS: "Razão Sintético",
  ROD: "Razão Analítico de ODD (Ordem de Desativação)",
  "ROS ODD": "Razão Sintético de ODD (Ordem de Desativação)",
  "ROA ODS": "Razão Analítico de ODS (Ordem de Serviço)",
  "ROS ODS": "Razão Sintético de ODS (Ordem de Serviço)",
  "ROA Saldo em Curso": "Razão Analítico do Saldo em Curso",
  "ROS Saldo em Curso": "Razão Sintético do Saldo em Curso",
  "Extrato O.E.": "Extrato de Obrigações Especiais",
  "Saldo OE": "Saldo de Obrigações Especiais",
  ODC: "Ordem de Compra",
  "Almoxarifado OP": "Almoxarifado de Operações",
  "ODD x ODI_Medição": "Ordem de Desativação x Ordem de Imobilização – Medição",
};

export const nomeAba = (aba: string) => (NOMES[aba] ? `${aba} — ${NOMES[aba]}` : aba);
