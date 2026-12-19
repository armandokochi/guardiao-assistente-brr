export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      analise_achados: {
        Row: {
          coluna: string
          comentario: string
          created_at: string
          criado_por: string | null
          decidido_em: string | null
          decidido_por: string | null
          id: string
          linha: number
          origem: string
          processamento_id: string
          regra_codigo: string
          regra_texto: string | null
          rodada: string
          severidade: string
          situacao_posterior: string | null
          status: string
          valor_base_posterior: Json | null
          valor_final: Json | null
          valor_original: Json | null
          valor_sugerido: Json | null
          verificado_em: string | null
        }
        ComputedFields: never
        Insert: {
          coluna: string
          comentario?: string
          created_at?: string
          criado_por?: string | null
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          linha: number
          origem?: string
          processamento_id: string
          regra_codigo: string
          regra_texto?: string | null
          rodada: string
          severidade?: string
          situacao_posterior?: string | null
          status?: string
          valor_base_posterior?: Json | null
          valor_final?: Json | null
          valor_original?: Json | null
          valor_sugerido?: Json | null
          verificado_em?: string | null
        }
        Update: {
          coluna?: string
          comentario?: string
          created_at?: string
          criado_por?: string | null
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          linha?: number
          origem?: string
          processamento_id?: string
          regra_codigo?: string
          regra_texto?: string | null
          rodada?: string
          severidade?: string
          situacao_posterior?: string | null
          status?: string
          valor_base_posterior?: Json | null
          valor_final?: Json | null
          valor_original?: Json | null
          valor_sugerido?: Json | null
          verificado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "analise_achados_processamento_id_fkey"
            columns: ["processamento_id"]
            isOneToOne: false
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      analise_rodadas: {
        Row: {
          created_at: string
          criado_por: string | null
          ordem: number
          processamento_id: string
          rodada: string
          status: string
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          ordem?: never
          processamento_id: string
          rodada?: string
          status?: string
          total?: number
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          ordem?: never
          processamento_id?: string
          rodada?: string
          status?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "analise_rodadas_processamento_id_fkey"
            columns: ["processamento_id"]
            isOneToOne: false
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      assistente_conversas: {
        Row: {
          documentos: string[]
          erro: string | null
          geracao: string
          mensagens: NonNullable<Json>
          pendente: string | null
          revisao: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          documentos?: string[]
          erro?: string | null
          geracao?: string
          mensagens?: NonNullable<Json>
          pendente?: string | null
          revisao?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          documentos?: string[]
          erro?: string | null
          geracao?: string
          mensagens?: NonNullable<Json>
          pendente?: string | null
          revisao?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      campos_origem_aneel: {
        Row: {
          arquivo: string
          coluna: string
          created_at: string
          fonte: string
          id: string
          tabela: string
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          coluna: string
          created_at?: string
          fonte: string
          id?: string
          tabela: string
        }
        Update: {
          arquivo?: string
          coluna?: string
          created_at?: string
          fonte?: string
          id?: string
          tabela?: string
        }
        Relationships: []
      }
      complemento_decisoes: {
        Row: {
          aba: string
          chave: string
          coluna: string
          colunas_chave: string[]
          created_at: string
          decidido_por: string
          decidido_user_id: string
          decisao: string
          frente: string
          id: string
          motivo: string
          processamento_anterior_id: string
          processamento_id: string
          valor_aprovado: Json | null
          valor_novo: Json | null
        }
        ComputedFields: never
        Insert: {
          aba: string
          chave: string
          coluna: string
          colunas_chave: string[]
          created_at?: string
          decidido_por: string
          decidido_user_id: string
          decisao: string
          frente: string
          id?: string
          motivo: string
          processamento_anterior_id: string
          processamento_id: string
          valor_aprovado?: Json | null
          valor_novo?: Json | null
        }
        Update: {
          aba?: string
          chave?: string
          coluna?: string
          colunas_chave?: string[]
          created_at?: string
          decidido_por?: string
          decidido_user_id?: string
          decisao?: string
          frente?: string
          id?: string
          motivo?: string
          processamento_anterior_id?: string
          processamento_id?: string
          valor_aprovado?: Json | null
          valor_novo?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "complemento_decisoes_processamento_anterior_id_fkey"
            columns: ["processamento_anterior_id"]
            isOneToOne: false
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complemento_decisoes_processamento_id_fkey"
            columns: ["processamento_id"]
            isOneToOne: false
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracoes_de_para: {
        Row: {
          aba: string
          created_at: string
          criado_por: string
          distribuidora: string
          frente: number
          id: string
          juncao: NonNullable<Json>
          layout_id: string
          mapeamento: NonNullable<Json>
          nome: string
          referencias: NonNullable<Json>
          versao: number
        }
        ComputedFields: never
        Insert: {
          aba: string
          created_at?: string
          criado_por: string
          distribuidora?: string
          frente?: number
          id?: string
          juncao?: NonNullable<Json>
          layout_id: string
          mapeamento?: NonNullable<Json>
          nome: string
          referencias?: NonNullable<Json>
          versao?: number
        }
        Update: {
          aba?: string
          created_at?: string
          criado_por?: string
          distribuidora?: string
          frente?: number
          id?: string
          juncao?: NonNullable<Json>
          layout_id?: string
          mapeamento?: NonNullable<Json>
          nome?: string
          referencias?: NonNullable<Json>
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "configuracoes_de_para_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "layouts_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      correlacoes_templates: {
        Row: {
          aba: string
          aprovado_por: string
          aprovado_user_id: string
          created_at: string
          frente: number
          id: string
          juncao: NonNullable<Json>
          layout_id: string
          mapeamento: NonNullable<Json>
          nome: string
          observacoes: string
          template_ids: string[]
          versao: number
        }
        ComputedFields: never
        Insert: {
          aba: string
          aprovado_por: string
          aprovado_user_id: string
          created_at?: string
          frente?: number
          id?: string
          juncao: NonNullable<Json>
          layout_id: string
          mapeamento: NonNullable<Json>
          nome: string
          observacoes?: string
          template_ids: string[]
          versao: number
        }
        Update: {
          aba?: string
          aprovado_por?: string
          aprovado_user_id?: string
          created_at?: string
          frente?: number
          id?: string
          juncao?: NonNullable<Json>
          layout_id?: string
          mapeamento?: NonNullable<Json>
          nome?: string
          observacoes?: string
          template_ids?: string[]
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "correlacoes_templates_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "layouts_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      documento_buscas: {
        Row: {
          candidato: Json | null
          consulta: string
          created_at: string
          decidido_em: string | null
          decidido_por: string | null
          documento_id: string
          id: string
          resultados: NonNullable<Json>
          sites: string[]
          status: string
        }
        ComputedFields: never
        Insert: {
          candidato?: Json | null
          consulta: string
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          documento_id: string
          id?: string
          resultados?: NonNullable<Json>
          sites?: string[]
          status?: string
        }
        Update: {
          candidato?: Json | null
          consulta?: string
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          documento_id?: string
          id?: string
          resultados?: NonNullable<Json>
          sites?: string[]
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "documento_buscas_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
        ]
      }
      documento_indexacao_trechos: {
        Row: {
          conteudo: string
          embedding: string
          indexacao_id: string
          ordem: number
        }
        ComputedFields: never
        Insert: {
          conteudo: string
          embedding: string
          indexacao_id: string
          ordem: number
        }
        Update: {
          conteudo?: string
          embedding?: string
          indexacao_id?: string
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "documento_indexacao_trechos_indexacao_id_fkey"
            columns: ["indexacao_id"]
            isOneToOne: false
            referencedRelation: "documento_indexacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      documento_indexacoes: {
        Row: {
          caracteres: number
          concluido: number
          created_at: string
          documento_id: string
          erro: string | null
          esperada: string | null
          id: string
          lease: string | null
          lease_em: string | null
          meta: NonNullable<Json>
          partes: NonNullable<Json>
          status: string
          substitui: boolean
          total: number
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          caracteres: number
          concluido?: number
          created_at?: string
          documento_id: string
          erro?: string | null
          esperada?: string | null
          id?: string
          lease?: string | null
          lease_em?: string | null
          meta: NonNullable<Json>
          partes: NonNullable<Json>
          status?: string
          substitui: boolean
          total: number
          usuario_id: string
        }
        Update: {
          caracteres?: number
          concluido?: number
          created_at?: string
          documento_id?: string
          erro?: string | null
          esperada?: string | null
          id?: string
          lease?: string | null
          lease_em?: string | null
          meta?: NonNullable<Json>
          partes?: NonNullable<Json>
          status?: string
          substitui?: boolean
          total?: number
          usuario_id?: string
        }
        Relationships: []
      }
      documento_trechos: {
        Row: {
          conteudo: string
          documento_id: string
          embedding: string | null
          id: string
          ordem: number
        }
        ComputedFields: never
        Insert: {
          conteudo: string
          documento_id: string
          embedding?: string | null
          id?: string
          ordem: number
        }
        Update: {
          conteudo?: string
          documento_id?: string
          embedding?: string | null
          id?: string
          ordem?: number
        }
        Relationships: [
          {
            foreignKeyName: "documento_trechos_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
        ]
      }
      documento_versoes: {
        Row: {
          arquivo_path: string | null
          created_at: string
          data_publicacao: string | null
          documento_id: string
          id: string
          indexacao_id: string | null
          substituido_por: string | null
          texto: string
          texto_path: string | null
          url_origem: string | null
          versao: string | null
        }
        ComputedFields: never
        Insert: {
          arquivo_path?: string | null
          created_at?: string
          data_publicacao?: string | null
          documento_id: string
          id?: string
          indexacao_id?: string | null
          substituido_por?: string | null
          texto?: string
          texto_path?: string | null
          url_origem?: string | null
          versao?: string | null
        }
        Update: {
          arquivo_path?: string | null
          created_at?: string
          data_publicacao?: string | null
          documento_id?: string
          id?: string
          indexacao_id?: string | null
          substituido_por?: string | null
          texto?: string
          texto_path?: string | null
          url_origem?: string | null
          versao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documento_versoes_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos: {
        Row: {
          arquivo_nome: string | null
          arquivo_path: string | null
          caracteres: number
          created_at: string
          criado_por: string | null
          data_publicacao: string | null
          id: string
          indexacao_id: string | null
          nome: string
          orgao: string | null
          padroes_processos: string[]
          padroes_versao: number
          texto: string
          texto_path: string | null
          tipo: string
          updated_at: string
          url_origem: string | null
          versao: string | null
        }
        ComputedFields: never
        Insert: {
          arquivo_nome?: string | null
          arquivo_path?: string | null
          caracteres?: number
          created_at?: string
          criado_por?: string | null
          data_publicacao?: string | null
          id?: string
          indexacao_id?: string | null
          nome: string
          orgao?: string | null
          padroes_processos?: string[]
          padroes_versao?: number
          texto?: string
          texto_path?: string | null
          tipo?: string
          updated_at?: string
          url_origem?: string | null
          versao?: string | null
        }
        Update: {
          arquivo_nome?: string | null
          arquivo_path?: string | null
          caracteres?: number
          created_at?: string
          criado_por?: string | null
          data_publicacao?: string | null
          id?: string
          indexacao_id?: string | null
          nome?: string
          orgao?: string | null
          padroes_processos?: string[]
          padroes_versao?: number
          texto?: string
          texto_path?: string | null
          tipo?: string
          updated_at?: string
          url_origem?: string | null
          versao?: string | null
        }
        Relationships: []
      }
      entrega_conclusoes: {
        Row: {
          acao: string
          autor: string
          autor_user_id: string
          created_at: string
          entrega_id: string
          id: string
          motivo: string
          pendencias: NonNullable<Json>
          percentual_medido: number
        }
        ComputedFields: never
        Insert: {
          acao: string
          autor: string
          autor_user_id: string
          created_at?: string
          entrega_id: string
          id?: string
          motivo: string
          pendencias?: NonNullable<Json>
          percentual_medido: number
        }
        Update: {
          acao?: string
          autor?: string
          autor_user_id?: string
          created_at?: string
          entrega_id?: string
          id?: string
          motivo?: string
          pendencias?: NonNullable<Json>
          percentual_medido?: number
        }
        Relationships: [
          {
            foreignKeyName: "entrega_conclusoes_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      entrega_justificativas: {
        Row: {
          aba: string
          aprovado_em: string
          aprovado_por: string
          aprovado_user_id: string | null
          coluna: string
          entrega_id: string
          id: string
          justificativa: string
        }
        ComputedFields: never
        Insert: {
          aba: string
          aprovado_em?: string
          aprovado_por: string
          aprovado_user_id?: string | null
          coluna?: string
          entrega_id: string
          id?: string
          justificativa: string
        }
        Update: {
          aba?: string
          aprovado_em?: string
          aprovado_por?: string
          aprovado_user_id?: string | null
          coluna?: string
          entrega_id?: string
          id?: string
          justificativa?: string
        }
        Relationships: [
          {
            foreignKeyName: "entrega_justificativas_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      entregas_aneel: {
        Row: {
          abas: string[]
          created_at: string
          criado_por: string | null
          distribuidora: string
          escolhas: NonNullable<Json>
          id: string
          layout_id: string | null
          periodo_fim: string | null
          periodo_inicio: string | null
          referencia: string
          tipo_laudo: string
        }
        ComputedFields: never
        Insert: {
          abas?: string[]
          created_at?: string
          criado_por?: string | null
          distribuidora: string
          escolhas?: NonNullable<Json>
          id?: string
          layout_id?: string | null
          periodo_fim?: string | null
          periodo_inicio?: string | null
          referencia: string
          tipo_laudo?: string
        }
        Update: {
          abas?: string[]
          created_at?: string
          criado_por?: string | null
          distribuidora?: string
          escolhas?: NonNullable<Json>
          id?: string
          layout_id?: string | null
          periodo_fim?: string | null
          periodo_inicio?: string | null
          referencia?: string
          tipo_laudo?: string
        }
        Relationships: [
          {
            foreignKeyName: "entregas_aneel_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "layouts_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      exibicao_telas: {
        Row: {
          atualizado_por: string | null
          id: boolean
          passos_ocultos: number[]
          telas_ocultas: string[]
          updated_at: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          id?: boolean
          passos_ocultos?: number[]
          telas_ocultas?: string[]
          updated_at?: string
          versao?: number
        }
        Update: {
          atualizado_por?: string | null
          id?: boolean
          passos_ocultos?: number[]
          telas_ocultas?: string[]
          updated_at?: string
          versao?: number
        }
        Relationships: []
      }
      exibicao_telas_eventos: {
        Row: {
          autor: string
          autor_user_id: string
          created_at: string
          id: string
          passos_ocultos: number[]
          telas_ocultas: string[]
          versao: number
        }
        ComputedFields: never
        Insert: {
          autor: string
          autor_user_id: string
          created_at?: string
          id?: string
          passos_ocultos?: number[]
          telas_ocultas: string[]
          versao: number
        }
        Update: {
          autor?: string
          autor_user_id?: string
          created_at?: string
          id?: string
          passos_ocultos?: number[]
          telas_ocultas?: string[]
          versao?: number
        }
        Relationships: []
      }
      formatacao_criticas: {
        Row: {
          celulas: number
          conjunto: NonNullable<Json>
          created_at: string
          criado_por: string | null
          dados_path: string | null
          formato: string
          herdado_de: string | null
          nao_executadas: NonNullable<Json>
          processamento_id: string
          resolucao: Json | null
          resumo: NonNullable<Json>
          situacao: string
          total: number
        }
        ComputedFields: never
        Insert: {
          celulas: number
          conjunto?: NonNullable<Json>
          created_at?: string
          criado_por?: string | null
          dados_path?: string | null
          formato?: string
          herdado_de?: string | null
          nao_executadas?: NonNullable<Json>
          processamento_id: string
          resolucao?: Json | null
          resumo?: NonNullable<Json>
          situacao: string
          total: number
        }
        Update: {
          celulas?: number
          conjunto?: NonNullable<Json>
          created_at?: string
          criado_por?: string | null
          dados_path?: string | null
          formato?: string
          herdado_de?: string | null
          nao_executadas?: NonNullable<Json>
          processamento_id?: string
          resolucao?: Json | null
          resumo?: NonNullable<Json>
          situacao?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "formatacao_criticas_processamento_id_fkey"
            columns: ["processamento_id"]
            isOneToOne: true
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      ia_registros: {
        Row: {
          aba: string
          created_at: string
          id: string
          layout_id: string | null
          prompt: string
          resposta: string
          tipo: string
          usuario: string
        }
        ComputedFields: never
        Insert: {
          aba?: string
          created_at?: string
          id?: string
          layout_id?: string | null
          prompt: string
          resposta?: string
          tipo: string
          usuario?: string
        }
        Update: {
          aba?: string
          created_at?: string
          id?: string
          layout_id?: string | null
          prompt?: string
          resposta?: string
          tipo?: string
          usuario?: string
        }
        Relationships: []
      }
      layouts_aneel: {
        Row: {
          abas_habilitadas: string[] | null
          arquivo_nome: string | null
          arquivo_path: string | null
          atual: boolean
          created_at: string
          criado_por: string | null
          criticas_config: Json | null
          estrutura: NonNullable<Json>
          id: string
          nome: string
          quadros_fixos: string[]
          versao_configuracao: number
        }
        ComputedFields: never
        Insert: {
          abas_habilitadas?: string[] | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          atual?: boolean
          created_at?: string
          criado_por?: string | null
          criticas_config?: Json | null
          estrutura?: NonNullable<Json>
          id?: string
          nome: string
          quadros_fixos?: string[]
          versao_configuracao?: number
        }
        Update: {
          abas_habilitadas?: string[] | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          atual?: boolean
          created_at?: string
          criado_por?: string | null
          criticas_config?: Json | null
          estrutura?: NonNullable<Json>
          id?: string
          nome?: string
          quadros_fixos?: string[]
          versao_configuracao?: number
        }
        Relationships: []
      }
      lotes_fracionados: {
        Row: {
          aba: string
          created_at: string
          criado_por: string
          entrega_id: string | null
          frente: number
          grupos: NonNullable<Json>
          id: string
          layout_id: string | null
          partes: NonNullable<Json>
          revisao: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aba: string
          created_at?: string
          criado_por?: string
          entrega_id?: string | null
          frente?: number
          grupos: NonNullable<Json>
          id?: string
          layout_id?: string | null
          partes: NonNullable<Json>
          revisao?: number
          updated_at?: string
        }
        Update: {
          aba?: string
          created_at?: string
          criado_por?: string
          entrega_id?: string | null
          frente?: number
          grupos?: NonNullable<Json>
          id?: string
          layout_id?: string | null
          partes?: NonNullable<Json>
          revisao?: number
          updated_at?: string
        }
        Relationships: []
      }
      perfis_configuracao: {
        Row: {
          aba: string
          atualizado_por: string
          created_at: string
          definicao: NonNullable<Json>
          id: string
          layout_nome: string
          motivo: string
          nome: string
          updated_at: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          aba: string
          atualizado_por?: string
          created_at?: string
          definicao: NonNullable<Json>
          id?: string
          layout_nome?: string
          motivo?: string
          nome: string
          updated_at?: string
          versao?: number
        }
        Update: {
          aba?: string
          atualizado_por?: string
          created_at?: string
          definicao?: NonNullable<Json>
          id?: string
          layout_nome?: string
          motivo?: string
          nome?: string
          updated_at?: string
          versao?: number
        }
        Relationships: []
      }
      perfis_configuracao_ativacoes: {
        Row: {
          autor: string
          created_at: string
          hash_definicao: string
          id: string
          motivo: string
          ordem: number
          perfil_id: string
          tipo: string
          versao_anterior: number
          versao_ativada: number
        }
        ComputedFields: never
        Insert: {
          autor: string
          created_at?: string
          hash_definicao: string
          id?: string
          motivo: string
          ordem?: number
          perfil_id: string
          tipo: string
          versao_anterior: number
          versao_ativada: number
        }
        Update: {
          autor?: string
          created_at?: string
          hash_definicao?: string
          id?: string
          motivo?: string
          ordem?: number
          perfil_id?: string
          tipo?: string
          versao_anterior?: number
          versao_ativada?: number
        }
        Relationships: [
          {
            foreignKeyName: "perfis_configuracao_ativacoes_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfis_configuracao"
            referencedColumns: ["id"]
          },
        ]
      }
      perfis_configuracao_versoes: {
        Row: {
          created_at: string
          criado_por: string
          definicao: NonNullable<Json>
          estado: string
          id: string
          motivo: string
          origem_versao: number | null
          perfil_id: string
          validacao: Json | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string
          definicao: NonNullable<Json>
          estado?: string
          id?: string
          motivo?: string
          origem_versao?: number | null
          perfil_id: string
          validacao?: Json | null
          versao: number
        }
        Update: {
          created_at?: string
          criado_por?: string
          definicao?: NonNullable<Json>
          estado?: string
          id?: string
          motivo?: string
          origem_versao?: number | null
          perfil_id?: string
          validacao?: Json | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "perfis_configuracao_versoes_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfis_configuracao"
            referencedColumns: ["id"]
          },
        ]
      }
      processamentos_aneel: {
        Row: {
          aba: string
          arquivos: string[]
          chaves_complementacao: string[]
          chaves_por_frente: NonNullable<Json>
          cobertura: Json | null
          created_at: string
          criado_por: string | null
          dados_path: string | null
          distribuidora: string | null
          entrega_id: string | null
          excluido_em: string | null
          excluido_motivo: string | null
          excluido_por: string | null
          id: string
          juncao: NonNullable<Json>
          layout_id: string | null
          linhas: number
          mapeamento: NonNullable<Json>
          nome: string
          processamento_anterior_id: string | null
        }
        ComputedFields: never
        Insert: {
          aba: string
          arquivos?: string[]
          chaves_complementacao?: string[]
          chaves_por_frente?: NonNullable<Json>
          cobertura?: Json | null
          created_at?: string
          criado_por?: string | null
          dados_path?: string | null
          distribuidora?: string | null
          entrega_id?: string | null
          excluido_em?: string | null
          excluido_motivo?: string | null
          excluido_por?: string | null
          id?: string
          juncao?: NonNullable<Json>
          layout_id?: string | null
          linhas?: number
          mapeamento?: NonNullable<Json>
          nome: string
          processamento_anterior_id?: string | null
        }
        Update: {
          aba?: string
          arquivos?: string[]
          chaves_complementacao?: string[]
          chaves_por_frente?: NonNullable<Json>
          cobertura?: Json | null
          created_at?: string
          criado_por?: string | null
          dados_path?: string | null
          distribuidora?: string | null
          entrega_id?: string | null
          excluido_em?: string | null
          excluido_motivo?: string | null
          excluido_por?: string | null
          id?: string
          juncao?: NonNullable<Json>
          layout_id?: string | null
          linhas?: number
          mapeamento?: NonNullable<Json>
          nome?: string
          processamento_anterior_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "processamentos_aneel_entrega_id_fkey"
            columns: ["entrega_id"]
            isOneToOne: false
            referencedRelation: "entregas_aneel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processamentos_aneel_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "layouts_aneel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "processamentos_aneel_processamento_anterior_id_fkey"
            columns: ["processamento_anterior_id"]
            isOneToOne: false
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      processamentos_exclusoes: {
        Row: {
          acao: string
          autor: string
          autor_user_id: string
          created_at: string
          id: string
          motivo: string
          processamento_id: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          autor: string
          autor_user_id: string
          created_at?: string
          id?: string
          motivo: string
          processamento_id: string
        }
        Update: {
          acao?: string
          autor?: string
          autor_user_id?: string
          created_at?: string
          id?: string
          motivo?: string
          processamento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "processamentos_exclusoes_processamento_id_fkey"
            columns: ["processamento_id"]
            isOneToOne: false
            referencedRelation: "processamentos_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
      tabelas_dominio: {
        Row: {
          atualizado_por: string
          colunas: string[]
          colunas_chave: string[]
          colunas_resultado: string[]
          created_at: string
          descricao: string
          id: string
          linhas: NonNullable<Json>
          motivo: string
          nome: string
          referencia_partes: Json | null
          updated_at: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string
          colunas: string[]
          colunas_chave?: string[]
          colunas_resultado?: string[]
          created_at?: string
          descricao?: string
          id?: string
          linhas?: NonNullable<Json>
          motivo?: string
          nome: string
          referencia_partes?: Json | null
          updated_at?: string
          versao?: number
        }
        Update: {
          atualizado_por?: string
          colunas?: string[]
          colunas_chave?: string[]
          colunas_resultado?: string[]
          created_at?: string
          descricao?: string
          id?: string
          linhas?: NonNullable<Json>
          motivo?: string
          nome?: string
          referencia_partes?: Json | null
          updated_at?: string
          versao?: number
        }
        Relationships: []
      }
      tabelas_dominio_versoes: {
        Row: {
          colunas: string[]
          colunas_chave: string[]
          colunas_resultado: string[]
          created_at: string
          criado_por: string
          id: string
          linhas: NonNullable<Json>
          motivo: string
          referencia_partes: Json | null
          tabela_id: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          colunas: string[]
          colunas_chave?: string[]
          colunas_resultado?: string[]
          created_at?: string
          criado_por?: string
          id?: string
          linhas: NonNullable<Json>
          motivo?: string
          referencia_partes?: Json | null
          tabela_id: string
          versao: number
        }
        Update: {
          colunas?: string[]
          colunas_chave?: string[]
          colunas_resultado?: string[]
          created_at?: string
          criado_por?: string
          id?: string
          linhas?: NonNullable<Json>
          motivo?: string
          referencia_partes?: Json | null
          tabela_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "tabelas_dominio_versoes_tabela_id_fkey"
            columns: ["tabela_id"]
            isOneToOne: false
            referencedRelation: "tabelas_dominio"
            referencedColumns: ["id"]
          },
        ]
      }
      templates_de_para: {
        Row: {
          aba: string
          arquivo_nome: string
          arquivo_path: string
          created_at: string
          criado_por: string
          criado_user_id: string
          frente: number
          id: string
          lado: string
          layout_id: string
          nome: string
          resumo: NonNullable<Json>
          versao: number
        }
        ComputedFields: never
        Insert: {
          aba: string
          arquivo_nome: string
          arquivo_path: string
          created_at?: string
          criado_por: string
          criado_user_id: string
          frente?: number
          id?: string
          lado: string
          layout_id: string
          nome: string
          resumo: NonNullable<Json>
          versao: number
        }
        Update: {
          aba?: string
          arquivo_nome?: string
          arquivo_path?: string
          created_at?: string
          criado_por?: string
          criado_user_id?: string
          frente?: number
          id?: string
          lado?: string
          layout_id?: string
          nome?: string
          resumo?: NonNullable<Json>
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "templates_de_para_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "layouts_aneel"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      amostra_documento: {
        Args: { p_id: string }
        Returns: {
          conteudo: string
        }[]
      }
      ativar_politica_sem_valor_roa: {
        Args: {
          p_confirmado: boolean
          p_destino: number
          p_esperada: number
          p_motivo: string
          p_perfil: string
          p_quem: string
        }
        Returns: boolean
      }
      ativar_versao_perfil_registrada: {
        Args: {
          p_confirmado: boolean
          p_destino: number
          p_esperada: number
          p_motivo: string
          p_perfil: string
          p_quem: string
        }
        Returns: boolean
      }
      buscar_trechos: {
        Args: { consulta: string; ids: string[]; limite: number }
        Returns: {
          conteudo: string
          documento_id: string
          ordem: number
          similaridade: number
        }[]
      }
      conferir_auditoria_tipos_v4: {
        Args: { p_evidencia: Json }
        Returns: boolean
      }
      confirmar_bloco_documento: {
        Args: {
          p_bloco: number
          p_id: string
          p_lease: string
          p_trechos: Json
        }
        Returns: boolean
      }
      confirmar_correcao_aneel: {
        Args: {
          p_aceitar: boolean
          p_achado: string
          p_cobertura: Json
          p_path_anterior: string
          p_path_novo: string
          p_user: string
          p_valor: Json
        }
        Returns: boolean
      }
      documento_comprimento_utf16: {
        Args: { p_texto: string }
        Returns: number
      }
      limpar_trechos_legados: { Args: { p_documento: string }; Returns: number }
      publicar_documento_indexado: {
        Args: { p_id: string; p_texto?: string; p_usuario: string }
        Returns: string
      }
      retornar_versao_perfil_registrada: {
        Args: {
          p_confirmado: boolean
          p_esperada: number
          p_evento: string
          p_motivo: string
          p_perfil: string
          p_quem: string
        }
        Returns: boolean
      }
      salvar_documentos_padrao: { Args: { p_itens: Json }; Returns: undefined }
      salvar_exibicao_telas: {
        Args: {
          p_autor: string
          p_esperada: number
          p_ocultas: string[]
          p_user: string
        }
        Returns: boolean
      }
      salvar_exibicao_telas_passos: {
        Args: {
          p_autor: string
          p_esperada: number
          p_ocultas: string[]
          p_passos: number[]
          p_user: string
        }
        Returns: boolean
      }
      salvar_tabela_dominio_referencia: {
        Args: {
          p_autor: string
          p_chaves: string[]
          p_descricao: string
          p_esperada: number
          p_id: string
          p_motivo: string
          p_nome: string
          p_referencia: Json
          p_resultados: string[]
        }
        Returns: string
      }
      selecionar_versao_perfil_t10: {
        Args: {
          p_confirmado: boolean
          p_destino: number
          p_esperada: number
          p_perfil: string
          p_quem: string
          p_retorno?: boolean
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
