# Processar em partes (piloto 2 grupos) — aprovado
- [x] Agrupamento sem dividir parte, plano no Cloud com assinatura para retomada, status por grupo, C1 aguardando até o último grupo e conciliação acumulada, saída ROA em partes de 1.000.000 com IDE validado.
- [x] Medido no navegador com 2 grupos simulados (194.269 + 607.205 linhas).
- [ ] Piloto real com 2 grupos pelo Luis (aprovar e salvar + complementação, com login).
- [x] Complementação em blocos (chave + impressão digital, partes reaproveitadas) e teste da C1 com obra em dois grupos.
- [ ] Salvamento do 1º grupo ainda carrega o grupo inteiro no servidor (~3,4 GB medidos para 950 mil linhas) — proposta de levar também ao caminho em blocos aguarda aprovação.
- [ ] Análise/Risco de glosa paginados por parte — proposta para depois do piloto.
- [ ] Confirmar com a Contabilidade a regra formal da Aneel para várias partes do ROA.

# C8 e data do ROA — aprovado
- [x] Retirar C8 do motor, catálogo e controles ROA; validar DT_LCMTO uma única vez.
- [x] Testes e navegador 1280x1800/692x854 confirmaram 926-399 sem C8; data válida sem achado, ausente/inválida somente ROA-DATA, filtros e Excel com totais iguais. ROS sem aplicabilidade documentada não gera pendência (teste); não existe avaliação C8 própria do ROS para validar estado não verificável. Dados e históricos não regravados.
- [x] 728/728 testes em 83 arquivos passaram; compilação OK. Pacote preserva 13 achados (2 C5 + 11 C7), gabarito 100%, 32/32 tipos e fontes sem mutação. Navegador sem IA/salvamentos reais; aviso preexistente de sincronização de estilos permanece.

# Download sem críticas — aprovado
- [x] Registrar aplicações no Cloud inclusive com zero achados, preservando histórico.
- [x] Usar aplicação registrada na tela e no servidor; atualizar análise individual e entrega inteira.
- [x] 708/708 testes em 82 arquivos passaram; compilação OK. Navegador 1280x1800 e 692x854 confirmou bloqueio inicial, aplicação limpa simulada, download/releitura Excel e reabertura liberada; zero IA/gravações reais. Oito aplicações históricas preservadas sem divergências; RLS ativa sem políticas públicas. Aviso preexistente de sincronização dos estilos permanece.

# Formatação — DE reutilizados e navegação sequencial — aprovado
- [x] C10 reutiliza fontes do passo 2, sem novo envio; vazios ignorados e demais auxiliares preservados.
- [x] Cartões informativos; Voltar/Avançar sequenciais, preservando dados e bloqueios; etapa concluída não avança sozinha.
- [x] 695/695 testes em 81 arquivos passaram (131,89 s), compilação OK; navegador 1280x1800 e 692x854 com arquivos e respostas controladas confirmou upload, C10, vazios ignorados e retorno/avanço preservando dados; zero IA/gravações reais. Aviso preexistente de sincronização de estilos permanece.

# Relatório executivo em Word — aprovado
- [x] Download Word (.docx) editável no lugar de Markdown; conversão local do texto exibido com títulos, negritos, listas e tabelas, sem IA adicional ou conexão externa.
- [x] Nove testes específicos verdes; navegador 1280x1800 e 692x854 com resposta simulada confirmou download Word e auditoria Excel. DOCX validado, relido e aberto com títulos/listas/tabela preservados; zero IA real/gravações.
- [x] Suíte completa: 688/688 testes em 81 arquivos, zero falhas/pulados (132,34 s); compilação OK. Aviso preexistente de sincronização de estilos da prévia permanece.

# Download parcial na Análise — aprovado
- [x] Botão no início, bloqueado por críticas pendentes e operações em andamento; arquivos preparados invalidados após mudança de revisão.
- [x] Conferência exata da última rodada no servidor após identidade verificada; somente a aba selecionada, layout vinculado e caminho imutável atualizado, sem alterar entregas ou executar IA.
- [x] Dois testes existentes reconhecem a nova ação, sem alterar casos/esperados; 17 testes novos e suíte completa 679/679 em 79 arquivos (133,24 s), zero falhas/pulados. Compilação OK.
- [x] Navegador 1280x1800 e 692x854 com dados/decisões simulados: bloqueio, alteração aceita, recusa, preparação e download. Excel relido: texto 001, valor 21,25 e recusa 7; outras partes/abas idênticas, zero gravações/IA reais. Sessão pessoal não disponível; aviso preexistente de sincronização de estilos da prévia permanece.

# Separação Formatação / Análise — aprovada
- [x] Painel e reexecução DE retirados da Análise individual/entrega inteira; checagens do arquivo pronto leem configuração salva por aba, legado sem layout mantém padrão.
- [x] Suíte completa: 662/662 testes em 77 arquivos, zero falhas/pulados (237,91 s). Navegador 692x854 e 1280x1800 com histórico/checagens preservados, 3 inferências simuladas, zero IA real/gravações; compilação OK. Formatação e hashes v1–v4 intactos.

# Tipos operacionais ROA — aprovado
- [x] Contrato único da auditoria para CD_NG/CD_CA na consolidação e escrita, sem dependência de perfil; alertas e contraprovas. 48 testes específicos verdes.
- [x] Download do salvo 8cb5b60f… e geração nova: ambos 32/32, CD_NG 2.786 textos, CD_CA 581 textos/2.205 vazios, gabarito 100%; navegador com consultas simuladas e zero gravações.
- [x] Ampliação autorizada dos dois testes concluída: 657/657 testes em 76 arquivos verdes; contrato textual e expansão antes da consulta; hashes preservados.

# Correção das críticas ROA — aprovada
- [x] C1 assinado/sub-obra/ODI/saldo; C10 nativo; referências C7/C8 e escopos sem células fictícias.
- [x] Configuração somente em Salvar; consulta/Excel completos e somente leitura.
- [x] Pacote antes/depois, contraprovas, 40 mil linhas, suíte, gabarito/tipos, navegador e hashes; relatório final. 648 testes/75 arquivos verdes; gabarito 100%, tipos 32/32, 50 → 13 achados, 29/29 sub-obras e 17/17 ODIs, saldo zero. V4 intacta; zero gravações.

# Consulta e exportação das críticas — aprovado
- [x] Consulta completa paginada antes de aprovar, filtros na URL e TXT_DOC; conciliação única na Formatação, Análise preservada.
- [x] Excel integral de resumo/achados/conciliação/não executadas, independente dos filtros; preparação seguida de download explícito, sem aprovar/salvar.
- [x] 631 testes em 73 arquivos passaram; compilação OK. Navegador com leituras controladas e dados sintéticos: 325 achados/65 obras, última página, filtros, 1280x1800 e 692x854, Excel baixado/relido e confirmação alta desmarcada; zero gravações. Motor/perfil/regras intactos; sessão pessoal de Luis e milhões de linhas não exercitados.

# Avisos ROA aprovados — v4 intacta
- [x] Todas as células iguais nos 40 mil registros e C1–C14; mediana antes 13,472 s, depois final 9,967 s, sem sobrecarga relevante observada (ambiente variável).
- [x] C6/C12/D-C isolados no ROA · padrão inclusive v4; referências pré-filtro, arquivo/aba/TXT_DOC/Excel quando conhecido e dez exemplos por categoria.
- [x] Nove grupos de testes; matriz v4 27/1/4 → 31/1/0, IDE parcial; gabarito 100% antes/releitura e tipos 32/32; suíte 623 testes em 71 arquivos. Prévia local com leituras simuladas e zero salvamentos conferida.
- [x] V4 vigente, hashes v1–v4/validações/processamentos/domínios preservados; relatório final entregue, nenhuma escrita Cloud, perfil/tela/IA/exportador/migração alterados.

# Ativação v4 confirmada por Luis
- [x] Ativação atômica v2 → v4 em 2026-12-14 00:37:23 UTC, autor Luis, motivo confirmado. Evento 3d264e1d-6489-47b6-9c2a-2a947f7a156e registra anterior v2; nenhum retorno.
- [x] Conferidos hashes intactos, processamentos/domínios preservados; diálogo retorna à v2 com evento real fornecido ao navegador e gravações bloqueadas (sessão pessoal indisponível); 41 testes de ativação/retorno verdes.

# Ativação e retorno aprovados — não executar
- [x] Migração 0023 aplicada: tabela de histórico e procedimentos; nenhuma chamada de ativação/retorno.
- [x] Segunda migração 0024 autorizada/aplicada: substitui conferência pela igualdade exata dos 32 registros de tipos/contagens da auditoria v4; nenhuma escrita em linhas existentes.
- [x] Tela e servidor: confirmação e motivo explícitos, retorno à vigente registrada, evento esperado e fallback T10 somente sem registro. Navegador com respostas simuladas e zero gravações conferido.
- [x] Suíte completa sequencial: 605 testes em 70 arquivos, zero falhas/pulados; 25 testes dos procedimentos reais em PostgreSQL isolado, 8 de servidor, 8 de tela e 10 T10 verdes. Gabarito 100% nas quatro versões inclusive exportação/releitura; relatório final e hashes preservados.
- [x] V2 vigente e v4 não ativa; hashes de v1/v2/v3/v4, validações, perfil, processamentos e domínios preservados.

# V4 — somente NR_TUC/COD_ITEM texto e auditoria das 32 colunas
- [x] Aprovação explícita de Luis; snapshot real v1/v2/v3 e hashes registrado, v2 vigente.
- [x] Entradas reais tuc/cod_material: nenhuma numérica não inteira observada.
- [x] Derivar v4 da v3 salva, somente dois tipos; condições e demais passos preservados, sem alterar a semente.
- [x] Auditoria estrita das 32 colunas nas quatro versões e 50 testes específicos verdes; v4 32 OK, v1/v2/v3 30 OK e 2 FALHAS de tipo preservadas. Zero espaços nas pontas; três colunas obrigatórias vazias; data serial/formato/releitura conferida.
- [x] Suíte final sequencial: 564 testes em 67 arquivos; gabarito 100% nas quatro versões, antes/depois de exportação/releitura; relatórios Markdown/Excel e cópia v4 entregues.
- A tentativa com dois trabalhadores excedeu 5 s em um teste (gabarito 100%); suíte sequencial final passou sem alterar esperados nem prazos.
- [x] V4 rascunho_tipos inserida em 14/12/2026 00:12:02 UTC, origem v3; MD5 e4d8d4635c287791c2e738af5b4a8310 coincide com o testado. V2 vigente; v1/v2/v3, validações, três processamentos e duas tabelas de domínio intactos.
- [x] Relatórios com contrato único das 32 colunas, contagens/amostras por versão e cópia v4 verificados. Sem ativação, IA ou nova correção; aguardando confirmação de Luis.

# T13 isolado — v3 não ativa
- [x] COD_ITEM antes/depois de CD_NG e layout real invertido passam com motor intacto.
- [x] Derivação somente de T13; editor com escolha explícita Vazio/Número e seis configurações antigas sem alteração.
- [x] C1–C14, NG vazio/inexistente/5/6, residuais, exportação/releitura e 514 testes verdes; 32 testes T13 adicionais finais verdes. Falhas antigas de tipo COD_ITEM/NR_TUC preservadas no relatório.
- [x] V3 rascunho_t13 criada com origem v2; hash da definição testada e gravada coincide. V1/v2 intactas e v2 vigente.
- [x] Relatório T13 antes/depois; tela verificada com respostas controladas, gravações bloqueadas. Sem ativação.
- [ ] Próxima correção/ativação aguardam confirmação explícita de Luis; nenhuma iniciada.

# Ativação T10 — confirmação explícita de Luis
- [x] Confirmar no diálogo a troca v1 → v2 somente para próximas gerações.
- [x] Ativar v2 de forma atômica com versão esperada 1 e validação/gabaritos aprovados.
- [x] Conferir hashes das definições/validação e registros históricos antes/depois; todos preservados.
- [x] Gerar relatório de ativação antes/depois. Estado confirmado no Cloud; tela autenticada não verificada (sessão pessoal indisponível).
- [ ] Próxima correção exige nova aprovação; nenhuma iniciada.

# Correção exclusiva da semente local — CD_NG/CD_CA texto
- [x] Apenas tipoSaida/descrições CD_NG/CD_CA corrigidos para texto; códigos 1–6, nulos, outros tipos e passos preservados.
- [x] 482 testes em 63 arquivos, zero falhas/pulados. Quatro definições com gabarito 100% inclusive exportação/releitura; CD_NG 2786/2786 e CD_CA 581/581 textos. Relatório antes/depois concluído; C6 continua PARCIAL.
- [x] Hashes de definição/validação Cloud v1/v2 conferidos antes/depois e intactos. V1 ativa; v2 rascunho_t10 não ativa; nenhuma gravação.
- [x] Ativação v2 confirmada por Luis e executada em 13/12/2026 às 23:38:17 UTC; v1 preservada. Próximas correções aguardam aprovação.

# Correção aprovada dos esperados CD_NG/CD_CA — somente auditoria
- [x] Esperados C1–C14 CD_NG/CD_CA corrigidos para texto; todas as entradas e demais esperados preservados. Origem Cloud/T10 corretos no tipo; contrato local inteiro permanece FALHA.
- [x] Tipos exportados do Cloud: CD_NG 2786/2786 e CD_CA 581/581 textos; contrato local exporta números, divergência explícita. Novo relatório T10 antes/depois concluído.
- [x] Novo gabarito recebido (PARA_ROA_GABARITO-2.xlsx), CD_NG/CD_CA como texto; substituir a fixture pelo arquivo exato, sem conversão.
- [x] Suíte final com novo gabarito: 476 testes em 63 arquivos, zero falhas/pulados. Quatro definições (Cloud/local, origem/T10) = 100% inclusive exportação/releitura.
- [x] T10 permanece não ativa; motor, regras, perfis e exportador intocados. Não iniciar outra correção.
- [x] Ativação v2 confirmada e executada; aviso C6 e demais dependências preservados, sem outra correção.

# T10 — tabela de domínio, somente correção aprovada
- [x] Luis confirmou ativação no diálogo: v2 ativa, estado aprovada_t10; v1 histórica intacta. Não iniciar outro tipo de regra.
- [x] Rastro de premissas de linhas encontradas e aviso agregado de natureza sem NG; sem alterar fallback C6 nem filtro T14.
- [x] Nova versão T10 não ativa com origem/autor/data/motivo; comparação, ativação confirmada e retorno à anterior.
- [x] Conformidade/gabaritos explícitos atual/T10 100% após exportação/releitura; remoções 2184/93 = 134/1; suíte final 475 testes em 63 arquivos, zero falhas/pulados; relatórios antes/depois concluídos.
- [x] Rascunho v2 gravado no Lovable Cloud; v1 vigente e original intacto; hashes/relatório gravados coincidem com os testes. Ativação NÃO executada.
- Dependências NÃO implementar: aviso/premissa do fallback CA 5, material ausente, condição por NG, avisos D/C com linha, reinício do IDE por parte e exclusão de 53/55/56/84/96 pelo T14.

# Correções de conformidade ROA — uma por vez
- [x] Primeira correção aprovada: tipos opcionais COD_ITEM/NR_TUC em texto, CD_NG/CD_CA em inteiro; guia da IA com C1/C11 e testes de conservação.
- [x] Conformidade e gabarito após ajuste: 32 testes específicos passaram, 2.786 linhas, 3.774.821,95, 87 negativos, 67 flags e 100% após exportação/relitura; nenhum caso anteriormente OK regrediu.
- [x] Suíte completa: 459 testes passaram em 62 arquivos, zero falhas/pulados. P12.1 original conservado; relatório posterior em novo JSON e Markdown/Excel conferidos, com antes/depois (23/3/6 → 25/1/6) e dados complementados separados de correções.
- [ ] Demais tipos aguardam aprovação individual. IA real exige identidade válida e confirmação de custo na tela; não executada nesta correção.
- [x] Complementos de Luis em C1/C10 e C13/C14: valores de sinal nulos corretos nas bordas, aviso sem linha permanece FALHA. a6=0 confirmado como "00"; motor de sinal e condição por NG inalterados.
- [x] IDE sequencial após filtro/reordenação; IDs históricos excluídos da igualdade por decisão de Luis. Partes começam em 1 e 400001: PARCIAL para premissa de reinício, aguardando Contabilidade, sem implementação.

# Vínculo automático sem IA — aprovado
- [x] Motor determinístico, sinônimos ROA, base por pontuação, ligações únicas com cobertura e cabeçalhos duplicados.
- [x] Integrar após leitura e botão manual, relatório com evidências, preservar configurações e revisão.
- [x] 395 testes passaram, 1 gabarito pulado; build OK. Navegador com layout/listas controlados e cinco extrações reais confirmou base movimento (42.135), nove campos solicitados, leitura/reexecução sem IA, teclado, navegação e troca explícita de base. Recorte real da origem-86 reduzida: 67/0 e existência em 67 linhas. Materiais: 207/251 chaves (82,47%), ligação automática recusada pelo limite de 90%. Nenhum dado compartilhado alterado.

# Robustez das sugestões de IA — aprovado
- [x] Recuperação JSON e validação por campo; resposta parcial com motivos; preservar configuração existente.
- [x] Lotes de 8 e duas chamadas simultâneas; até duas correções apenas após resposta concluída inválida; parar fila em falha incerta/permanente.
- [x] Documentos desmarcados em trabalhos novos, trechos limitados e confirmação com estimativa de referência.
- [x] Conferir testes, confirmação e erros no navegador com os quatro arquivos reais e respostas controladas; cancelamento e falha posterior preservam fontes, configuração e vínculo.
- [ ] Conferir chamada real do modelo no acesso Lovable do usuário — sessão autenticada de teste indisponível; não afrouxar autorização nem chamar IA fora da tela para contornar.

# Regras estruturadas do ROA — aprovado
- [x] Motor de passos (constante, sequência, condicional, coalesce, regex, domínio, data, limpeza, existência) e condição de aplicação
- [x] Filtro de linhas manter/excluir/contém com contagem
- [x] Tabelas de domínio no Cloud + tela
- [x] Domínio: importar de Documentos contábeis (CSV 1252 ";", XLSB), status Validado/Premissa, fonte por linha, versões com motivo, várias colunas de resultado
- [x] Criar tabelas Natureza x NG/CA (65) e Unidade de Medida (253 + COM)
- [x] Alerta de valores sem mapeamento (contagem, valor) com adicionar/sugerir IA
- [x] Editor de passos com prévia de 5 linhas; IA sugere passos
- [ ] Configuração ROA dos 32 campos e conferência das 2.786 linhas (aguarda pacote de teste com as extrações DE)

# Tipos de saída — aprovado
- [x] Origem direta preserva tipo; datas reais; tipo de saída por campo; 2 casas só em monetários.
- [ ] Validar com movimento-obra-odi.xlsx real (aguarda o arquivo).

# Quadro ROA — aprovado
- [x] Filtros estruturados opcionais da base (obra encerrada) no DE × PARA, junção e Processamentos.
- [x] Conferências automáticas do ROA na Análise (obrigatórios, datas, números, flags 0/1, CNPJ, identificador único).
- [x] 250 testes passaram.
- [ ] Validar com planilha DE real dos sistemas legados — aguarda arquivo de exemplo.

# Documentos padrão por processo — aprovado
- [x] Nova tela compartilhada pela equipe com documentos de referência marcados independentemente para Formatação, Análise e Assistente.
- [x] Integrar seleção inicial e aplicação explícita dos padrões, preservando escolhas manuais e conversas existentes; excluir templates DE/PARA deste escopo.
- [x] Persistir marcações versionadas por documento no Cloud com salvamento conjunto e acesso restrito.
- [x] Conferir regras: 240 testes passaram; navegador com respostas controladas verificou salvamento, seleções independentes, reaplicação manual e conservação do Assistente; mudança relida no Cloud. Salvamento real na sessão Lovable não exercitado, sem dados reais alterados nos testes; persiste o aviso de sincronização de estilos na prévia.

# Abas ativas em todo o Guardião
- [x] Centralizar habilitação global e bloquear operações em abas desativadas.
- [x] Filtrar seleções, histórico operacional, templates, referências de aprendizado e indicadores do Painel.
- [x] Recalcular resumo, detalhe e conclusão das entregas existentes sem apagar registros.
- [x] Validação global aplicada e relida no Cloud; 226 testes passaram, build OK; navegador com respostas controladas conferiu Painel, templates, Formatação, DE × PARA, Análise, Processamentos, Relatórios, entregas existentes, reativação e ausência de abas. Registros reais não alterados; persiste o aviso anterior de sincronização de estilos no Preview.

# Painel administrativo e templates DE × PARA
- [x] Persistir abas habilitadas e templates privados/versionados por layout, aba e frente.
- [x] Painel administrativo com visão DE/PARA, interpretação, revisão e aprovação.
- [x] Integrar abas e referências às operações e novas entregas sem alterar escopos antigos.
- [x] 214 testes; navegador com respostas controladas conferiu habilitação, templates, revisão preservada, versões, cabeçalhos, isolamento por frente, download e reaproveitamento na Configuração DE × PARA; código sem erros.
- [ ] Validar interpretação e salvamento com templates reais em sessão Lovable — navegador de teste sem identidade Lovable; não gravar exemplos no Cloud para contornar acesso.

# Configuração dinâmica DE × PARA
- [x] Separar editor da operação, conservando arquivos e estados por aba/frente ao navegar.
- [x] Catálogo histórico e configurações versionadas no Lovable Cloud, fontes ausentes e composição.
- [x] IA com histórico/documentos e pesquisa externa explícita; revisão humana preservada.
- [x] Testes de regras e navegação, verificação da tela e código: 186 testes; navegador com respostas controladas conferiu arquivos, composição, fonte ausente e duas frentes.
- [ ] Conferir sugestões, catálogo e salvamento em sessão Lovable com extrações reais — sem identidade real no navegador de teste.

# Correção do preenchimento Aneel
- [x] Apenas 5A preserva linhas fixas inicialmente; seleção ajustável por layout na Formatação, sem alterar o arquivo original.
- [x] Cópia do arquivo original com 27 abas, cabeçalhos, estilos e fórmulas preservados; exemplos antigos removidos. 5A mantém contas fixas e permite escolher suas seis frentes.
- [x] Planilhas carregadas centralizadas no DE × PARA, com origem/busca/cálculo/pendência; complementação por chaves por frente, conflitos recusados e snapshots anteriores preservados.
- [x] Cobertura por abas/frentes, colunas e linhas; justificativas aprovadas/revogáveis e controle de final no servidor. Correções da Análise usam arquivos imutáveis e confirmação atômica de decisão/cobertura.
- [x] 171 testes passaram. Navegador com respostas controladas conferiu somatório 12/4, seis frentes 5A, Movimentação 7 e Saldo Inicial 8, contas/fórmulas/cabeçalhos preservados, pendências/dispensa e download final.
- [ ] Conferir qualidade das propostas e entrega completa com extrações reais em sessão Lovable — sem identidade Lovable disponível no teste; nenhum dado fictício foi gravado no Cloud.

# Ajustes da Formatação
- [x] DE × PARA: seleção prévia, propostas sequenciais por aba com documentos e histórico compatível; cálculos/somatórios estruturados, pendências e campos revisados preservados. 138 testes passaram; tela com respostas controladas conferiu junção, soma 12/4, nova extração, falha sem repetição e download. Qualidade das propostas com arquivos/documentos reais em sessão Lovable ainda não exercitada.
- [x] Incluir Carregar só configurações: 45 testes passaram; tela com respostas controladas confirmou aplicação sem resultado antigo e conservação de outra aba com prévia, distribuidora e entrega. Recuperação real em sessão Lovable não exercitada.
- [x] Destacar Expandir/Recolher à direita nas quatro áreas; alternância, posição e conservação de dados conferidas na tela com respostas controladas, sem erros de página.
- [x] Recolher quatro áreas e carregar resultado/configurações antigos sem sobrescrever o registro; 40 testes passaram. Revisão, reenvio, reaproveitamento e download Excel conferidos na tela com respostas controladas; recuperação com sessão Lovable real não exercitada.
- [x] Mostrar arquivos selecionados com tamanho, situação e progresso; leitura sequencial em worker, 39 testes passaram. Nove TXT de exemplo (10 mil registros cada) permitiram usar o menu durante a leitura; TXT real sem registros ignorado e falha de lote preservou fontes anteriores, sem erros de página. O lote real de nove arquivos não foi fornecido.
- [x] Alinhar Distribuidora, Entrega Aneel e Extrações pelo topo; orientação TXT sob o arquivo e ações alinhadas em linha separada abaixo, conferidas no navegador.
- [x] Selecionar todos os documentos por padrão e conservar desmarcação manual; 8 testes de Formatação e Análise passaram. Documentos reais não conferidos em sessão autenticada.

# Documentos na Análise
- [x] Alinhar Processamento e Tipo de extração no topo e os botões em uma linha abaixo; posições conferidas no navegador, 8 testes de documentos passaram. Botão de toda a entrega não exercitado com dados reais por falta de identidade Lovable na sessão de teste.
- [x] Selecionar todos por padrão na Análise, inclusive após carregamento; testes de seleção e conservação da desmarcação manual passaram.

# Importação TXT na Formatação Aneel
- [x] Ignorar TXT vazio ou só com cabeçalhos, avisar o nome e continuar com os demais; 24 testes passaram. Conferidos na tela o arquivo real, lote misto e conservação das fontes já carregadas; comparação sem fontes não grava resultados.
- [x] Corrigir leitura UTF-16 com BOM, sem gerar linhas fictícias para arquivos só com cabeçalhos.
- [x] Identificar o nome do arquivo e o motivo em falhas de leitura; 17 testes passaram e a seleção múltipla foi conferida na tela com um TXT inválido.
- [x] Aceitar TXT tabular na Formatação e na comparação de novas extrações, preservando os demais formatos.
- [x] Executar testes de separadores, acentos, valores e arquivos inválidos; 13 testes passaram e a verificação do código ficou sem erros.

# Conservação do Assistente — 04/12/2026
- [x] Salvar conversa contínua e documentos selecionados por usuário no Cloud, com RLS e proteção contra sobrescrita por geração/revisão.
- [x] Reiniciar somente por Novo chat confirmado, sem excluir documentos nem desfazer a seleção.
- [x] Executar 36 testes (persistência, falhas, concorrência, isolamento, documentos e acesso); confirmar políticas no banco e conservação do documento existente; tela móvel sem transbordamento, sem erros de página, build OK.
- [x] Documentar funcionamento; lint dos arquivos envolvidos sem erros (8 avisos dos controles). Lint global interrompido após 600 segundos.
- [ ] Verificar conversa real, recuperação entre navegadores e Novo chat em sessão Lovable — a sessão temporária de teste fornecida é de outro tipo e não fornece identidade Lovable; não liberar acesso para contornar isso.

# Assistente fundamentado nas regras
- [x] Conectar o catálogo atual ao LLM com instruções de citações, pendências e limites explícitos.
- [x] Validar entradas e preservar a pergunta após falhas.
- [x] Executar 36 testes; conferir recuperação da pergunta, proteção de IA e tela móvel sem transbordamento; build OK.
- [ ] Verificar resposta real fundamentada em conversa autenticada — bloqueado pela ausência de token de identidade Lovable no navegador de testes; não usar o usuário local para autorizar IA.
- [x] Documentar funcionamento e limitações.

# Acesso local no VS Code
- [x] Liberar apenas a sessão de interface em desenvolvimento e endereço loopback, preservando autorização real da IA e do site publicado.
- [x] Documentar execução e limitações locais no README.
- [x] Executar 13 testes e conferir abertura local e navegação até Distribuidoras sem login, sem erros de página.

# Adaptação visual Smart Cash Flow
- [x] Aplicar cores, menu claro e barra superior.
- [x] Adaptar painel e cinco telas de trabalho, preservando as rotinas.
- [x] Executar testes existentes: 5 aprovados; páginas e metadados carregam sem erros.
- [ ] Verificar visual interno, recolhimento do menu e exportação de ponta a ponta — bloqueado pela ausência de identidade Lovable no navegador de testes; acesso restrito preservado.
# Cadastro de distribuidoras
- [x] Menu, cadastro com código/sigla/nome e uso nas telas.

# Críticas e validações da Gisele
- [x] Substituir os cinco exemplos pelos 65 itens, preservar nomes e fontes e migrar cadastros anteriores.
- [x] Adicionar classificação Crítica/Conferência, filtro e status Pendente; impedir conclusão da IA para itens incompletos.
- [x] Executar testes do catálogo, migração no navegador, persistência e pendências.
- [ ] Conferir a tabela e o filtro com acesso interno — bloqueado pela ausência de identidade Lovable no navegador de testes; página carrega sem erros e acesso restrito preservado.

- [x] Atualizar descrições das regras conforme planilha da Gisele de 28/10

## Documentos contábeis (RAG) — entregue em 04/12/2026
- [x] Tela de controle de documentos (PDF, Word, Excel, CSV, texto) guardados no Lovable Cloud
- [x] Assistente e Análise de planilhas usam os documentos escolhidos (inteiros quando cabem; trechos relevantes, com aviso, quando não cabem)
- [x] Busca de versões em sites oficiais com aceite/recusa e histórico de versões
- [ ] Validar com um documento real (ex.: REN 1.000/2021) e uma pergunta da Gisele

## Fluxo core (aguardando aprovação da Etapa 1)
- [x] Etapa 1: Formatação Aneel multi-planilhas com layout oficial trocável (tela "Layout Aneel")
- [x] Etapa 2: Análise célula a célula com aceitar/recusar e correção
- [x] Etapa 3: Risco de glosa como auditoria (mudança detectada reenviando nova extração e comparando)
- [x] Etapa 4: Aprendizado por histórico de decisões e mapeamentos
- [x] Tela Processamentos: revisão passo a passo
- [x] Sigla + nome por extenso das abas Aneel (5A e OE aguardam confirmação)
- [x] Formatação: várias abas de destino com sugestão automática
- [x] Tela Entregas Aneel: controle por aba (28 do layout), o que falta, baixar parcial/final; Formatação vincula à entrega; Análise aplica em toda a entrega.
- [x] Cartão Acompanhamento das entregas (lista com progresso e abas faltando).

# Ligações compostas e coluna chave derivada — aprovado
- [x] Ligação por várias colunas, coluna derivada com zeros à esquerda, contagem casadas/não casadas.
- [ ] Conferir geração completa de FLG_INCOR_OE no pacote — vínculos 67/0 e regra de existência em 67 linhas conferidos com recorte real nesta etapa; configuração completa ROA ainda depende do documento/gabarito.

# Comparar com gabarito — aprovado
- [x] Comparador por chave (tolerância 0,01, texto sem caixa/espaços, datas pelo dia), tela e exportação das diferenças.
- [x] Teste ponta a ponta `src/test/roa-gabarito.test.ts` (pulado até o pacote estar em `src/test/fixtures/pacote/`).
- [ ] Receber os arquivos DE (movimento-obra-odi, materiais, origem-65, origem-86, origem-51), PARA_ROA_GABARITO.xlsx, PARA_ROA_TEMPLATE_vazio.xlsx e o documento base (P2, D1–D10): os nomes foram informados, mas os arquivos não chegaram ao projeto.
- [ ] Montar a configuração dos 32 campos do ROA (roa-configuracao.json) e fechar 2.786 linhas / VL_TOT 3.774.821,95 / 87 negativos / 67 FLG_INCOR_OE / 100%.

# Processamentos grandes — aprovado
- [x] Exportação indexada e em fatias com progresso; salvamento compacto em partes; arquivos de 400 mil linhas; barra de progresso na Formatação e Entregas.
- [ ] Conferir no navegador o fluxo completo com o ROA real de 41.728 linhas (depende do pacote DE).

## Críticas do ROA (C1–C11)
- [ ] Conferir com o pacote real: C1 29/29 obras, C4 0 (134 sem a natureza 2184), C7 11 linhas, C5 2 linhas, C8/C9/C11 zero, cobertura 100% — aguarda os arquivos chegarem ao projeto.
- [ ] Confirmar com Luis: nome da coluna de complemento (NAT.18x) disponível no ROA, coluna de data da origem-65 e se TXT_NF vazio é esperado.

## IA do ROA (propostas, exemplo PARA)
- [ ] Conferir com o pacote e o gabarito: campos diretos, CD_SUBODI composto, sinal D/C de VL_TOT, data DT_LCMTO, tabela de natureza e % de acerto por campo — aguarda os arquivos.

- [x] Formatação Aneel em 7 passos, confirmação de IA e Painel "Sua entrega em andamento".
- [ ] Percorrer os 7 passos com o pacote de teste (aguarda o pacote no projeto).
- [x] Editor DE × PARA em blocos, filtros, prévia inline, lote, comparação e atalhos.

## Perfis de configuração
- [x] Perfis versionados no Cloud, aba Perfis, "Salvar esta configuração como perfil", cartão "Padrão reconhecido" e "ROA · padrão" v1 (32/32 com os arquivos reais; origem-86 → movimento com 67 correspondências).
- [ ] Confirmar com Luis: complemento NAT.18x (natureza 62) lido de dsccpm_his_lct.
- [ ] Percorrer o cartão no navegador com sessão autenticada (perfis vêm do servidor).

## Passo 3 — caminho direto aprovado
- [x] Reconhecer perfil antes do vínculo local, resumo e decisões inline, avanço com justificativas, IA só para pendentes e troca de base explicada.
- [x] Validar Perfil → Prévia no navegador: 41.728 linhas reais pré-carregadas no computador, amostra real e teclado em 692 × 854, listas de servidor controladas; 411 testes passaram, 1 gabarito pulado. O teste do upload completo não concluiu na prévia local.

## Testes do cenário ROA real — aprovado
- [x] Recortes com 85/58 cabeçalhos, duplicados preservados; escolha da base testada com 2.815 linhas reais, origem-65 primeiro, reconhecimento/faltas e 15 campos de confiança alta sem IA.
- [x] Respostas simuladas: três campos reais recuperados e um inválido pendente; não-JSON corrigido na tentativa seguinte; alerta 402 de créditos e nenhuma repetição automática.
- [x] Perfil atual gerou 2.786 linhas, VL_TOT 3.774.821,95, 87 negativos e 67 flags; comparação por nomes oficiais e cópia exportada/relida = 100%. Fixtures documentam as versões reduzidas, distintas do movimento integral de 42.135 linhas.
- [x] Suíte completa: 420 testes passaram em 60 arquivos, zero pulados/falhas; compilação OK. Motor, perfil, cálculos e telas inalterados.

## Campos gerados pelo sistema — aprovado
- [x] Oferecer sequência automática no seletor do passo 3 e sugerir explicitamente para IDE_RO_ANALITICO.
- [x] Escolha explícita e sequência após filtros testadas; navegador com respostas controladas confirmou opção e Prévia 1,2 sem IA. Suíte: 422 testes passaram, nenhum pulado/falhou; gabarito e exportação/relitura em 100%, compilação OK antes da pausa.

## Auditoria de conformidade ROA — aprovada
- [x] Fixtures C1–C12, bordas e T1–T14 nas seis camadas: 23 OK, 3 parciais, 6 com divergências, filtro OK; regras/esperados preservados.
- [x] Tela somente leitura no menu, matrizes, lacunas por impacto e exportação Markdown/Excel; navegador desktop/estreito e downloads/teclado conferidos.
- [x] Suíte completa sem concorrência: 453 testes em 62 arquivos, nenhum pulado/falhou. Gabarito existente 100% (ignora IDE); com IDE 96,8147%, 2.751 diferenças. Data, versão e hashes registrados. Motor: 40.000 linhas; ensaio de fluidez da tela inconclusivo, explicitado no relatório.

- [x] Antes/depois de sequência registrado; lacunas classificadas por impacto; modo real desligado e P12.2 não executado.
- [x] Complementação ROA: IDE gerado fora do conflito, numeração contínua, conferência antes de salvar. Pendente: conferir contra a cópia aprovada real (Baixar cópia).
- [x] Decisão explícita por conflito na complementação (usar valor da origem) com registro próprio.

## Importação de volume (ROA ENERGISAPB)
- [x] Etapa 1: leitor por fluxo, status honesto, lote resiliente, partes consolidadas, conferência RGO.
- [ ] Etapa 2 (aguarda aprovação): saída em partes, Análise paginada, complementação em blocos para ~3,2 milhões de linhas.
