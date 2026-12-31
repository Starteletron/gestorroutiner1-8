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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      access_requests: {
        Row: {
          aprovado_por: string | null
          cargo: string | null
          cnpj_cpf_busca: string | null
          company_id: string | null
          cpf: string | null
          created_at: string
          dias_teste: number | null
          email: string
          escritorio_cnpj: string | null
          escritorio_nome: string | null
          id: string
          motivo_rejeicao: string | null
          nome: string
          status: string
          telefone: string | null
          tenant_id: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aprovado_por?: string | null
          cargo?: string | null
          cnpj_cpf_busca?: string | null
          company_id?: string | null
          cpf?: string | null
          created_at?: string
          dias_teste?: number | null
          email: string
          escritorio_cnpj?: string | null
          escritorio_nome?: string | null
          id?: string
          motivo_rejeicao?: string | null
          nome: string
          status?: string
          telefone?: string | null
          tenant_id?: string | null
          tipo: string
          updated_at?: string
        }
        Update: {
          aprovado_por?: string | null
          cargo?: string | null
          cnpj_cpf_busca?: string | null
          company_id?: string | null
          cpf?: string | null
          created_at?: string
          dias_teste?: number | null
          email?: string
          escritorio_cnpj?: string | null
          escritorio_nome?: string | null
          id?: string
          motivo_rejeicao?: string | null
          nome?: string
          status?: string
          telefone?: string | null
          tenant_id?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_expense_monthly_payments: {
        Row: {
          ano_mes: string
          created_at: string
          data_pagamento: string | null
          expense_id: string
          id: string
          pago: boolean
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          ano_mes: string
          created_at?: string
          data_pagamento?: string | null
          expense_id: string
          id?: string
          pago?: boolean
          tenant_id?: string | null
        }
        Update: {
          ano_mes?: string
          created_at?: string
          data_pagamento?: string | null
          expense_id?: string
          id?: string
          pago?: boolean
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounting_expense_monthly_payments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "accounting_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_expense_monthly_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_expenses: {
        Row: {
          categoria: string
          created_at: string
          created_by: string | null
          data_pagamento: string | null
          data_vencimento: string
          descricao: string
          forma_pagamento: string | null
          fornecedor: string | null
          id: string
          observacao: string | null
          recorrente: boolean | null
          status: string
          tenant_id: string | null
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria: string
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento: string
          descricao: string
          forma_pagamento?: string | null
          fornecedor?: string | null
          id?: string
          observacao?: string | null
          recorrente?: boolean | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          valor: number
        }
        Update: {
          categoria?: string
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string
          descricao?: string
          forma_pagamento?: string | null
          fornecedor?: string | null
          id?: string
          observacao?: string | null
          recorrente?: boolean | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "accounting_expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_income: {
        Row: {
          categoria: string
          company_id: string | null
          created_at: string
          created_by: string | null
          data_recebimento: string | null
          data_vencimento: string
          descricao: string
          forma_pagamento: string | null
          id: string
          observacao: string | null
          referencia: string | null
          status: string
          tenant_id: string | null
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          data_recebimento?: string | null
          data_vencimento: string
          descricao: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          referencia?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          valor: number
        }
        Update: {
          categoria?: string
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          data_recebimento?: string | null
          data_vencimento?: string
          descricao?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          referencia?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "accounting_income_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_income_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_receivables: {
        Row: {
          company_id: string
          created_at: string
          id: string
          meses_atrasados: number | null
          observacao: string | null
          proxima_cobranca: string | null
          status: string
          tenant_id: string | null
          ultima_cobranca: string | null
          updated_at: string
          valor_devido: number
          valor_pago: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          meses_atrasados?: number | null
          observacao?: string | null
          proxima_cobranca?: string | null
          status?: string
          tenant_id?: string | null
          ultima_cobranca?: string | null
          updated_at?: string
          valor_devido?: number
          valor_pago?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          meses_atrasados?: number | null
          observacao?: string | null
          proxima_cobranca?: string | null
          status?: string
          tenant_id?: string | null
          ultima_cobranca?: string | null
          updated_at?: string
          valor_devido?: number
          valor_pago?: number
        }
        Relationships: [
          {
            foreignKeyName: "accounting_receivables_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_receivables_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      advance_confirmations: {
        Row: {
          company_id: string
          created_at: string
          descricao: string | null
          id: string
          member_id: string
          responded_at: string | null
          status: string
          transaction_id: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          descricao?: string | null
          id?: string
          member_id: string
          responded_at?: string | null
          status?: string
          transaction_id: string
          updated_at?: string
          valor: number
        }
        Update: {
          company_id?: string
          created_at?: string
          descricao?: string | null
          id?: string
          member_id?: string
          responded_at?: string | null
          status?: string
          transaction_id?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "advance_confirmations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advance_confirmations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advance_confirmations_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: true
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_custom_options: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          tipo: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          tipo: string
          valor: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          tipo?: string
          valor?: string
        }
        Relationships: []
      }
      api_key_usage_logs: {
        Row: {
          api_key_id: string
          created_at: string | null
          endpoint: string
          id: string
          ip_address: unknown
          method: string
          response_time_ms: number | null
          status_code: number | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          api_key_id: string
          created_at?: string | null
          endpoint: string
          id?: string
          ip_address?: unknown
          method: string
          response_time_ms?: number | null
          status_code?: number | null
          user_agent?: string | null
        }
        Update: {
          api_key_id?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          ip_address?: unknown
          method?: string
          response_time_ms?: number | null
          status_code?: number | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_key_usage_logs_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          created_at: string | null
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean | null
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          name: string
          permissions: Json | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          name: string
          permissions?: Json | null
          tenant_id: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          name?: string
          permissions?: Json | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      app_releases: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          file_name: string | null
          file_size_bytes: number | null
          file_url: string
          id: string
          notas: string | null
          plataforma: string
          publicado_em: string
          updated_at: string
          versao: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_size_bytes?: number | null
          file_url: string
          id?: string
          notas?: string | null
          plataforma?: string
          publicado_em?: string
          updated_at?: string
          versao: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_size_bytes?: number | null
          file_url?: string
          id?: string
          notas?: string | null
          plataforma?: string
          publicado_em?: string
          updated_at?: string
          versao?: string
        }
        Relationships: []
      }
      bling_integrations: {
        Row: {
          access_token: string | null
          client_id: string | null
          client_secret: string | null
          company_id: string
          created_at: string | null
          id: string
          is_active: boolean | null
          last_test_at: string | null
          last_test_status: string | null
          refresh_token: string | null
          token_expires_at: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          client_id?: string | null
          client_secret?: string | null
          company_id: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          last_test_at?: string | null
          last_test_status?: string | null
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Update: {
          access_token?: string | null
          client_id?: string | null
          client_secret?: string | null
          company_id?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          last_test_at?: string | null
          last_test_status?: string | null
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bling_integrations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_modules: {
        Row: {
          branch_id: string
          company_id: string
          created_at: string
          enabled: boolean
          id: string
          module_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          company_id: string
          created_at?: string
          enabled?: boolean
          id?: string
          module_key: string
          updated_at?: string
        }
        Update: {
          branch_id?: string
          company_id?: string
          created_at?: string
          enabled?: boolean
          id?: string
          module_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_modules_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_modules_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          all_day: boolean | null
          assigned_to: string | null
          color: string | null
          company_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          departamento: Database["public"]["Enums"]["department_type"] | null
          description: string | null
          end_date: string | null
          event_type: string
          id: string
          priority: string | null
          recurrence: string | null
          reminder_minutes: number | null
          start_date: string
          status: string | null
          subject: string | null
          title: string
          updated_at: string
          was_on_time: boolean | null
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean | null
          assigned_to?: string | null
          color?: string | null
          company_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          departamento?: Database["public"]["Enums"]["department_type"] | null
          description?: string | null
          end_date?: string | null
          event_type?: string
          id?: string
          priority?: string | null
          recurrence?: string | null
          reminder_minutes?: number | null
          start_date: string
          status?: string | null
          subject?: string | null
          title: string
          updated_at?: string
          was_on_time?: boolean | null
        }
        Update: {
          all_day?: boolean | null
          assigned_to?: string | null
          color?: string | null
          company_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          departamento?: Database["public"]["Enums"]["department_type"] | null
          description?: string | null
          end_date?: string | null
          event_type?: string
          id?: string
          priority?: string | null
          recurrence?: string | null
          reminder_minutes?: number | null
          start_date?: string
          status?: string | null
          subject?: string | null
          title?: string
          updated_at?: string
          was_on_time?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_history: {
        Row: {
          action: string
          certificate_id: string | null
          certificate_type: string | null
          certificate_valid_until: string | null
          certificate_value: number | null
          changed_by: string | null
          changed_by_name: string | null
          company_id: string
          created_at: string
          environment: string | null
          holder_name: string | null
          id: string
          notes: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          certificate_id?: string | null
          certificate_type?: string | null
          certificate_valid_until?: string | null
          certificate_value?: number | null
          changed_by?: string | null
          changed_by_name?: string | null
          company_id: string
          created_at?: string
          environment?: string | null
          holder_name?: string | null
          id?: string
          notes?: string | null
          tenant_id?: string | null
        }
        Update: {
          action?: string
          certificate_id?: string | null
          certificate_type?: string | null
          certificate_valid_until?: string | null
          certificate_value?: number | null
          changed_by?: string | null
          changed_by_name?: string | null
          company_id?: string
          created_at?: string
          environment?: string | null
          holder_name?: string | null
          id?: string
          notes?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificate_history_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_notification_company_settings: {
        Row: {
          alerts_enabled: boolean
          company_id: string
          email_enabled: boolean
          notes: string | null
          tenant_id: string
          updated_at: string
          whatsapp_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          alerts_enabled?: boolean
          company_id: string
          email_enabled?: boolean
          notes?: string | null
          tenant_id: string
          updated_at?: string
          whatsapp_enabled?: boolean
        }
        Update: {
          alerts_enabled?: boolean
          company_id?: string
          email_enabled?: boolean
          notes?: string | null
          tenant_id?: string
          updated_at?: string
          whatsapp_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "certificate_notification_company_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_notification_company_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_notification_log: {
        Row: {
          certificate_type: string | null
          certificate_valid_until: string | null
          channel: string
          company_id: string | null
          created_at: string
          error: string | null
          id: string
          idempotency_key: string
          provider_message_id: string | null
          recipient_email: string | null
          recipient_kind: string | null
          recipient_name: string | null
          recipient_phone: string | null
          stage_days: number
          status: string
          tenant_id: string | null
          trigger_source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          certificate_type?: string | null
          certificate_valid_until?: string | null
          channel: string
          company_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          idempotency_key: string
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_kind?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          stage_days: number
          status?: string
          tenant_id?: string | null
          trigger_source?: string
          updated_at?: string
        }
        Update: {
          certificate_type?: string | null
          certificate_valid_until?: string | null
          channel?: string
          company_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          idempotency_key?: string
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_kind?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          stage_days?: number
          status?: string
          tenant_id?: string | null
          trigger_source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificate_notification_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_notification_recipients: {
        Row: {
          active: boolean
          channels: string[]
          company_id: string | null
          created_at: string
          email: string | null
          id: string
          kind: string
          name: string
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          channels?: string[]
          company_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          name: string
          phone?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          channels?: string[]
          company_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          name?: string
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificate_notification_recipients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_notification_recipients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_notification_settings: {
        Row: {
          created_at: string
          email_enabled: boolean
          enabled: boolean
          id: string
          last_run_at: string | null
          notify_admin: boolean
          notify_colaborador: boolean
          notify_outros: boolean
          notify_rt_principal: boolean
          notify_rt_secundarios: boolean
          send_hour: number
          stages: number[]
          templates: NonNullable<Json>
          tenant_id: string
          timezone: string
          updated_at: string
          whatsapp_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_enabled?: boolean
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          notify_admin?: boolean
          notify_colaborador?: boolean
          notify_outros?: boolean
          notify_rt_principal?: boolean
          notify_rt_secundarios?: boolean
          send_hour?: number
          stages?: number[]
          templates?: NonNullable<Json>
          tenant_id: string
          timezone?: string
          updated_at?: string
          whatsapp_enabled?: boolean
        }
        Update: {
          created_at?: string
          email_enabled?: boolean
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          notify_admin?: boolean
          notify_colaborador?: boolean
          notify_outros?: boolean
          notify_rt_principal?: boolean
          notify_rt_secundarios?: boolean
          send_hour?: number
          stages?: number[]
          templates?: NonNullable<Json>
          tenant_id?: string
          timezone?: string
          updated_at?: string
          whatsapp_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "certificate_notification_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_sales: {
        Row: {
          cliente_documento: string | null
          cliente_nome: string
          company_id: string | null
          created_at: string
          data_emissao: string | null
          data_validade: string | null
          data_venda: string
          forma_pagamento: string | null
          id: string
          observacao: string | null
          quantidade: number
          status: string
          stock_id: string | null
          tenant_id: string | null
          tipo_certificado: string
          updated_at: string
          valor_total: number
          valor_unitario: number
          vendido_por: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_documento?: string | null
          cliente_nome: string
          company_id?: string | null
          created_at?: string
          data_emissao?: string | null
          data_validade?: string | null
          data_venda?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          quantidade?: number
          status?: string
          stock_id?: string | null
          tenant_id?: string | null
          tipo_certificado: string
          updated_at?: string
          valor_total: number
          valor_unitario: number
          vendido_por?: string | null
        }
        Update: {
          cliente_documento?: string | null
          cliente_nome?: string
          company_id?: string | null
          created_at?: string
          data_emissao?: string | null
          data_validade?: string | null
          data_venda?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          quantidade?: number
          status?: string
          stock_id?: string | null
          tenant_id?: string | null
          tipo_certificado?: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
          vendido_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificate_sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_sales_stock_id_fkey"
            columns: ["stock_id"]
            isOneToOne: false
            referencedRelation: "certificate_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_sales_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_stock: {
        Row: {
          created_at: string
          descricao: string | null
          fornecedor: string | null
          id: string
          preco_custo: number | null
          preco_venda: number
          quantidade_disponivel: number
          quantidade_minima: number | null
          tenant_id: string | null
          tipo: string
          updated_at: string
          validade_meses: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          fornecedor?: string | null
          id?: string
          preco_custo?: number | null
          preco_venda?: number
          quantidade_disponivel?: number
          quantidade_minima?: number | null
          tenant_id?: string | null
          tipo: string
          updated_at?: string
          validade_meses?: number | null
        }
        Update: {
          created_at?: string
          descricao?: string | null
          fornecedor?: string | null
          id?: string
          preco_custo?: number | null
          preco_venda?: number
          quantidade_disponivel?: number
          quantidade_minima?: number | null
          tenant_id?: string | null
          tipo?: string
          updated_at?: string
          validade_meses?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "certificate_stock_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      certificate_stock_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          motivo: string | null
          quantidade: number
          sale_id: string | null
          stock_id: string
          tenant_id: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          motivo?: string | null
          quantidade: number
          sale_id?: string | null
          stock_id: string
          tenant_id?: string | null
          tipo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          motivo?: string | null
          quantidade?: number
          sale_id?: string | null
          stock_id?: string
          tenant_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificate_stock_movements_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "certificate_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_stock_movements_stock_id_fkey"
            columns: ["stock_id"]
            isOneToOne: false
            referencedRelation: "certificate_stock"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificate_stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      chart_account_template_items: {
        Row: {
          aceita_imobilizado: boolean
          codigo: string
          codigo_pai: string | null
          created_at: string
          descricao: string
          grupo: string
          id: string
          natureza: string
          nivel: number
          ordem: number
          subgrupo: string | null
          template_id: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aceita_imobilizado?: boolean
          codigo: string
          codigo_pai?: string | null
          created_at?: string
          descricao: string
          grupo: string
          id?: string
          natureza?: string
          nivel?: number
          ordem?: number
          subgrupo?: string | null
          template_id: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          aceita_imobilizado?: boolean
          codigo?: string
          codigo_pai?: string | null
          created_at?: string
          descricao?: string
          grupo?: string
          id?: string
          natureza?: string
          nivel?: number
          ordem?: number
          subgrupo?: string | null
          template_id?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chart_account_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "chart_account_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      chart_account_templates: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          is_default: boolean
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          is_default?: boolean
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          is_default?: boolean
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      chart_accounts: {
        Row: {
          aceita_imobilizado: boolean
          ativo: boolean
          codigo: string
          company_id: string
          conta_pai_id: string | null
          created_at: string
          created_by: string | null
          descricao: string
          grupo: string
          id: string
          natureza: string
          nivel: number
          observacoes: string | null
          subgrupo: string | null
          tipo: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          aceita_imobilizado?: boolean
          ativo?: boolean
          codigo: string
          company_id: string
          conta_pai_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao: string
          grupo: string
          id?: string
          natureza?: string
          nivel?: number
          observacoes?: string | null
          subgrupo?: string | null
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aceita_imobilizado?: boolean
          ativo?: boolean
          codigo?: string
          company_id?: string
          conta_pai_id?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string
          grupo?: string
          id?: string
          natureza?: string
          nivel?: number
          observacoes?: string | null
          subgrupo?: string | null
          tipo?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chart_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chart_accounts_conta_pai_id_fkey"
            columns: ["conta_pai_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      client_document_emails: {
        Row: {
          company_id: string
          competence_id: string | null
          destinatarios: string[]
          enviado_em: string
          enviado_por: string | null
          escopo: string
          id: string
          quantidade: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competence_id?: string | null
          destinatarios?: string[]
          enviado_em?: string
          enviado_por?: string | null
          escopo: string
          id?: string
          quantidade?: number
        }
        Update: {
          company_id?: string
          competence_id?: string | null
          destinatarios?: string[]
          enviado_em?: string
          enviado_por?: string | null
          escopo?: string
          id?: string
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_document_emails_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notifications: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          lida: boolean
          link_destino: string | null
          mensagem: string
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          lida?: boolean
          link_destino?: string | null
          mensagem: string
          tipo: string
          titulo: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          lida?: boolean
          link_destino?: string | null
          mensagem?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_notifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_request_messages: {
        Row: {
          attachment_type: string | null
          attachment_url: string | null
          created_at: string
          id: string
          is_deleted: boolean | null
          is_internal: boolean
          message: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_type?: string | null
          attachment_url?: string | null
          created_at?: string
          id?: string
          is_deleted?: boolean | null
          is_internal?: boolean
          message: string
          request_id: string
          user_id: string
        }
        Update: {
          attachment_type?: string | null
          attachment_url?: string | null
          created_at?: string
          id?: string
          is_deleted?: boolean | null
          is_internal?: boolean
          message?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_request_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "client_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      client_requests: {
        Row: {
          attachment_url: string | null
          category: string
          company_id: string
          created_at: string
          id: string
          message: string
          protocol: string
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_url?: string | null
          category: string
          company_id: string
          created_at?: string
          id?: string
          message: string
          protocol: string
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attachment_url?: string | null
          category?: string
          company_id?: string
          created_at?: string
          id?: string
          message?: string
          protocol?: string
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          capital_inicial: number | null
          certificado_digital_tipo: string | null
          certificado_digital_ultima_verificacao: string | null
          certificado_digital_valor: number | null
          certificado_digital_vencimento: string | null
          certificate_document: string | null
          certificate_environment: string | null
          certificate_holder_name: string | null
          certificate_last_validation_at: string | null
          certificate_message: string | null
          certificate_password_encrypted: string | null
          certificate_status: string
          certificate_storage_path: string | null
          certificate_type: string | null
          certificate_uploaded_at: string | null
          certificate_valid_until: string | null
          cliente_desde: string | null
          cnae_principal: string | null
          cnaes: string | null
          cnaes_secundarios: string[] | null
          cnpj: string
          codigo_dominio: string | null
          configuracoes: Json | null
          controlar_saldo_uso_consumo: boolean
          cpf: string | null
          created_at: string
          data_nascimento: string | null
          dia_vencimento_honorario: number | null
          diretorio_certidoes: string | null
          diretorio_contabil: string | null
          diretorio_entradas: string | null
          diretorio_fiscal: string | null
          diretorio_impostos: string | null
          diretorio_notas_fiscais: string | null
          diretorio_obrigacoes: string | null
          diretorio_parcelamentos: string | null
          diretorio_pessoal: string | null
          diretorio_processual: string | null
          diretorio_raiz: string | null
          diretorio_saidas: string | null
          diretorio_servicos_prestados: string | null
          diretorio_servicos_tomados: string | null
          email: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_complemento: string | null
          endereco_numero: string | null
          endereco_rua: string | null
          endereco_uf: string | null
          estado_civil: string | null
          fiscal_ready_to_issue: boolean
          funcionarios_contratados: number | null
          google_drive_link: string | null
          id: string
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          limite_usuarios_cliente: number | null
          links_externos: Json | null
          login_2fa_admin_email: string | null
          login_2fa_copy_admin: boolean
          matriz_id: string | null
          nfce_csc: string | null
          nfce_serie: string | null
          nfce_token_id: string | null
          nome_completo: string | null
          nome_fantasia: string | null
          observacoes: string | null
          plano_nome: string | null
          possui_parcelamento_ativo: boolean | null
          profissao: string | null
          razao_social: string
          regime_tributario: string | null
          responsavel_interno: string | null
          rg: string | null
          socios_inclusos: number | null
          spedy_api_key_encrypted: string | null
          spedy_api_key_production_encrypted: string | null
          spedy_api_key_sandbox_encrypted: string | null
          spedy_api_url: string | null
          spedy_company_api_key_encrypted: string | null
          spedy_company_api_key_production_encrypted: string | null
          spedy_company_api_key_sandbox_encrypted: string | null
          spedy_company_id: string | null
          spedy_company_id_production: string | null
          spedy_company_id_sandbox: string | null
          spedy_connected: boolean
          spedy_environment: string
          spedy_last_sync_at: string | null
          status: string
          telefone: string | null
          tenant_id: string | null
          tipo_atividade: string | null
          tipo_pessoa: string
          ultima_dief_competencia: string | null
          ultima_dief_protocolo: string | null
          updated_at: string
          valor_plano: number | null
          whatsapp_cobranca_template: string | null
        }
        ComputedFields: never
        Insert: {
          capital_inicial?: number | null
          certificado_digital_tipo?: string | null
          certificado_digital_ultima_verificacao?: string | null
          certificado_digital_valor?: number | null
          certificado_digital_vencimento?: string | null
          certificate_document?: string | null
          certificate_environment?: string | null
          certificate_holder_name?: string | null
          certificate_last_validation_at?: string | null
          certificate_message?: string | null
          certificate_password_encrypted?: string | null
          certificate_status?: string
          certificate_storage_path?: string | null
          certificate_type?: string | null
          certificate_uploaded_at?: string | null
          certificate_valid_until?: string | null
          cliente_desde?: string | null
          cnae_principal?: string | null
          cnaes?: string | null
          cnaes_secundarios?: string[] | null
          cnpj: string
          codigo_dominio?: string | null
          configuracoes?: Json | null
          controlar_saldo_uso_consumo?: boolean
          cpf?: string | null
          created_at?: string
          data_nascimento?: string | null
          dia_vencimento_honorario?: number | null
          diretorio_certidoes?: string | null
          diretorio_contabil?: string | null
          diretorio_entradas?: string | null
          diretorio_fiscal?: string | null
          diretorio_impostos?: string | null
          diretorio_notas_fiscais?: string | null
          diretorio_obrigacoes?: string | null
          diretorio_parcelamentos?: string | null
          diretorio_pessoal?: string | null
          diretorio_processual?: string | null
          diretorio_raiz?: string | null
          diretorio_saidas?: string | null
          diretorio_servicos_prestados?: string | null
          diretorio_servicos_tomados?: string | null
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estado_civil?: string | null
          fiscal_ready_to_issue?: boolean
          funcionarios_contratados?: number | null
          google_drive_link?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          limite_usuarios_cliente?: number | null
          links_externos?: Json | null
          login_2fa_admin_email?: string | null
          login_2fa_copy_admin?: boolean
          matriz_id?: string | null
          nfce_csc?: string | null
          nfce_serie?: string | null
          nfce_token_id?: string | null
          nome_completo?: string | null
          nome_fantasia?: string | null
          observacoes?: string | null
          plano_nome?: string | null
          possui_parcelamento_ativo?: boolean | null
          profissao?: string | null
          razao_social: string
          regime_tributario?: string | null
          responsavel_interno?: string | null
          rg?: string | null
          socios_inclusos?: number | null
          spedy_api_key_encrypted?: string | null
          spedy_api_key_production_encrypted?: string | null
          spedy_api_key_sandbox_encrypted?: string | null
          spedy_api_url?: string | null
          spedy_company_api_key_encrypted?: string | null
          spedy_company_api_key_production_encrypted?: string | null
          spedy_company_api_key_sandbox_encrypted?: string | null
          spedy_company_id?: string | null
          spedy_company_id_production?: string | null
          spedy_company_id_sandbox?: string | null
          spedy_connected?: boolean
          spedy_environment?: string
          spedy_last_sync_at?: string | null
          status?: string
          telefone?: string | null
          tenant_id?: string | null
          tipo_atividade?: string | null
          tipo_pessoa?: string
          ultima_dief_competencia?: string | null
          ultima_dief_protocolo?: string | null
          updated_at?: string
          valor_plano?: number | null
          whatsapp_cobranca_template?: string | null
        }
        Update: {
          capital_inicial?: number | null
          certificado_digital_tipo?: string | null
          certificado_digital_ultima_verificacao?: string | null
          certificado_digital_valor?: number | null
          certificado_digital_vencimento?: string | null
          certificate_document?: string | null
          certificate_environment?: string | null
          certificate_holder_name?: string | null
          certificate_last_validation_at?: string | null
          certificate_message?: string | null
          certificate_password_encrypted?: string | null
          certificate_status?: string
          certificate_storage_path?: string | null
          certificate_type?: string | null
          certificate_uploaded_at?: string | null
          certificate_valid_until?: string | null
          cliente_desde?: string | null
          cnae_principal?: string | null
          cnaes?: string | null
          cnaes_secundarios?: string[] | null
          cnpj?: string
          codigo_dominio?: string | null
          configuracoes?: Json | null
          controlar_saldo_uso_consumo?: boolean
          cpf?: string | null
          created_at?: string
          data_nascimento?: string | null
          dia_vencimento_honorario?: number | null
          diretorio_certidoes?: string | null
          diretorio_contabil?: string | null
          diretorio_entradas?: string | null
          diretorio_fiscal?: string | null
          diretorio_impostos?: string | null
          diretorio_notas_fiscais?: string | null
          diretorio_obrigacoes?: string | null
          diretorio_parcelamentos?: string | null
          diretorio_pessoal?: string | null
          diretorio_processual?: string | null
          diretorio_raiz?: string | null
          diretorio_saidas?: string | null
          diretorio_servicos_prestados?: string | null
          diretorio_servicos_tomados?: string | null
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estado_civil?: string | null
          fiscal_ready_to_issue?: boolean
          funcionarios_contratados?: number | null
          google_drive_link?: string | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          limite_usuarios_cliente?: number | null
          links_externos?: Json | null
          login_2fa_admin_email?: string | null
          login_2fa_copy_admin?: boolean
          matriz_id?: string | null
          nfce_csc?: string | null
          nfce_serie?: string | null
          nfce_token_id?: string | null
          nome_completo?: string | null
          nome_fantasia?: string | null
          observacoes?: string | null
          plano_nome?: string | null
          possui_parcelamento_ativo?: boolean | null
          profissao?: string | null
          razao_social?: string
          regime_tributario?: string | null
          responsavel_interno?: string | null
          rg?: string | null
          socios_inclusos?: number | null
          spedy_api_key_encrypted?: string | null
          spedy_api_key_production_encrypted?: string | null
          spedy_api_key_sandbox_encrypted?: string | null
          spedy_api_url?: string | null
          spedy_company_api_key_encrypted?: string | null
          spedy_company_api_key_production_encrypted?: string | null
          spedy_company_api_key_sandbox_encrypted?: string | null
          spedy_company_id?: string | null
          spedy_company_id_production?: string | null
          spedy_company_id_sandbox?: string | null
          spedy_connected?: boolean
          spedy_environment?: string
          spedy_last_sync_at?: string | null
          status?: string
          telefone?: string | null
          tenant_id?: string | null
          tipo_atividade?: string | null
          tipo_pessoa?: string
          ultima_dief_competencia?: string | null
          ultima_dief_protocolo?: string | null
          updated_at?: string
          valor_plano?: number | null
          whatsapp_cobranca_template?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_matriz_id_fkey"
            columns: ["matriz_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "companies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      company_accountants: {
        Row: {
          accountant_id: string
          company_id: string
          created_at: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accountant_id: string
          company_id: string
          created_at?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          accountant_id?: string
          company_id?: string
          created_at?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_accountants_accountant_id_tenant_id_fkey"
            columns: ["accountant_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "office_accountants"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "company_accountants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_accountants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      company_action_plans: {
        Row: {
          company_id: string
          created_at: string
          how: Json | null
          how_much: Json | null
          id: string
          resultado_esperado: Json | null
          titulo: string
          updated_at: string
          what: Json | null
          when_phases: Json | null
          where_apply: Json | null
          who: Json | null
          why: Json | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          how?: Json | null
          how_much?: Json | null
          id?: string
          resultado_esperado?: Json | null
          titulo?: string
          updated_at?: string
          what?: Json | null
          when_phases?: Json | null
          where_apply?: Json | null
          who?: Json | null
          why?: Json | null
        }
        Update: {
          company_id?: string
          created_at?: string
          how?: Json | null
          how_much?: Json | null
          id?: string
          resultado_esperado?: Json | null
          titulo?: string
          updated_at?: string
          what?: Json | null
          when_phases?: Json | null
          where_apply?: Json | null
          who?: Json | null
          why?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "company_action_plans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_bank_accounts: {
        Row: {
          agencia: string | null
          ativo: boolean | null
          banco: string
          chart_account_id: string | null
          company_id: string
          conta: string
          created_at: string
          id: string
          saldo_inicial: number | null
          tipo_conta: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agencia?: string | null
          ativo?: boolean | null
          banco: string
          chart_account_id?: string | null
          company_id: string
          conta: string
          created_at?: string
          id?: string
          saldo_inicial?: number | null
          tipo_conta?: string | null
          updated_at?: string
        }
        Update: {
          agencia?: string | null
          ativo?: boolean | null
          banco?: string
          chart_account_id?: string | null
          company_id?: string
          conta?: string
          created_at?: string
          id?: string
          saldo_inicial?: number | null
          tipo_conta?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_bank_accounts_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_bank_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_bank_statement_imports: {
        Row: {
          bank_account_id: string | null
          bank_code: string
          company_id: string
          competencia: string
          created_at: string
          created_by: string | null
          file_name: string | null
          id: string
          parsed_result: NonNullable<Json>
          saldo_final: number | null
          saldo_inicial: number | null
          total_entradas: number | null
          total_movimentos: number
          total_saidas: number | null
          updated_at: string
          workspace_state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          bank_account_id?: string | null
          bank_code: string
          company_id: string
          competencia: string
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          parsed_result: NonNullable<Json>
          saldo_final?: number | null
          saldo_inicial?: number | null
          total_entradas?: number | null
          total_movimentos?: number
          total_saidas?: number | null
          updated_at?: string
          workspace_state?: NonNullable<Json>
        }
        Update: {
          bank_account_id?: string | null
          bank_code?: string
          company_id?: string
          competencia?: string
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          parsed_result?: NonNullable<Json>
          saldo_final?: number | null
          saldo_inicial?: number | null
          total_entradas?: number | null
          total_movimentos?: number
          total_saidas?: number | null
          updated_at?: string
          workspace_state?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "company_bank_statement_imports_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_bank_statement_imports_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_bank_statements: {
        Row: {
          bank_account_id: string | null
          categoria_sugerida_id: string | null
          classificado: boolean | null
          company_id: string
          created_at: string
          data_transacao: string
          descricao: string
          hash_transacao: string | null
          id: string
          tipo_movimento: string | null
          transaction_id: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          bank_account_id?: string | null
          categoria_sugerida_id?: string | null
          classificado?: boolean | null
          company_id: string
          created_at?: string
          data_transacao: string
          descricao: string
          hash_transacao?: string | null
          id?: string
          tipo_movimento?: string | null
          transaction_id?: string | null
          valor: number
        }
        Update: {
          bank_account_id?: string | null
          categoria_sugerida_id?: string | null
          classificado?: boolean | null
          company_id?: string
          created_at?: string
          data_transacao?: string
          descricao?: string
          hash_transacao?: string | null
          id?: string
          tipo_movimento?: string | null
          transaction_id?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_bank_statements_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_bank_statements_categoria_sugerida_id_fkey"
            columns: ["categoria_sugerida_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_bank_statements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_bank_statements_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      company_categorization_rules: {
        Row: {
          ativo: boolean
          categoria_id: string | null
          company_id: string
          condicao_movimento: string
          condicao_tipo: string
          condicao_valor: string
          created_at: string
          id: string
          natureza_contabil: string | null
          prioridade: number
          sem_vinculo: boolean
          termo_busca: string
          tipo: string
          updated_at: string
          valor_max: number | null
          valor_min: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria_id?: string | null
          company_id: string
          condicao_movimento?: string
          condicao_tipo?: string
          condicao_valor?: string
          created_at?: string
          id?: string
          natureza_contabil?: string | null
          prioridade?: number
          sem_vinculo?: boolean
          termo_busca: string
          tipo: string
          updated_at?: string
          valor_max?: number | null
          valor_min?: number | null
        }
        Update: {
          ativo?: boolean
          categoria_id?: string | null
          company_id?: string
          condicao_movimento?: string
          condicao_tipo?: string
          condicao_valor?: string
          created_at?: string
          id?: string
          natureza_contabil?: string | null
          prioridade?: number
          sem_vinculo?: boolean
          termo_busca?: string
          tipo?: string
          updated_at?: string
          valor_max?: number | null
          valor_min?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_categorization_rules_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_categorization_rules_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_certificates: {
        Row: {
          certificate_document: string | null
          certificate_holder_name: string | null
          certificate_last_validation_at: string | null
          certificate_message: string | null
          certificate_password_encrypted: string | null
          certificate_status: string | null
          certificate_storage_path: string | null
          certificate_type: string | null
          certificate_uploaded_at: string | null
          certificate_valid_until: string | null
          company_id: string
          created_at: string
          environment: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          certificate_document?: string | null
          certificate_holder_name?: string | null
          certificate_last_validation_at?: string | null
          certificate_message?: string | null
          certificate_password_encrypted?: string | null
          certificate_status?: string | null
          certificate_storage_path?: string | null
          certificate_type?: string | null
          certificate_uploaded_at?: string | null
          certificate_valid_until?: string | null
          company_id: string
          created_at?: string
          environment: string
          id?: string
          updated_at?: string
        }
        Update: {
          certificate_document?: string | null
          certificate_holder_name?: string | null
          certificate_last_validation_at?: string | null
          certificate_message?: string | null
          certificate_password_encrypted?: string | null
          certificate_status?: string | null
          certificate_storage_path?: string | null
          certificate_type?: string | null
          certificate_uploaded_at?: string | null
          certificate_valid_until?: string | null
          company_id?: string
          created_at?: string
          environment?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_certificates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_chart_settings: {
        Row: {
          company_id: string
          created_at: string
          depreciacao_account_id: string | null
          id: string
          imobilizado_account_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          depreciacao_account_id?: string | null
          id?: string
          imobilizado_account_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          depreciacao_account_id?: string | null
          id?: string
          imobilizado_account_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_chart_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_chart_settings_depreciacao_account_id_fkey"
            columns: ["depreciacao_account_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_chart_settings_imobilizado_account_id_fkey"
            columns: ["imobilizado_account_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      company_commercial_contract_customers: {
        Row: {
          company_id: string
          contract_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          contract_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          contract_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_commercial_contract_customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_commercial_contract_customers_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_commercial_contract_customers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_commercial_contract_items: {
        Row: {
          company_id: string
          contract_id: string
          created_at: string
          discount: number
          executed_quantity: number
          id: string
          item_name: string
          item_type: string
          notes: string | null
          product_id: string | null
          quantity: number
          service_catalog_id: string | null
          surcharge: number
          total: number
          unit: string
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          contract_id: string
          created_at?: string
          discount?: number
          executed_quantity?: number
          id?: string
          item_name: string
          item_type: string
          notes?: string | null
          product_id?: string | null
          quantity: number
          service_catalog_id?: string | null
          surcharge?: number
          total: number
          unit?: string
          unit_price: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          contract_id?: string
          created_at?: string
          discount?: number
          executed_quantity?: number
          id?: string
          item_name?: string
          item_type?: string
          notes?: string | null
          product_id?: string | null
          quantity?: number
          service_catalog_id?: string | null
          surcharge?: number
          total?: number
          unit?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_commercial_contract_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_commercial_contract_items_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_commercial_contract_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_commercial_contract_items_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      company_commercial_contracts: {
        Row: {
          auto_renew: boolean
          company_id: string
          contract_number: string
          contract_type: string
          counterparty_document: string | null
          counterparty_name: string
          counterparty_type: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          discount: number
          document_mime_type: string | null
          document_name: string | null
          document_path: string | null
          end_date: string | null
          expected_payment_method: string | null
          id: string
          installments: number
          notes: string | null
          payment_condition: string | null
          payment_methods: string[]
          payment_term_days: number
          responsible_name: string | null
          service_discount_type: string
          service_discount_value: number
          start_date: string
          status: string
          subtotal: number
          surcharge: number
          title: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_renew?: boolean
          company_id: string
          contract_number: string
          contract_type: string
          counterparty_document?: string | null
          counterparty_name: string
          counterparty_type?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          discount?: number
          document_mime_type?: string | null
          document_name?: string | null
          document_path?: string | null
          end_date?: string | null
          expected_payment_method?: string | null
          id?: string
          installments?: number
          notes?: string | null
          payment_condition?: string | null
          payment_methods?: string[]
          payment_term_days?: number
          responsible_name?: string | null
          service_discount_type?: string
          service_discount_value?: number
          start_date: string
          status?: string
          subtotal?: number
          surcharge?: number
          title: string
          total?: number
          updated_at?: string
        }
        Update: {
          auto_renew?: boolean
          company_id?: string
          contract_number?: string
          contract_type?: string
          counterparty_document?: string | null
          counterparty_name?: string
          counterparty_type?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          discount?: number
          document_mime_type?: string | null
          document_name?: string | null
          document_path?: string | null
          end_date?: string | null
          expected_payment_method?: string | null
          id?: string
          installments?: number
          notes?: string | null
          payment_condition?: string | null
          payment_methods?: string[]
          payment_term_days?: number
          responsible_name?: string | null
          service_discount_type?: string
          service_discount_value?: number
          start_date?: string
          status?: string
          subtotal?: number
          surcharge?: number
          title?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_commercial_contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_commercial_contracts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_contract_execution_items: {
        Row: {
          company_id: string
          contract_item_id: string
          created_at: string
          discount: number
          execution_id: string
          id: string
          quantity: number
          surcharge: number
          total: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          contract_item_id: string
          created_at?: string
          discount?: number
          execution_id: string
          id?: string
          quantity: number
          surcharge?: number
          total: number
          unit_price: number
        }
        Update: {
          company_id?: string
          contract_item_id?: string
          created_at?: string
          discount?: number
          execution_id?: string
          id?: string
          quantity?: number
          surcharge?: number
          total?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_contract_execution_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contract_execution_items_contract_item_id_fkey"
            columns: ["contract_item_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contract_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contract_execution_items_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "company_contract_executions"
            referencedColumns: ["id"]
          },
        ]
      }
      company_contract_executions: {
        Row: {
          company_id: string
          contract_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          description: string | null
          discount: number
          due_date: string
          id: string
          installments: number
          operation_key: string
          performed_at: string
          sale_id: string | null
          subtotal: number
          surcharge: number
          total: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          contract_id: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description?: string | null
          discount?: number
          due_date: string
          id?: string
          installments?: number
          operation_key?: string
          performed_at?: string
          sale_id?: string | null
          subtotal?: number
          surcharge?: number
          total: number
        }
        Update: {
          company_id?: string
          contract_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description?: string | null
          discount?: number
          due_date?: string
          id?: string
          installments?: number
          operation_key?: string
          performed_at?: string
          sale_id?: string | null
          subtotal?: number
          surcharge?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_contract_executions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contract_executions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contract_executions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contract_executions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: true
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      company_contract_history: {
        Row: {
          action: string
          company_id: string
          contract_id: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          contract_id: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          company_id?: string
          contract_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "company_contract_history_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_contract_history_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      company_demands: {
        Row: {
          categoria: string | null
          company_id: string | null
          concluido_em: string | null
          created_at: string
          criado_por: string
          departamento: Database["public"]["Enums"]["department_type"] | null
          descricao: string | null
          id: string
          prazo: string | null
          prioridade: string
          responsavel_id: string | null
          responsavel_internal_id: string | null
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          company_id?: string | null
          concluido_em?: string | null
          created_at?: string
          criado_por: string
          departamento?: Database["public"]["Enums"]["department_type"] | null
          descricao?: string | null
          id?: string
          prazo?: string | null
          prioridade?: string
          responsavel_id?: string | null
          responsavel_internal_id?: string | null
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          categoria?: string | null
          company_id?: string | null
          concluido_em?: string | null
          created_at?: string
          criado_por?: string
          departamento?: Database["public"]["Enums"]["department_type"] | null
          descricao?: string | null
          id?: string
          prazo?: string | null
          prioridade?: string
          responsavel_id?: string | null
          responsavel_internal_id?: string | null
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_demands_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_demands_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      company_documents: {
        Row: {
          arquivo_path: string | null
          arquivo_url: string | null
          company_id: string
          created_at: string
          drive_file_id: string | null
          drive_link: string | null
          id: string
          link_externo: string | null
          nome: string
          observacao: string | null
          status: string | null
          tipo: string | null
          tipo_anexo: string | null
          tipo_documento: Database["public"]["Enums"]["document_type"] | null
          updated_at: string
          validade: string | null
          visibilidade: string
        }
        ComputedFields: never
        Insert: {
          arquivo_path?: string | null
          arquivo_url?: string | null
          company_id: string
          created_at?: string
          drive_file_id?: string | null
          drive_link?: string | null
          id?: string
          link_externo?: string | null
          nome: string
          observacao?: string | null
          status?: string | null
          tipo?: string | null
          tipo_anexo?: string | null
          tipo_documento?: Database["public"]["Enums"]["document_type"] | null
          updated_at?: string
          validade?: string | null
          visibilidade?: string
        }
        Update: {
          arquivo_path?: string | null
          arquivo_url?: string | null
          company_id?: string
          created_at?: string
          drive_file_id?: string | null
          drive_link?: string | null
          id?: string
          link_externo?: string | null
          nome?: string
          observacao?: string | null
          status?: string | null
          tipo?: string | null
          tipo_anexo?: string | null
          tipo_documento?: Database["public"]["Enums"]["document_type"] | null
          updated_at?: string
          validade?: string | null
          visibilidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_financial_goals: {
        Row: {
          ano_mes: string | null
          company_id: string
          created_at: string
          goal_type: string
          id: string
          is_active: boolean
          notes: string | null
          period: string
          target_value: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_mes?: string | null
          company_id: string
          created_at?: string
          goal_type: string
          id?: string
          is_active?: boolean
          notes?: string | null
          period?: string
          target_value: number
          updated_at?: string
        }
        Update: {
          ano_mes?: string | null
          company_id?: string
          created_at?: string
          goal_type?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          period?: string
          target_value?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_financial_goals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_financial_settings: {
        Row: {
          company_id: string
          created_at: string
          id: string
          include_app_expenses_in_transactions: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          include_app_expenses_in_transactions?: boolean
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          include_app_expenses_in_transactions?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_financial_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_financial_transaction_attachments: {
        Row: {
          content_type: string | null
          created_at: string
          file_name: string | null
          file_url: string
          id: string
          transaction_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          file_name?: string | null
          file_url: string
          id?: string
          transaction_id: string
          updated_at?: string
        }
        Update: {
          content_type?: string | null
          created_at?: string
          file_name?: string | null
          file_url?: string
          id?: string
          transaction_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_financial_transaction_attachments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      company_financial_transactions: {
        Row: {
          aguardando_nota_fiscal: boolean | null
          bank_account_id: string | null
          bank_statement_import_key: string | null
          categoria_id: string | null
          codigo_extrato: string | null
          company_id: string
          competencia: string
          comprovante_url: string | null
          contract_id: string | null
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          data_pagamento: string | null
          data_servico: string | null
          data_vencimento: string
          descricao: string
          descricao_servico: string | null
          emitir_nf: boolean
          fiscal_invoice_id: string | null
          forma_pagamento: string | null
          forma_pagamento_detalhe: Json | null
          gross_amount: number | null
          hora_lancamento: string | null
          id: string
          member_id: string | null
          natureza_contabil: string
          nf_status: string | null
          nota_status: Database["public"]["Enums"]["nota_fiscal_status"] | null
          numero_nota: string | null
          numero_processo: string | null
          numero_processo_final: string[] | null
          observacao: string | null
          origem: string
          pagador_documento: string | null
          pagador_nome: string | null
          payable_parent_id: string | null
          payment_fee_amount: number | null
          payment_fee_snapshot: Json | null
          payroll_entry_id: string | null
          receivable_items: Json | null
          reference_id: string | null
          reference_type: string | null
          revisado: boolean
          revisado_em: string | null
          revisado_por: string | null
          sem_documento_fiscal: boolean | null
          service_catalog_id: string | null
          service_fiscal_scenario_id: string | null
          status: string
          subscription_id: string | null
          subscription_period: string | null
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          aguardando_nota_fiscal?: boolean | null
          bank_account_id?: string | null
          bank_statement_import_key?: string | null
          categoria_id?: string | null
          codigo_extrato?: string | null
          company_id: string
          competencia: string
          comprovante_url?: string | null
          contract_id?: string | null
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          data_pagamento?: string | null
          data_servico?: string | null
          data_vencimento: string
          descricao: string
          descricao_servico?: string | null
          emitir_nf?: boolean
          fiscal_invoice_id?: string | null
          forma_pagamento?: string | null
          forma_pagamento_detalhe?: Json | null
          gross_amount?: number | null
          hora_lancamento?: string | null
          id?: string
          member_id?: string | null
          natureza_contabil?: string
          nf_status?: string | null
          nota_status?: Database["public"]["Enums"]["nota_fiscal_status"] | null
          numero_nota?: string | null
          numero_processo?: string | null
          numero_processo_final?: string[] | null
          observacao?: string | null
          origem: string
          pagador_documento?: string | null
          pagador_nome?: string | null
          payable_parent_id?: string | null
          payment_fee_amount?: number | null
          payment_fee_snapshot?: Json | null
          payroll_entry_id?: string | null
          receivable_items?: Json | null
          reference_id?: string | null
          reference_type?: string | null
          revisado?: boolean
          revisado_em?: string | null
          revisado_por?: string | null
          sem_documento_fiscal?: boolean | null
          service_catalog_id?: string | null
          service_fiscal_scenario_id?: string | null
          status?: string
          subscription_id?: string | null
          subscription_period?: string | null
          tipo: string
          updated_at?: string
          valor: number
        }
        Update: {
          aguardando_nota_fiscal?: boolean | null
          bank_account_id?: string | null
          bank_statement_import_key?: string | null
          categoria_id?: string | null
          codigo_extrato?: string | null
          company_id?: string
          competencia?: string
          comprovante_url?: string | null
          contract_id?: string | null
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          data_pagamento?: string | null
          data_servico?: string | null
          data_vencimento?: string
          descricao?: string
          descricao_servico?: string | null
          emitir_nf?: boolean
          fiscal_invoice_id?: string | null
          forma_pagamento?: string | null
          forma_pagamento_detalhe?: Json | null
          gross_amount?: number | null
          hora_lancamento?: string | null
          id?: string
          member_id?: string | null
          natureza_contabil?: string
          nf_status?: string | null
          nota_status?: Database["public"]["Enums"]["nota_fiscal_status"] | null
          numero_nota?: string | null
          numero_processo?: string | null
          numero_processo_final?: string[] | null
          observacao?: string | null
          origem?: string
          pagador_documento?: string | null
          pagador_nome?: string | null
          payable_parent_id?: string | null
          payment_fee_amount?: number | null
          payment_fee_snapshot?: Json | null
          payroll_entry_id?: string | null
          receivable_items?: Json | null
          reference_id?: string | null
          reference_type?: string | null
          revisado?: boolean
          revisado_em?: string | null
          revisado_por?: string | null
          sem_documento_fiscal?: boolean | null
          service_catalog_id?: string | null
          service_fiscal_scenario_id?: string | null
          status?: string
          subscription_id?: string | null
          subscription_period?: string | null
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_financial_transactions_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_payable_parent_id_fkey"
            columns: ["payable_parent_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_payroll_entry_id_fkey"
            columns: ["payroll_entry_id"]
            isOneToOne: false
            referencedRelation: "payroll_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_financial_transactions_service_fiscal_scenario_id_fkey"
            columns: ["service_fiscal_scenario_id"]
            isOneToOne: false
            referencedRelation: "service_fiscal_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      company_fiscal_config: {
        Row: {
          company_id: string
          created_at: string
          habilitada: boolean | null
          id: string
          observacao: string | null
          ordem_custom: number | null
          prazo_dias_custom: number | null
          step_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          habilitada?: boolean | null
          id?: string
          observacao?: string | null
          ordem_custom?: number | null
          prazo_dias_custom?: number | null
          step_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          habilitada?: boolean | null
          id?: string
          observacao?: string | null
          ordem_custom?: number | null
          prazo_dias_custom?: number | null
          step_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_fiscal_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_fiscal_config_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "fiscal_routine_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      company_fiscal_logs: {
        Row: {
          action: string
          company_id: string
          created_at: string
          created_by: string | null
          error_message: string | null
          id: string
          request_payload: Json | null
          response_payload: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status: string
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_fiscal_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_fixed_expense_values: {
        Row: {
          created_at: string
          fixed_expense_id: string
          id: string
          motivo: string | null
          valor: number
          vigencia_fim: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fixed_expense_id: string
          id?: string
          motivo?: string | null
          valor: number
          vigencia_fim?: string | null
          vigencia_inicio: string
        }
        Update: {
          created_at?: string
          fixed_expense_id?: string
          id?: string
          motivo?: string | null
          valor?: number
          vigencia_fim?: string | null
          vigencia_inicio?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_fixed_expense_values_fixed_expense_id_fkey"
            columns: ["fixed_expense_id"]
            isOneToOne: false
            referencedRelation: "company_fixed_expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      company_fixed_expenses: {
        Row: {
          ativo: boolean | null
          categoria_id: string | null
          company_id: string
          cost_center_id: string | null
          created_at: string
          descricao: string
          dia_vencimento: number
          id: string
          observacao: string | null
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          categoria_id?: string | null
          company_id: string
          cost_center_id?: string | null
          created_at?: string
          descricao: string
          dia_vencimento: number
          id?: string
          observacao?: string | null
          updated_at?: string
          valor: number
        }
        Update: {
          ativo?: boolean | null
          categoria_id?: string | null
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          descricao?: string
          dia_vencimento?: number
          id?: string
          observacao?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_fixed_expenses_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_fixed_expenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_fixed_expenses_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_ibpt_integrations: {
        Row: {
          ativo: boolean
          chave: string | null
          cnpj: string | null
          company_id: string
          created_at: string
          id: string
          status: string
          status_mensagem: string | null
          token: string | null
          uf: string | null
          ultima_consulta_at: string | null
          updated_at: string
          versao: string | null
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          chave?: string | null
          cnpj?: string | null
          company_id: string
          created_at?: string
          id?: string
          status?: string
          status_mensagem?: string | null
          token?: string | null
          uf?: string | null
          ultima_consulta_at?: string | null
          updated_at?: string
          versao?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          ativo?: boolean
          chave?: string | null
          cnpj?: string | null
          company_id?: string
          created_at?: string
          id?: string
          status?: string
          status_mensagem?: string | null
          token?: string | null
          uf?: string | null
          ultima_consulta_at?: string | null
          updated_at?: string
          versao?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_ibpt_integrations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_installments: {
        Row: {
          company_id: string
          created_at: string
          data_fim: string | null
          data_inicio: string
          descricao: string
          dia_vencimento: number
          id: string
          numero_processo: string | null
          observacao: string | null
          orgao: string
          parcelas_pagas: number | null
          status: string
          tipo: string
          total_parcelas: number
          updated_at: string
          valor_parcela: number
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          data_fim?: string | null
          data_inicio: string
          descricao: string
          dia_vencimento: number
          id?: string
          numero_processo?: string | null
          observacao?: string | null
          orgao: string
          parcelas_pagas?: number | null
          status?: string
          tipo: string
          total_parcelas: number
          updated_at?: string
          valor_parcela: number
          valor_total: number
        }
        Update: {
          company_id?: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string
          descricao?: string
          dia_vencimento?: number
          id?: string
          numero_processo?: string | null
          observacao?: string | null
          orgao?: string
          parcelas_pagas?: number | null
          status?: string
          tipo?: string
          total_parcelas?: number
          updated_at?: string
          valor_parcela?: number
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_installments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_investment_movements: {
        Row: {
          created_at: string
          created_by: string | null
          data_movimento: string
          id: string
          investment_id: string
          observacao: string | null
          statement_id: string | null
          tipo: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data_movimento?: string
          id?: string
          investment_id: string
          observacao?: string | null
          statement_id?: string | null
          tipo?: string
          valor: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data_movimento?: string
          id?: string
          investment_id?: string
          observacao?: string | null
          statement_id?: string | null
          tipo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_investment_movements_investment_id_fkey"
            columns: ["investment_id"]
            isOneToOne: false
            referencedRelation: "company_investments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_investment_movements_statement_id_fkey"
            columns: ["statement_id"]
            isOneToOne: false
            referencedRelation: "company_bank_statements"
            referencedColumns: ["id"]
          },
        ]
      }
      company_investments: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          data_inicio: string
          data_vencimento: string | null
          id: string
          instituicao: string | null
          nome: string
          observacao: string | null
          saldo_atual: number
          saldo_inicial: number
          status: string
          taxa_juros: number | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          data_inicio?: string
          data_vencimento?: string | null
          id?: string
          instituicao?: string | null
          nome: string
          observacao?: string | null
          saldo_atual?: number
          saldo_inicial?: number
          status?: string
          taxa_juros?: number | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          data_inicio?: string
          data_vencimento?: string | null
          id?: string
          instituicao?: string | null
          nome?: string
          observacao?: string | null
          saldo_atual?: number
          saldo_inicial?: number
          status?: string
          taxa_juros?: number | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_investments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          acesso_site_habilitado: boolean | null
          categorias_produto_visiveis: string[] | null
          certificado_digital_arquivo_path: string | null
          certificado_digital_link_externo: string | null
          certificado_digital_tipo: string | null
          certificado_digital_tipo_anexo: string | null
          certificado_digital_ultima_verificacao: string | null
          certificado_digital_valor: number | null
          certificado_digital_vencimento: string | null
          company_id: string
          cpf: string | null
          created_at: string
          email: string
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_complemento: string | null
          endereco_numero: string | null
          endereco_rua: string | null
          endereco_uf: string | null
          estoques_visiveis: string[] | null
          funcao: string | null
          id: string
          invite_sent_at: string | null
          invite_token: string | null
          login_2fa_admin_email: string | null
          login_2fa_copy_admin: boolean
          login_2fa_required: boolean
          modulos_cliente: string[] | null
          modulos_escrita: string[] | null
          nome: string
          observacoes_site: string | null
          produtos_pos_vendas: boolean | null
          produtos_pre_vendas: boolean | null
          role_cliente: string | null
          senha_loja: string | null
          status: string
          telefone: string | null
          unidades_visiveis: string[] | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acesso_site_habilitado?: boolean | null
          categorias_produto_visiveis?: string[] | null
          certificado_digital_arquivo_path?: string | null
          certificado_digital_link_externo?: string | null
          certificado_digital_tipo?: string | null
          certificado_digital_tipo_anexo?: string | null
          certificado_digital_ultima_verificacao?: string | null
          certificado_digital_valor?: number | null
          certificado_digital_vencimento?: string | null
          company_id: string
          cpf?: string | null
          created_at?: string
          email: string
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estoques_visiveis?: string[] | null
          funcao?: string | null
          id?: string
          invite_sent_at?: string | null
          invite_token?: string | null
          login_2fa_admin_email?: string | null
          login_2fa_copy_admin?: boolean
          login_2fa_required?: boolean
          modulos_cliente?: string[] | null
          modulos_escrita?: string[] | null
          nome: string
          observacoes_site?: string | null
          produtos_pos_vendas?: boolean | null
          produtos_pre_vendas?: boolean | null
          role_cliente?: string | null
          senha_loja?: string | null
          status?: string
          telefone?: string | null
          unidades_visiveis?: string[] | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          acesso_site_habilitado?: boolean | null
          categorias_produto_visiveis?: string[] | null
          certificado_digital_arquivo_path?: string | null
          certificado_digital_link_externo?: string | null
          certificado_digital_tipo?: string | null
          certificado_digital_tipo_anexo?: string | null
          certificado_digital_ultima_verificacao?: string | null
          certificado_digital_valor?: number | null
          certificado_digital_vencimento?: string | null
          company_id?: string
          cpf?: string | null
          created_at?: string
          email?: string
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estoques_visiveis?: string[] | null
          funcao?: string | null
          id?: string
          invite_sent_at?: string | null
          invite_token?: string | null
          login_2fa_admin_email?: string | null
          login_2fa_copy_admin?: boolean
          login_2fa_required?: boolean
          modulos_cliente?: string[] | null
          modulos_escrita?: string[] | null
          nome?: string
          observacoes_site?: string | null
          produtos_pos_vendas?: boolean | null
          produtos_pre_vendas?: boolean | null
          role_cliente?: string | null
          senha_loja?: string | null
          status?: string
          telefone?: string | null
          unidades_visiveis?: string[] | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_modules: {
        Row: {
          company_id: string
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          departamento: Database["public"]["Enums"]["department_type"]
          id: string
          observacao: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          departamento: Database["public"]["Enums"]["department_type"]
          id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          departamento?: Database["public"]["Enums"]["department_type"]
          id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_modules_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_monthly_balances: {
        Row: {
          bank_account_id: string | null
          caixa_dinheiro_inicial: number
          caixa_empresa: number | null
          capital_de_giro: number | null
          company_id: string
          competencia: string
          created_at: string
          created_by: string | null
          id: string
          observacao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bank_account_id?: string | null
          caixa_dinheiro_inicial?: number
          caixa_empresa?: number | null
          capital_de_giro?: number | null
          company_id: string
          competencia: string
          created_at?: string
          created_by?: string | null
          id?: string
          observacao?: string | null
          updated_at?: string
        }
        Update: {
          bank_account_id?: string | null
          caixa_dinheiro_inicial?: number
          caixa_empresa?: number | null
          capital_de_giro?: number | null
          company_id?: string
          competencia?: string
          created_at?: string
          created_by?: string | null
          id?: string
          observacao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_monthly_balances_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_monthly_balances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_obligations: {
        Row: {
          company_id: string
          created_at: string
          habilitada: boolean | null
          id: string
          obligation_id: string
          observacao: string | null
          prazo_especifico: number | null
          responsavel_interno: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          habilitada?: boolean | null
          id?: string
          obligation_id: string
          observacao?: string | null
          prazo_especifico?: number | null
          responsavel_interno?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          habilitada?: boolean | null
          id?: string
          obligation_id?: string
          observacao?: string | null
          prazo_especifico?: number | null
          responsavel_interno?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_obligations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_obligations_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligation_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      company_processes: {
        Row: {
          anexos: Json | null
          certificado_tipo: string | null
          certificado_titular: string | null
          certificado_validade: string | null
          cnaes_pretendidos: string | null
          company_id: string | null
          convertido_cliente: boolean | null
          created_at: string
          created_by: string | null
          data_conclusao: string | null
          data_inicio: string | null
          data_previsao: string | null
          dbe_url: string | null
          descricao: string | null
          empresa_criada_id: string | null
          etapa_atual: string | null
          id: string
          inscricao_imobiliaria: string | null
          mapa_url: string | null
          multa_aplicada: boolean | null
          nova_cnpj: string | null
          nova_email: string | null
          nova_endereco_bairro: string | null
          nova_endereco_cep: string | null
          nova_endereco_cidade: string | null
          nova_endereco_numero: string | null
          nova_endereco_rua: string | null
          nova_endereco_uf: string | null
          nova_nome_fantasia: string | null
          nova_razao_social: string | null
          nova_telefone: string | null
          numero_nire: string | null
          observacoes: string | null
          possui_certificado_digital: boolean | null
          prazo_interno: string | null
          prazo_legal: string | null
          prioridade: string | null
          protocolo_dbe: string | null
          protocolo_viabilidade: string | null
          responsavel_id: string | null
          socio_cpf: string | null
          socio_email: string | null
          socio_nome_completo: string | null
          socio_rg: string | null
          socio_senha_gov_encrypted: string | null
          socio_telefone: string | null
          socio_titulo_eleitor: string | null
          status: Database["public"]["Enums"]["process_status"]
          subtype: string | null
          template_id: string | null
          tipo: Database["public"]["Enums"]["process_type"]
          titulo: string
          updated_at: string
          valor_multa: number | null
        }
        ComputedFields: never
        Insert: {
          anexos?: Json | null
          certificado_tipo?: string | null
          certificado_titular?: string | null
          certificado_validade?: string | null
          cnaes_pretendidos?: string | null
          company_id?: string | null
          convertido_cliente?: boolean | null
          created_at?: string
          created_by?: string | null
          data_conclusao?: string | null
          data_inicio?: string | null
          data_previsao?: string | null
          dbe_url?: string | null
          descricao?: string | null
          empresa_criada_id?: string | null
          etapa_atual?: string | null
          id?: string
          inscricao_imobiliaria?: string | null
          mapa_url?: string | null
          multa_aplicada?: boolean | null
          nova_cnpj?: string | null
          nova_email?: string | null
          nova_endereco_bairro?: string | null
          nova_endereco_cep?: string | null
          nova_endereco_cidade?: string | null
          nova_endereco_numero?: string | null
          nova_endereco_rua?: string | null
          nova_endereco_uf?: string | null
          nova_nome_fantasia?: string | null
          nova_razao_social?: string | null
          nova_telefone?: string | null
          numero_nire?: string | null
          observacoes?: string | null
          possui_certificado_digital?: boolean | null
          prazo_interno?: string | null
          prazo_legal?: string | null
          prioridade?: string | null
          protocolo_dbe?: string | null
          protocolo_viabilidade?: string | null
          responsavel_id?: string | null
          socio_cpf?: string | null
          socio_email?: string | null
          socio_nome_completo?: string | null
          socio_rg?: string | null
          socio_senha_gov_encrypted?: string | null
          socio_telefone?: string | null
          socio_titulo_eleitor?: string | null
          status?: Database["public"]["Enums"]["process_status"]
          subtype?: string | null
          template_id?: string | null
          tipo: Database["public"]["Enums"]["process_type"]
          titulo: string
          updated_at?: string
          valor_multa?: number | null
        }
        Update: {
          anexos?: Json | null
          certificado_tipo?: string | null
          certificado_titular?: string | null
          certificado_validade?: string | null
          cnaes_pretendidos?: string | null
          company_id?: string | null
          convertido_cliente?: boolean | null
          created_at?: string
          created_by?: string | null
          data_conclusao?: string | null
          data_inicio?: string | null
          data_previsao?: string | null
          dbe_url?: string | null
          descricao?: string | null
          empresa_criada_id?: string | null
          etapa_atual?: string | null
          id?: string
          inscricao_imobiliaria?: string | null
          mapa_url?: string | null
          multa_aplicada?: boolean | null
          nova_cnpj?: string | null
          nova_email?: string | null
          nova_endereco_bairro?: string | null
          nova_endereco_cep?: string | null
          nova_endereco_cidade?: string | null
          nova_endereco_numero?: string | null
          nova_endereco_rua?: string | null
          nova_endereco_uf?: string | null
          nova_nome_fantasia?: string | null
          nova_razao_social?: string | null
          nova_telefone?: string | null
          numero_nire?: string | null
          observacoes?: string | null
          possui_certificado_digital?: boolean | null
          prazo_interno?: string | null
          prazo_legal?: string | null
          prioridade?: string | null
          protocolo_dbe?: string | null
          protocolo_viabilidade?: string | null
          responsavel_id?: string | null
          socio_cpf?: string | null
          socio_email?: string | null
          socio_nome_completo?: string | null
          socio_rg?: string | null
          socio_senha_gov_encrypted?: string | null
          socio_telefone?: string | null
          socio_titulo_eleitor?: string | null
          status?: Database["public"]["Enums"]["process_status"]
          subtype?: string | null
          template_id?: string | null
          tipo?: Database["public"]["Enums"]["process_type"]
          titulo?: string
          updated_at?: string
          valor_multa?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_processes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_processes_empresa_criada_id_fkey"
            columns: ["empresa_criada_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_processes_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "process_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      company_responsaveis_tecnicos: {
        Row: {
          company_id: string
          created_at: string
          funcao: string | null
          id: string
          principal: boolean
          responsavel_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          funcao?: string | null
          id?: string
          principal?: boolean
          responsavel_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          funcao?: string | null
          id?: string
          principal?: boolean
          responsavel_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_responsaveis_tecnicos_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_responsaveis_tecnicos_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "responsaveis_tecnicos"
            referencedColumns: ["id"]
          },
        ]
      }
      company_responsibles: {
        Row: {
          company_id: string
          created_at: string
          departamento: Database["public"]["Enums"]["department_type"]
          id: string
          is_backup: boolean | null
          percentual_ganho: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          departamento: Database["public"]["Enums"]["department_type"]
          id?: string
          is_backup?: boolean | null
          percentual_ganho?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          departamento?: Database["public"]["Enums"]["department_type"]
          id?: string
          is_backup?: boolean | null
          percentual_ganho?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_responsibles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_routine_attachments: {
        Row: {
          created_at: string
          id: string
          nome_arquivo: string
          routine_id: string
          storage_path: string
          subtask_id: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome_arquivo: string
          routine_id: string
          storage_path: string
          subtask_id?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nome_arquivo?: string
          routine_id?: string
          storage_path?: string
          subtask_id?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_routine_attachments_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "company_routines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_routine_attachments_subtask_id_fkey"
            columns: ["subtask_id"]
            isOneToOne: false
            referencedRelation: "company_routine_subtasks"
            referencedColumns: ["id"]
          },
        ]
      }
      company_routine_subtasks: {
        Row: {
          concluida_em: string | null
          concluida_por: string | null
          created_at: string
          descricao: string | null
          id: string
          obrigatoria: boolean
          ordem: number
          routine_id: string
          status: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          obrigatoria?: boolean
          ordem?: number
          routine_id: string
          status?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          obrigatoria?: boolean
          ordem?: number
          routine_id?: string
          status?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_routine_subtasks_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "company_routines"
            referencedColumns: ["id"]
          },
        ]
      }
      company_routines: {
        Row: {
          area: string
          categoria: string | null
          company_id: string
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          is_active: boolean
          nome: string
          prioridade: string
          responsavel_user_id: string | null
          template_id: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string
          categoria?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          is_active?: boolean
          nome: string
          prioridade?: string
          responsavel_user_id?: string | null
          template_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          area?: string
          categoria?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          is_active?: boolean
          nome?: string
          prioridade?: string
          responsavel_user_id?: string | null
          template_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_routines_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_routines_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "routine_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      company_salespeople: {
        Row: {
          ativo: boolean | null
          branch_id: string | null
          comissao_percentual: number | null
          company_id: string
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          meta_mensal: number | null
          nome: string
          telefone: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          branch_id?: string | null
          comissao_percentual?: number | null
          company_id: string
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          meta_mensal?: number | null
          nome: string
          telefone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          ativo?: boolean | null
          branch_id?: string | null
          comissao_percentual?: number | null
          company_id?: string
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          meta_mensal?: number | null
          nome?: string
          telefone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_salespeople_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_salespeople_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "pdv_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_salespeople_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_store_config: {
        Row: {
          ativo: boolean
          banner_images: string[] | null
          banner_url: string | null
          categorias_visiveis: string[] | null
          company_id: string
          cor_primaria: string | null
          cor_secundaria: string | null
          created_at: string
          descricao: string | null
          email_pedidos: string | null
          facebook: string | null
          filiais_visiveis_ids: string[] | null
          horario_funcionamento: string | null
          id: string
          instagram: string | null
          kits_destaque_ids: string[] | null
          kits_visiveis_ids: string[] | null
          logo_url: string | null
          nome_loja: string
          product_display_options: Json | null
          produtos_destaque_ids: string[] | null
          produtos_visiveis_ids: string[] | null
          slug: string
          sobre_nos: string | null
          sobre_nos_ceos: Json | null
          sobre_nos_equipe: Json | null
          sobre_nos_localizacao: Json | null
          telefone: string | null
          updated_at: string
          video_destaque_url: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          banner_images?: string[] | null
          banner_url?: string | null
          categorias_visiveis?: string[] | null
          company_id: string
          cor_primaria?: string | null
          cor_secundaria?: string | null
          created_at?: string
          descricao?: string | null
          email_pedidos?: string | null
          facebook?: string | null
          filiais_visiveis_ids?: string[] | null
          horario_funcionamento?: string | null
          id?: string
          instagram?: string | null
          kits_destaque_ids?: string[] | null
          kits_visiveis_ids?: string[] | null
          logo_url?: string | null
          nome_loja?: string
          product_display_options?: Json | null
          produtos_destaque_ids?: string[] | null
          produtos_visiveis_ids?: string[] | null
          slug: string
          sobre_nos?: string | null
          sobre_nos_ceos?: Json | null
          sobre_nos_equipe?: Json | null
          sobre_nos_localizacao?: Json | null
          telefone?: string | null
          updated_at?: string
          video_destaque_url?: string | null
          whatsapp?: string | null
        }
        Update: {
          ativo?: boolean
          banner_images?: string[] | null
          banner_url?: string | null
          categorias_visiveis?: string[] | null
          company_id?: string
          cor_primaria?: string | null
          cor_secundaria?: string | null
          created_at?: string
          descricao?: string | null
          email_pedidos?: string | null
          facebook?: string | null
          filiais_visiveis_ids?: string[] | null
          horario_funcionamento?: string | null
          id?: string
          instagram?: string | null
          kits_destaque_ids?: string[] | null
          kits_visiveis_ids?: string[] | null
          logo_url?: string | null
          nome_loja?: string
          product_display_options?: Json | null
          produtos_destaque_ids?: string[] | null
          produtos_visiveis_ids?: string[] | null
          slug?: string
          sobre_nos?: string | null
          sobre_nos_ceos?: Json | null
          sobre_nos_equipe?: Json | null
          sobre_nos_localizacao?: Json | null
          telefone?: string | null
          updated_at?: string
          video_destaque_url?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_store_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_store_instagram_credentials: {
        Row: {
          company_id: string
          created_at: string
          instagram_access_token: string | null
          instagram_user_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          instagram_access_token?: string | null
          instagram_user_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          instagram_access_token?: string | null
          instagram_user_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_store_instagram_credentials_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_strategic_notes: {
        Row: {
          company_id: string
          conteudo: string | null
          created_at: string
          created_by: string | null
          id: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          conteudo?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          titulo?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          conteudo?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_strategic_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_tax_documents: {
        Row: {
          client_informed_payment: boolean | null
          company_id: string
          competence_id: string
          competencia_ref: string | null
          comprovante_url: string | null
          created_at: string
          created_by: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          financial_transaction_id: string | null
          guia_nome: string | null
          guia_url: string | null
          id: string
          observacao: string | null
          pago: boolean | null
          sem_imposto: boolean | null
          tax_id: string
          updated_at: string
          valor_apurado: number | null
        }
        ComputedFields: never
        Insert: {
          client_informed_payment?: boolean | null
          company_id: string
          competence_id: string
          competencia_ref?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          financial_transaction_id?: string | null
          guia_nome?: string | null
          guia_url?: string | null
          id?: string
          observacao?: string | null
          pago?: boolean | null
          sem_imposto?: boolean | null
          tax_id: string
          updated_at?: string
          valor_apurado?: number | null
        }
        Update: {
          client_informed_payment?: boolean | null
          company_id?: string
          competence_id?: string
          competencia_ref?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          financial_transaction_id?: string | null
          guia_nome?: string | null
          guia_url?: string | null
          id?: string
          observacao?: string | null
          pago?: boolean | null
          sem_imposto?: boolean | null
          tax_id?: string
          updated_at?: string
          valor_apurado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_tax_documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_tax_documents_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_tax_documents_financial_transaction_id_fkey"
            columns: ["financial_transaction_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_tax_documents_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      company_tax_rates: {
        Row: {
          aliquota: number
          ativo: boolean
          base_calculo: string
          company_id: string
          created_at: string
          id: string
          nome: string
          observacao: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliquota?: number
          ativo?: boolean
          base_calculo?: string
          company_id: string
          created_at?: string
          id?: string
          nome: string
          observacao?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          aliquota?: number
          ativo?: boolean
          base_calculo?: string
          company_id?: string
          created_at?: string
          id?: string
          nome?: string
          observacao?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_tax_rates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_taxes: {
        Row: {
          company_id: string
          created_at: string
          habilitado: boolean | null
          id: string
          observacao: string | null
          tax_id: string
          updated_at: string
          vencimento_especifico: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          habilitado?: boolean | null
          id?: string
          observacao?: string | null
          tax_id: string
          updated_at?: string
          vencimento_especifico?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          habilitado?: boolean | null
          id?: string
          observacao?: string | null
          tax_id?: string
          updated_at?: string
          vencimento_especifico?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_taxes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_taxes_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      company_unsolicited_invoices: {
        Row: {
          arquivo_nome: string | null
          arquivo_url: string
          company_id: string
          competence_id: string | null
          competencia: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          data_emissao: string | null
          descricao: string | null
          id: string
          numero_nota: string | null
          source_request_id: string | null
          tipo_fiscal: string | null
          tipo_operacao: string | null
          updated_at: string
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          arquivo_nome?: string | null
          arquivo_url: string
          company_id: string
          competence_id?: string | null
          competencia: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          data_emissao?: string | null
          descricao?: string | null
          id?: string
          numero_nota?: string | null
          source_request_id?: string | null
          tipo_fiscal?: string | null
          tipo_operacao?: string | null
          updated_at?: string
          valor_total?: number | null
        }
        Update: {
          arquivo_nome?: string | null
          arquivo_url?: string
          company_id?: string
          competence_id?: string | null
          competencia?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          data_emissao?: string | null
          descricao?: string | null
          id?: string
          numero_nota?: string | null
          source_request_id?: string | null
          tipo_fiscal?: string | null
          tipo_operacao?: string | null
          updated_at?: string
          valor_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_unsolicited_invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_unsolicited_invoices_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_unsolicited_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_unsolicited_invoices_source_request_id_fkey"
            columns: ["source_request_id"]
            isOneToOne: false
            referencedRelation: "client_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      company_workflow_config: {
        Row: {
          company_id: string
          created_at: string
          habilitado: boolean | null
          id: string
          observacao: string | null
          ordem_custom: number | null
          stage_id: string
          substage_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          habilitado?: boolean | null
          id?: string
          observacao?: string | null
          ordem_custom?: number | null
          stage_id: string
          substage_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          habilitado?: boolean | null
          id?: string
          observacao?: string | null
          ordem_custom?: number | null
          stage_id?: string
          substage_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_workflow_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_workflow_config_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "fiscal_workflow_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_workflow_config_substage_id_fkey"
            columns: ["substage_id"]
            isOneToOne: false
            referencedRelation: "fiscal_workflow_substages"
            referencedColumns: ["id"]
          },
        ]
      }
      competence_tasks: {
        Row: {
          company_id: string
          competence_id: string
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          departamento: Database["public"]["Enums"]["department_type"]
          descricao: string | null
          id: string
          obligation_id: string | null
          observacao: string | null
          prazo: string | null
          responsavel_id: string | null
          status: string
          tax_id: string | null
          titulo: string
          updated_at: string
          was_on_time: boolean | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competence_id: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          departamento: Database["public"]["Enums"]["department_type"]
          descricao?: string | null
          id?: string
          obligation_id?: string | null
          observacao?: string | null
          prazo?: string | null
          responsavel_id?: string | null
          status?: string
          tax_id?: string | null
          titulo: string
          updated_at?: string
          was_on_time?: boolean | null
        }
        Update: {
          company_id?: string
          competence_id?: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          departamento?: Database["public"]["Enums"]["department_type"]
          descricao?: string | null
          id?: string
          obligation_id?: string | null
          observacao?: string | null
          prazo?: string | null
          responsavel_id?: string | null
          status?: string
          tax_id?: string | null
          titulo?: string
          updated_at?: string
          was_on_time?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "competence_tasks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competence_tasks_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competence_tasks_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligation_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competence_tasks_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      competences: {
        Row: {
          aberta_em: string
          ano_mes: string
          company_id: string | null
          created_at: string
          fechada_em: string | null
          fechada_por: string | null
          id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aberta_em?: string
          ano_mes: string
          company_id?: string | null
          created_at?: string
          fechada_em?: string | null
          fechada_por?: string | null
          id?: string
          status?: string
          updated_at?: string
        }
        Update: {
          aberta_em?: string
          ano_mes?: string
          company_id?: string | null
          created_at?: string
          fechada_em?: string | null
          fechada_por?: string | null
          id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "competences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_centers: {
        Row: {
          ativo: boolean
          chart_account_id: string | null
          codigo: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          nome: string
          tipo: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          chart_account_id?: string | null
          codigo?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          nome: string
          tipo?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          chart_account_id?: string | null
          codigo?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          nome?: string
          tipo?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cost_centers_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_centers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_advance_usages: {
        Row: {
          advance_id: string
          company_id: string
          created_at: string
          created_by: string | null
          data: string
          descricao: string | null
          estornado_em: string | null
          id: string
          operation_id: string
          referencia: string | null
          status: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          advance_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string | null
          estornado_em?: string | null
          id?: string
          operation_id: string
          referencia?: string | null
          status?: string
          valor: number
        }
        Update: {
          advance_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          data?: string
          descricao?: string | null
          estornado_em?: string | null
          id?: string
          operation_id?: string
          referencia?: string | null
          status?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_advance_usages_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "customer_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_advance_usages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_advances: {
        Row: {
          bank_account_id: string | null
          cliente_doc: string | null
          cliente_nome: string
          company_id: string
          comprovante_path: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_key: string
          data_recebimento: string
          forma_pagamento: string | null
          id: string
          observacao: string | null
          status: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          bank_account_id?: string | null
          cliente_doc?: string | null
          cliente_nome: string
          company_id: string
          comprovante_path?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_key: string
          data_recebimento?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
          valor: number
        }
        Update: {
          bank_account_id?: string | null
          cliente_doc?: string | null
          cliente_nome?: string
          company_id?: string
          comprovante_path?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_key?: string
          data_recebimento?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_advances_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "company_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_advances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_advances_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_benefits: {
        Row: {
          aplicar_no_preco: boolean
          ativo: boolean
          categorias_ids: string[] | null
          codigo_cupom: string | null
          company_id: string
          created_at: string
          customer_id: string
          data_fim: string | null
          data_inicio: string | null
          descricao: string | null
          escopo: string
          id: string
          nome: string
          produtos_ids: string[] | null
          tipo: string
          tipo_valor: string
          updated_at: string
          valor: number | null
        }
        ComputedFields: never
        Insert: {
          aplicar_no_preco?: boolean
          ativo?: boolean
          categorias_ids?: string[] | null
          codigo_cupom?: string | null
          company_id: string
          created_at?: string
          customer_id: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          escopo?: string
          id?: string
          nome: string
          produtos_ids?: string[] | null
          tipo?: string
          tipo_valor?: string
          updated_at?: string
          valor?: number | null
        }
        Update: {
          aplicar_no_preco?: boolean
          ativo?: boolean
          categorias_ids?: string[] | null
          codigo_cupom?: string | null
          company_id?: string
          created_at?: string
          customer_id?: string
          data_fim?: string | null
          data_inicio?: string | null
          descricao?: string | null
          escopo?: string
          id?: string
          nome?: string
          produtos_ids?: string[] | null
          tipo?: string
          tipo_valor?: string
          updated_at?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_benefits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_benefits_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_plan_catalog: {
        Row: {
          active: boolean
          billing_cycle: string
          company_id: string
          created_at: string
          created_by: string | null
          default_price: number
          description: string | null
          id: string
          name: string
          service_catalog_id: string | null
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          billing_cycle?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          default_price?: number
          description?: string | null
          id?: string
          name: string
          service_catalog_id?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          billing_cycle?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          default_price?: number
          description?: string | null
          id?: string
          name?: string
          service_catalog_id?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_plan_catalog_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_plan_catalog_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_subscriptions: {
        Row: {
          billing_cycle: string
          blocked_at: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          due_date: string | null
          id: string
          last_renewed_at: string | null
          message_template_ids: string[]
          notes: string | null
          plan_id: string | null
          price: number
          quantity: number
          service_catalog_id: string | null
          service_name: string
          start_date: string
          status: string
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string
          blocked_at?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          due_date?: string | null
          id?: string
          last_renewed_at?: string | null
          message_template_ids?: string[]
          notes?: string | null
          plan_id?: string | null
          price?: number
          quantity?: number
          service_catalog_id?: string | null
          service_name: string
          start_date?: string
          status?: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          billing_cycle?: string
          blocked_at?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          due_date?: string | null
          id?: string
          last_renewed_at?: string | null
          message_template_ids?: string[]
          notes?: string | null
          plan_id?: string | null
          price?: number
          quantity?: number
          service_catalog_id?: string | null
          service_name?: string
          start_date?: string
          status?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_subscriptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "customer_plan_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_subscriptions_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      decimo_terceiro_colaboradores: {
        Row: {
          ano: number
          company_id: string
          created_at: string
          employee_id: string
          id: string
          observacao: string | null
          situacao_pagamento: string
          updated_at: string
          valor_integral: number | null
          valor_primeira_parcela: number | null
          valor_segunda_parcela: number | null
        }
        ComputedFields: never
        Insert: {
          ano: number
          company_id: string
          created_at?: string
          employee_id: string
          id?: string
          observacao?: string | null
          situacao_pagamento?: string
          updated_at?: string
          valor_integral?: number | null
          valor_primeira_parcela?: number | null
          valor_segunda_parcela?: number | null
        }
        Update: {
          ano?: number
          company_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          observacao?: string | null
          situacao_pagamento?: string
          updated_at?: string
          valor_integral?: number | null
          valor_primeira_parcela?: number | null
          valor_segunda_parcela?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "decimo_terceiro_colaboradores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decimo_terceiro_colaboradores_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decimo_terceiro_colaboradores_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      decimo_terceiro_config: {
        Row: {
          ativo: boolean
          company_id: string
          created_at: string
          mes_pagamento_integral: number
          modalidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id: string
          created_at?: string
          mes_pagamento_integral?: number
          modalidade?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string
          created_at?: string
          mes_pagamento_integral?: number
          modalidade?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "decimo_terceiro_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_orders: {
        Row: {
          a_caminho_at: string | null
          analise_credito_at: string | null
          analise_credito_observacao: string | null
          analise_credito_por: string | null
          analise_credito_status: string | null
          cliente_documento: string | null
          cliente_nome: string
          cliente_telefone: string | null
          company_id: string
          comprovante_at: string | null
          comprovante_por: string | null
          comprovante_url: string | null
          created_at: string
          created_by: string | null
          entregador: string | null
          entregue_at: string | null
          entregue_por: string | null
          forma_pagamento: string
          id: string
          liberado_at: string | null
          liberado_por: string | null
          numero_pedido: string | null
          observacoes: string | null
          recebido_por: string | null
          requer_analise_credito: boolean
          retirado_at: string | null
          retirado_por: string | null
          retirado_responsavel: string | null
          sale_id: string | null
          status: string
          updated_at: string
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          a_caminho_at?: string | null
          analise_credito_at?: string | null
          analise_credito_observacao?: string | null
          analise_credito_por?: string | null
          analise_credito_status?: string | null
          cliente_documento?: string | null
          cliente_nome: string
          cliente_telefone?: string | null
          company_id: string
          comprovante_at?: string | null
          comprovante_por?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          entregador?: string | null
          entregue_at?: string | null
          entregue_por?: string | null
          forma_pagamento?: string
          id?: string
          liberado_at?: string | null
          liberado_por?: string | null
          numero_pedido?: string | null
          observacoes?: string | null
          recebido_por?: string | null
          requer_analise_credito?: boolean
          retirado_at?: string | null
          retirado_por?: string | null
          retirado_responsavel?: string | null
          sale_id?: string | null
          status?: string
          updated_at?: string
          valor_total?: number
        }
        Update: {
          a_caminho_at?: string | null
          analise_credito_at?: string | null
          analise_credito_observacao?: string | null
          analise_credito_por?: string | null
          analise_credito_status?: string | null
          cliente_documento?: string | null
          cliente_nome?: string
          cliente_telefone?: string | null
          company_id?: string
          comprovante_at?: string | null
          comprovante_por?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          entregador?: string | null
          entregue_at?: string | null
          entregue_por?: string | null
          forma_pagamento?: string
          id?: string
          liberado_at?: string | null
          liberado_por?: string | null
          numero_pedido?: string | null
          observacoes?: string | null
          recebido_por?: string | null
          requer_analise_credito?: boolean
          retirado_at?: string | null
          retirado_por?: string | null
          retirado_responsavel?: string | null
          sale_id?: string | null
          status?: string
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "delivery_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_orders_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      demand_comments: {
        Row: {
          attachment_url: string | null
          created_at: string
          demand_id: string
          id: string
          mensagem: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_url?: string | null
          created_at?: string
          demand_id: string
          id?: string
          mensagem: string
          user_id: string
        }
        Update: {
          attachment_url?: string | null
          created_at?: string
          demand_id?: string
          id?: string
          mensagem?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_comments_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "company_demands"
            referencedColumns: ["id"]
          },
        ]
      }
      demand_internal_assignees: {
        Row: {
          added_by: string | null
          created_at: string
          demand_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          demand_id: string
          id?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          demand_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_internal_assignees_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "company_demands"
            referencedColumns: ["id"]
          },
        ]
      }
      demand_participants: {
        Row: {
          added_by: string | null
          created_at: string
          demand_id: string
          id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          demand_id: string
          id?: string
          member_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          demand_id?: string
          id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_participants_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "company_demands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demand_participants_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      demand_reads: {
        Row: {
          demand_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          demand_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          demand_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_reads_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "company_demands"
            referencedColumns: ["id"]
          },
        ]
      }
      demand_subtasks: {
        Row: {
          concluida: boolean
          concluida_em: string | null
          concluida_por: string | null
          created_at: string
          criado_por: string | null
          demand_id: string
          id: string
          ordem: number
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concluida?: boolean
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          criado_por?: string | null
          demand_id: string
          id?: string
          ordem?: number
          titulo: string
          updated_at?: string
        }
        Update: {
          concluida?: boolean
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          criado_por?: string | null
          demand_id?: string
          id?: string
          ordem?: number
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_subtasks_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "company_demands"
            referencedColumns: ["id"]
          },
        ]
      }
      document_type_catalog: {
        Row: {
          ativo: boolean
          codigo: string
          created_at: string
          departamento: string
          descricao: string | null
          id: string
          nome: string
          orgao: string
          periodicidade: string
          tenant_id: string
          updated_at: string
          validade_meses: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          codigo: string
          created_at?: string
          departamento?: string
          descricao?: string | null
          id?: string
          nome: string
          orgao: string
          periodicidade?: string
          tenant_id: string
          updated_at?: string
          validade_meses?: number | null
        }
        Update: {
          ativo?: boolean
          codigo?: string
          created_at?: string
          departamento?: string
          descricao?: string | null
          id?: string
          nome?: string
          orgao?: string
          periodicidade?: string
          tenant_id?: string
          updated_at?: string
          validade_meses?: number | null
        }
        Relationships: []
      }
      dp_pendencies: {
        Row: {
          company_id: string
          competencia: string
          created_at: string
          created_by: string | null
          data_vencimento: string | null
          descricao: string
          id: string
          link: string | null
          observacao: string | null
          pode_parcelar: boolean | null
          situacao: string
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competencia: string
          created_at?: string
          created_by?: string | null
          data_vencimento?: string | null
          descricao: string
          id?: string
          link?: string | null
          observacao?: string | null
          pode_parcelar?: boolean | null
          situacao?: string
          tipo: string
          updated_at?: string
          valor?: number
        }
        Update: {
          company_id?: string
          competencia?: string
          created_at?: string
          created_by?: string | null
          data_vencimento?: string | null
          descricao?: string
          id?: string
          link?: string | null
          observacao?: string | null
          pode_parcelar?: boolean | null
          situacao?: string
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "dp_pendencies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_advances: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          member_id: string
          mes_referencia: string
          observacao: string | null
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          member_id: string
          mes_referencia: string
          observacao?: string | null
          updated_at?: string
          valor: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          member_id?: string
          mes_referencia?: string
          observacao?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_advances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_advances_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_bonuses: {
        Row: {
          company_id: string
          competencia: string
          created_at: string
          created_by: string | null
          descricao: string
          employee_id: string
          id: string
          observacao: string | null
          tipo: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competencia: string
          created_at?: string
          created_by?: string | null
          descricao: string
          employee_id: string
          id?: string
          observacao?: string | null
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Update: {
          company_id?: string
          competencia?: string
          created_at?: string
          created_by?: string | null
          descricao?: string
          employee_id?: string
          id?: string
          observacao?: string | null
          tipo?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_bonuses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_bonuses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_bonuses_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_commission_rates: {
        Row: {
          addon_percent: number | null
          company_id: string
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          observacao: string | null
          percent: number
          updated_at: string
          vigente_desde: string
          washing_percent: number | null
        }
        ComputedFields: never
        Insert: {
          addon_percent?: number | null
          company_id: string
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          observacao?: string | null
          percent: number
          updated_at?: string
          vigente_desde: string
          washing_percent?: number | null
        }
        Update: {
          addon_percent?: number | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          observacao?: string | null
          percent?: number
          updated_at?: string
          vigente_desde?: string
          washing_percent?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_commission_rates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_commission_rates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_commission_rates_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_contracts: {
        Row: {
          arquivo_url: string | null
          company_id: string
          created_at: string | null
          data_fim: string | null
          data_inicio: string
          employee_id: string
          id: string
          status: string
          tipo_contrato: string
          updated_at: string | null
          valor_mensal: number | null
        }
        ComputedFields: never
        Insert: {
          arquivo_url?: string | null
          company_id: string
          created_at?: string | null
          data_fim?: string | null
          data_inicio: string
          employee_id: string
          id?: string
          status?: string
          tipo_contrato: string
          updated_at?: string | null
          valor_mensal?: number | null
        }
        Update: {
          arquivo_url?: string | null
          company_id?: string
          created_at?: string | null
          data_fim?: string | null
          data_inicio?: string
          employee_id?: string
          id?: string
          status?: string
          tipo_contrato?: string
          updated_at?: string | null
          valor_mensal?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_expenses: {
        Row: {
          categoria_id: string | null
          company_id: string
          comprovante_url: string | null
          created_at: string
          created_by: string
          data_despesa: string
          descricao: string
          forma_pagamento: string | null
          forma_pagamento_detalhe: Json | null
          foto_url: string | null
          id: string
          member_id: string
          observacao: string | null
          status: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          company_id: string
          comprovante_url?: string | null
          created_at?: string
          created_by: string
          data_despesa?: string
          descricao: string
          forma_pagamento?: string | null
          forma_pagamento_detalhe?: Json | null
          foto_url?: string | null
          id?: string
          member_id: string
          observacao?: string | null
          status?: string
          updated_at?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          company_id?: string
          comprovante_url?: string | null
          created_at?: string
          created_by?: string
          data_despesa?: string
          descricao?: string
          forma_pagamento?: string | null
          forma_pagamento_detalhe?: Json | null
          foto_url?: string | null
          id?: string
          member_id?: string
          observacao?: string | null
          status?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "employee_expenses_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_expenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_expenses_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_leaves: {
        Row: {
          cid: string | null
          company_id: string
          created_at: string
          data_fim: string | null
          data_inicio: string
          dias_afastado: number | null
          documento_url: string | null
          employee_id: string
          id: string
          motivo: string | null
          status: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cid?: string | null
          company_id: string
          created_at?: string
          data_fim?: string | null
          data_inicio: string
          dias_afastado?: number | null
          documento_url?: string | null
          employee_id: string
          id?: string
          motivo?: string | null
          status?: string | null
          tipo: string
          updated_at?: string
        }
        Update: {
          cid?: string | null
          company_id?: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string
          dias_afastado?: number | null
          documento_url?: string | null
          employee_id?: string
          id?: string
          motivo?: string | null
          status?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_leaves_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_leaves_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_leaves_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_lifecycle: {
        Row: {
          aviso_previo_cumprido: boolean | null
          cargo_pretendido: string | null
          company_id: string
          cpf_candidato: string | null
          created_at: string
          data_aviso: string | null
          data_efetivada: string | null
          data_prevista: string | null
          employee_id: string | null
          id: string
          motivo_demissao: string | null
          nome_candidato: string | null
          observacoes: string | null
          responsavel_id: string | null
          salario_proposto: number | null
          status: string | null
          tipo: string
          tipo_demissao: string | null
          updated_at: string
          valor_rescisao: number | null
        }
        ComputedFields: never
        Insert: {
          aviso_previo_cumprido?: boolean | null
          cargo_pretendido?: string | null
          company_id: string
          cpf_candidato?: string | null
          created_at?: string
          data_aviso?: string | null
          data_efetivada?: string | null
          data_prevista?: string | null
          employee_id?: string | null
          id?: string
          motivo_demissao?: string | null
          nome_candidato?: string | null
          observacoes?: string | null
          responsavel_id?: string | null
          salario_proposto?: number | null
          status?: string | null
          tipo: string
          tipo_demissao?: string | null
          updated_at?: string
          valor_rescisao?: number | null
        }
        Update: {
          aviso_previo_cumprido?: boolean | null
          cargo_pretendido?: string | null
          company_id?: string
          cpf_candidato?: string | null
          created_at?: string
          data_aviso?: string | null
          data_efetivada?: string | null
          data_prevista?: string | null
          employee_id?: string | null
          id?: string
          motivo_demissao?: string | null
          nome_candidato?: string | null
          observacoes?: string | null
          responsavel_id?: string | null
          salario_proposto?: number | null
          status?: string | null
          tipo?: string
          tipo_demissao?: string | null
          updated_at?: string
          valor_rescisao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_lifecycle_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_lifecycle_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_lifecycle_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_registration_tokens: {
        Row: {
          company_id: string
          created_at: string | null
          created_by: string | null
          expires_at: string | null
          id: string
          is_active: boolean | null
          token: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          token: string
          updated_at?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string | null
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          token?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_registration_tokens_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_time_punches: {
        Row: {
          accuracy: number
          company_id: string
          created_at: string
          employee_name: string
          id: string
          latitude: number
          longitude: number
          member_id: string
          operation_id: string
          punch_type: string
          punched_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy: number
          company_id: string
          created_at?: string
          employee_name: string
          id?: string
          latitude: number
          longitude: number
          member_id: string
          operation_id: string
          punch_type: string
          punched_at?: string
          user_id: string
        }
        Update: {
          accuracy?: number
          company_id?: string
          created_at?: string
          employee_name?: string
          id?: string
          latitude?: number
          longitude?: number
          member_id?: string
          operation_id?: string
          punch_type?: string
          punched_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_time_punches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_time_punches_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_vacations: {
        Row: {
          company_id: string
          created_at: string
          data_fim: string | null
          data_inicio: string | null
          dias_gozados: number | null
          dias_vendidos: number | null
          employee_id: string
          id: string
          observacoes: string | null
          periodo_aquisitivo_fim: string
          periodo_aquisitivo_inicio: string
          status: string | null
          updated_at: string
          valor_abono: number | null
          valor_ferias: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          dias_gozados?: number | null
          dias_vendidos?: number | null
          employee_id: string
          id?: string
          observacoes?: string | null
          periodo_aquisitivo_fim: string
          periodo_aquisitivo_inicio: string
          status?: string | null
          updated_at?: string
          valor_abono?: number | null
          valor_ferias?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          data_fim?: string | null
          data_inicio?: string | null
          dias_gozados?: number | null
          dias_vendidos?: number | null
          employee_id?: string
          id?: string
          observacoes?: string | null
          periodo_aquisitivo_fim?: string
          periodo_aquisitivo_inicio?: string
          status?: string | null
          updated_at?: string
          valor_abono?: number | null
          valor_ferias?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_vacations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_vacations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_vacations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          banco_agencia: string | null
          banco_codigo: string | null
          banco_conta: string | null
          banco_pix: string | null
          banco_tipo_conta: string | null
          cargo: string | null
          cbo: string | null
          cnh_categoria: string | null
          cnh_numero: string | null
          cnh_validade: string | null
          cnpj: string | null
          codigo_folha: string | null
          commission_percent: number
          company_id: string
          cpf: string | null
          created_at: string
          ctps_data_emissao: string | null
          ctps_numero: string | null
          ctps_serie: string | null
          ctps_uf: string | null
          data_admissao: string
          data_demissao: string | null
          data_fim_contrato: string | null
          data_inicio_contrato: string | null
          data_nascimento: string | null
          departamento: string | null
          dependentes: number | null
          diaria_presenca_modo: string
          email: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_complemento: string | null
          endereco_numero: string | null
          endereco_rua: string | null
          endereco_uf: string | null
          escolaridade: string | null
          estado_civil: string | null
          food_allowance: number | null
          horario_trabalho: string | null
          id: string
          inscricao_municipal: string | null
          is_seller: boolean
          jornada_trabalho: string | null
          kpi_meta_percent: number
          nacionalidade: string | null
          naturalidade: string | null
          nome: string
          nome_fantasia: string | null
          nome_mae: string | null
          nome_pai: string | null
          observacoes: string | null
          pis_pasep: string | null
          prestador_tipo: string | null
          razao_social: string | null
          reservista: string | null
          reservista_categoria: string | null
          rg: string | null
          rg_data_emissao: string | null
          rg_orgao_emissor: string | null
          rg_uf: string | null
          salario_base: number | null
          sexo: string | null
          status: string | null
          telefone: string | null
          tem_diaria: boolean
          tipo_colaborador: string | null
          tipo_contrato: string | null
          tipo_salario: string | null
          titulo_eleitor: string | null
          titulo_secao: string | null
          titulo_zona: string | null
          transport_allowance: number | null
          updated_at: string
          user_id: string | null
          vale_transporte: boolean | null
          valor_contrato: number | null
          valor_diaria: number
        }
        ComputedFields: never
        Insert: {
          banco_agencia?: string | null
          banco_codigo?: string | null
          banco_conta?: string | null
          banco_pix?: string | null
          banco_tipo_conta?: string | null
          cargo?: string | null
          cbo?: string | null
          cnh_categoria?: string | null
          cnh_numero?: string | null
          cnh_validade?: string | null
          cnpj?: string | null
          codigo_folha?: string | null
          commission_percent?: number
          company_id: string
          cpf?: string | null
          created_at?: string
          ctps_data_emissao?: string | null
          ctps_numero?: string | null
          ctps_serie?: string | null
          ctps_uf?: string | null
          data_admissao: string
          data_demissao?: string | null
          data_fim_contrato?: string | null
          data_inicio_contrato?: string | null
          data_nascimento?: string | null
          departamento?: string | null
          dependentes?: number | null
          diaria_presenca_modo?: string
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          escolaridade?: string | null
          estado_civil?: string | null
          food_allowance?: number | null
          horario_trabalho?: string | null
          id?: string
          inscricao_municipal?: string | null
          is_seller?: boolean
          jornada_trabalho?: string | null
          kpi_meta_percent?: number
          nacionalidade?: string | null
          naturalidade?: string | null
          nome: string
          nome_fantasia?: string | null
          nome_mae?: string | null
          nome_pai?: string | null
          observacoes?: string | null
          pis_pasep?: string | null
          prestador_tipo?: string | null
          razao_social?: string | null
          reservista?: string | null
          reservista_categoria?: string | null
          rg?: string | null
          rg_data_emissao?: string | null
          rg_orgao_emissor?: string | null
          rg_uf?: string | null
          salario_base?: number | null
          sexo?: string | null
          status?: string | null
          telefone?: string | null
          tem_diaria?: boolean
          tipo_colaborador?: string | null
          tipo_contrato?: string | null
          tipo_salario?: string | null
          titulo_eleitor?: string | null
          titulo_secao?: string | null
          titulo_zona?: string | null
          transport_allowance?: number | null
          updated_at?: string
          user_id?: string | null
          vale_transporte?: boolean | null
          valor_contrato?: number | null
          valor_diaria?: number
        }
        Update: {
          banco_agencia?: string | null
          banco_codigo?: string | null
          banco_conta?: string | null
          banco_pix?: string | null
          banco_tipo_conta?: string | null
          cargo?: string | null
          cbo?: string | null
          cnh_categoria?: string | null
          cnh_numero?: string | null
          cnh_validade?: string | null
          cnpj?: string | null
          codigo_folha?: string | null
          commission_percent?: number
          company_id?: string
          cpf?: string | null
          created_at?: string
          ctps_data_emissao?: string | null
          ctps_numero?: string | null
          ctps_serie?: string | null
          ctps_uf?: string | null
          data_admissao?: string
          data_demissao?: string | null
          data_fim_contrato?: string | null
          data_inicio_contrato?: string | null
          data_nascimento?: string | null
          departamento?: string | null
          dependentes?: number | null
          diaria_presenca_modo?: string
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          escolaridade?: string | null
          estado_civil?: string | null
          food_allowance?: number | null
          horario_trabalho?: string | null
          id?: string
          inscricao_municipal?: string | null
          is_seller?: boolean
          jornada_trabalho?: string | null
          kpi_meta_percent?: number
          nacionalidade?: string | null
          naturalidade?: string | null
          nome?: string
          nome_fantasia?: string | null
          nome_mae?: string | null
          nome_pai?: string | null
          observacoes?: string | null
          pis_pasep?: string | null
          prestador_tipo?: string | null
          razao_social?: string | null
          reservista?: string | null
          reservista_categoria?: string | null
          rg?: string | null
          rg_data_emissao?: string | null
          rg_orgao_emissor?: string | null
          rg_uf?: string | null
          salario_base?: number | null
          sexo?: string | null
          status?: string | null
          telefone?: string | null
          tem_diaria?: boolean
          tipo_colaborador?: string | null
          tipo_contrato?: string | null
          tipo_salario?: string | null
          titulo_eleitor?: string | null
          titulo_secao?: string | null
          titulo_zona?: string | null
          transport_allowance?: number | null
          updated_at?: string
          user_id?: string | null
          vale_transporte?: boolean | null
          valor_contrato?: number | null
          valor_diaria?: number
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      encryption_keys: {
        Row: {
          created_at: string
          id: string
          key_name: string
          key_value: string
          rotated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_name: string
          key_value: string
          rotated_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          key_name?: string
          key_value?: string
          rotated_at?: string | null
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          created_at: string
          icone: string | null
          id: string
          nome: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icone?: string | null
          id?: string
          nome: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string
          icone?: string | null
          id?: string
          nome?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_extrato_executions: {
        Row: {
          company_id: string
          competence_id: string
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          id: string
          observacao: string | null
          status: string
          task_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competence_id: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          status?: string
          task_code: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          competence_id?: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          status?: string
          task_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_extrato_executions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_extrato_executions_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_categories: {
        Row: {
          ativo: boolean | null
          chart_account_id: string | null
          company_id: string | null
          cor: string | null
          created_at: string
          icone: string | null
          id: string
          is_system: boolean
          nome: string
          slug: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          chart_account_id?: string | null
          company_id?: string | null
          cor?: string | null
          created_at?: string
          icone?: string | null
          id?: string
          is_system?: boolean
          nome: string
          slug?: string | null
          tipo: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          chart_account_id?: string | null
          company_id?: string | null
          cor?: string | null
          created_at?: string
          icone?: string | null
          id?: string
          is_system?: boolean
          nome?: string
          slug?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_categories_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_client_messages: {
        Row: {
          company_id: string
          concluida_em: string | null
          concluida_por: string | null
          created_at: string
          created_by: string | null
          enviar_email: boolean
          enviar_whatsapp: boolean
          envios: number
          id: string
          last_email_status: string | null
          last_sent_at: string | null
          last_sent_date: string | null
          last_whatsapp_status: string | null
          mensagem: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          created_by?: string | null
          enviar_email?: boolean
          enviar_whatsapp?: boolean
          envios?: number
          id?: string
          last_email_status?: string | null
          last_sent_at?: string | null
          last_sent_date?: string | null
          last_whatsapp_status?: string | null
          mensagem: string
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          concluida_em?: string | null
          concluida_por?: string | null
          created_at?: string
          created_by?: string | null
          enviar_email?: boolean
          enviar_whatsapp?: boolean
          envios?: number
          id?: string
          last_email_status?: string | null
          last_sent_at?: string | null
          last_sent_date?: string | null
          last_whatsapp_status?: string | null
          mensagem?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_client_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_environment_settings: {
        Row: {
          created_at: string
          document_type: string
          environment: string
          id: string
          proximo_numero: number | null
          serie: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_type: string
          environment: string
          id?: string
          proximo_numero?: number | null
          serie?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_type?: string
          environment?: string
          id?: string
          proximo_numero?: number | null
          serie?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      fiscal_invoice_events: {
        Row: {
          created_at: string | null
          event_type: string | null
          fiscal_invoice_id: string | null
          id: string
          payload: Json | null
          spedy_event_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          event_type?: string | null
          fiscal_invoice_id?: string | null
          id?: string
          payload?: Json | null
          spedy_event_id?: string | null
        }
        Update: {
          created_at?: string | null
          event_type?: string | null
          fiscal_invoice_id?: string | null
          id?: string
          payload?: Json | null
          spedy_event_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_invoice_events_fiscal_invoice_id_fkey"
            columns: ["fiscal_invoice_id"]
            isOneToOne: false
            referencedRelation: "fiscal_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_invoices: {
        Row: {
          access_key: string | null
          amount: number | null
          authorized_at: string | null
          authorized_protocol: string | null
          cancel_justification: string | null
          cancel_protocol: string | null
          canceled_at: string | null
          canceled_by: string | null
          cfop: string | null
          city_service_code: string | null
          cnae_code: string | null
          cofins_amount: number | null
          company_id: string | null
          created_at: string | null
          csll_amount: number | null
          customer_id: string | null
          deductions_amount: number | null
          description: string | null
          destination: string | null
          draft_payload: Json | null
          environment: string
          financial_record_id: string | null
          freight_modality: string | null
          icms_amount: number | null
          id: string
          inss_amount: number | null
          integration_id: string | null
          invoice_number: string | null
          invoice_type: string | null
          ir_amount: number | null
          is_final_customer: boolean | null
          iss_amount: number | null
          iss_base: number | null
          iss_rate: number | null
          iss_withheld: boolean | null
          issued_on: string | null
          items: Json | null
          last_error_payload: Json | null
          net_amount: number | null
          operation_nature: string | null
          operation_type: string | null
          origin_id: string | null
          origin_type: string | null
          paid_at: string | null
          payment_method: string | null
          payment_status: string
          payments: Json | null
          pdf_url: string | null
          pis_amount: number | null
          presence_type: string | null
          processing_code: string | null
          processing_message: string | null
          processing_status: string | null
          receiver_address: Json | null
          receiver_document: string | null
          receiver_email: string | null
          receiver_name: string | null
          rejection_reason: string | null
          rps_number: number | null
          rps_series: string | null
          series: string | null
          service_catalog_id: string | null
          service_code: string | null
          spedy_invoice_id: string | null
          status: string | null
          tax_location: string | null
          taxation_type: string | null
          transport: Json | null
          updated_at: string | null
          withholdings: Json | null
          xml_url: string | null
        }
        ComputedFields: never
        Insert: {
          access_key?: string | null
          amount?: number | null
          authorized_at?: string | null
          authorized_protocol?: string | null
          cancel_justification?: string | null
          cancel_protocol?: string | null
          canceled_at?: string | null
          canceled_by?: string | null
          cfop?: string | null
          city_service_code?: string | null
          cnae_code?: string | null
          cofins_amount?: number | null
          company_id?: string | null
          created_at?: string | null
          csll_amount?: number | null
          customer_id?: string | null
          deductions_amount?: number | null
          description?: string | null
          destination?: string | null
          draft_payload?: Json | null
          environment?: string
          financial_record_id?: string | null
          freight_modality?: string | null
          icms_amount?: number | null
          id?: string
          inss_amount?: number | null
          integration_id?: string | null
          invoice_number?: string | null
          invoice_type?: string | null
          ir_amount?: number | null
          is_final_customer?: boolean | null
          iss_amount?: number | null
          iss_base?: number | null
          iss_rate?: number | null
          iss_withheld?: boolean | null
          issued_on?: string | null
          items?: Json | null
          last_error_payload?: Json | null
          net_amount?: number | null
          operation_nature?: string | null
          operation_type?: string | null
          origin_id?: string | null
          origin_type?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_status?: string
          payments?: Json | null
          pdf_url?: string | null
          pis_amount?: number | null
          presence_type?: string | null
          processing_code?: string | null
          processing_message?: string | null
          processing_status?: string | null
          receiver_address?: Json | null
          receiver_document?: string | null
          receiver_email?: string | null
          receiver_name?: string | null
          rejection_reason?: string | null
          rps_number?: number | null
          rps_series?: string | null
          series?: string | null
          service_catalog_id?: string | null
          service_code?: string | null
          spedy_invoice_id?: string | null
          status?: string | null
          tax_location?: string | null
          taxation_type?: string | null
          transport?: Json | null
          updated_at?: string | null
          withholdings?: Json | null
          xml_url?: string | null
        }
        Update: {
          access_key?: string | null
          amount?: number | null
          authorized_at?: string | null
          authorized_protocol?: string | null
          cancel_justification?: string | null
          cancel_protocol?: string | null
          canceled_at?: string | null
          canceled_by?: string | null
          cfop?: string | null
          city_service_code?: string | null
          cnae_code?: string | null
          cofins_amount?: number | null
          company_id?: string | null
          created_at?: string | null
          csll_amount?: number | null
          customer_id?: string | null
          deductions_amount?: number | null
          description?: string | null
          destination?: string | null
          draft_payload?: Json | null
          environment?: string
          financial_record_id?: string | null
          freight_modality?: string | null
          icms_amount?: number | null
          id?: string
          inss_amount?: number | null
          integration_id?: string | null
          invoice_number?: string | null
          invoice_type?: string | null
          ir_amount?: number | null
          is_final_customer?: boolean | null
          iss_amount?: number | null
          iss_base?: number | null
          iss_rate?: number | null
          iss_withheld?: boolean | null
          issued_on?: string | null
          items?: Json | null
          last_error_payload?: Json | null
          net_amount?: number | null
          operation_nature?: string | null
          operation_type?: string | null
          origin_id?: string | null
          origin_type?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_status?: string
          payments?: Json | null
          pdf_url?: string | null
          pis_amount?: number | null
          presence_type?: string | null
          processing_code?: string | null
          processing_message?: string | null
          processing_status?: string | null
          receiver_address?: Json | null
          receiver_document?: string | null
          receiver_email?: string | null
          receiver_name?: string | null
          rejection_reason?: string | null
          rps_number?: number | null
          rps_series?: string | null
          series?: string | null
          service_catalog_id?: string | null
          service_code?: string | null
          spedy_invoice_id?: string | null
          status?: string | null
          tax_location?: string | null
          taxation_type?: string | null
          transport?: Json | null
          updated_at?: string | null
          withholdings?: Json | null
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_invoices_financial_record_id_fkey"
            columns: ["financial_record_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_invoices_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_pendencies: {
        Row: {
          arquivo_url: string | null
          client_informed_at: string | null
          client_informed_payment: boolean
          company_id: string
          competencia: string
          comprovante_url: string | null
          created_at: string
          created_by: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          financial_transaction_id: string | null
          id: string
          numero_nota: string | null
          observacoes: string | null
          orgao: string
          pode_parcelar: boolean | null
          situacao: string
          tipo_pendencia: string
          tributo: string
          updated_at: string
          valor: number
          valor_nota: number | null
        }
        ComputedFields: never
        Insert: {
          arquivo_url?: string | null
          client_informed_at?: string | null
          client_informed_payment?: boolean
          company_id: string
          competencia: string
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          financial_transaction_id?: string | null
          id?: string
          numero_nota?: string | null
          observacoes?: string | null
          orgao: string
          pode_parcelar?: boolean | null
          situacao?: string
          tipo_pendencia?: string
          tributo: string
          updated_at?: string
          valor?: number
          valor_nota?: number | null
        }
        Update: {
          arquivo_url?: string | null
          client_informed_at?: string | null
          client_informed_payment?: boolean
          company_id?: string
          competencia?: string
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          financial_transaction_id?: string | null
          id?: string
          numero_nota?: string | null
          observacoes?: string | null
          orgao?: string
          pode_parcelar?: boolean | null
          situacao?: string
          tipo_pendencia?: string
          tributo?: string
          updated_at?: string
          valor?: number
          valor_nota?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_pendencies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_pendencies_financial_transaction_id_fkey"
            columns: ["financial_transaction_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_products: {
        Row: {
          cfop: string | null
          code: string
          cofins_cst: string | null
          cofins_rate: number | null
          company_id: string | null
          created_at: string
          description: string
          icms_csosn: string | null
          icms_cst: string | null
          icms_origin: number | null
          icms_rate: number | null
          id: string
          invoice_model: string
          ncm: string | null
          pis_cst: string | null
          pis_rate: number | null
          tenant_id: string
          unit: string | null
          unit_amount: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          code: string
          cofins_cst?: string | null
          cofins_rate?: number | null
          company_id?: string | null
          created_at?: string
          description: string
          icms_csosn?: string | null
          icms_cst?: string | null
          icms_origin?: number | null
          icms_rate?: number | null
          id?: string
          invoice_model?: string
          ncm?: string | null
          pis_cst?: string | null
          pis_rate?: number | null
          tenant_id: string
          unit?: string | null
          unit_amount?: number | null
          updated_at?: string
        }
        Update: {
          cfop?: string | null
          code?: string
          cofins_cst?: string | null
          cofins_rate?: number | null
          company_id?: string | null
          created_at?: string
          description?: string
          icms_csosn?: string | null
          icms_cst?: string | null
          icms_origin?: number | null
          icms_rate?: number | null
          id?: string
          invoice_model?: string
          ncm?: string | null
          pis_cst?: string | null
          pis_rate?: number | null
          tenant_id?: string
          unit?: string | null
          unit_amount?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      fiscal_reminder_cron_secrets: {
        Row: {
          created_at: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          token?: string
        }
        Update: {
          created_at?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      fiscal_reminder_log: {
        Row: {
          channel: string
          company_id: string
          created_at: string
          created_by: string | null
          detail: string | null
          due_date: string
          id: string
          idempotency_key: string
          pdf_attached: boolean
          rule_days: number
          source_id: string
          source_type: string
          status: string
          tenant_id: string | null
          trigger_source: string
          updated_at: string
          whatsapp_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          company_id: string
          created_at?: string
          created_by?: string | null
          detail?: string | null
          due_date: string
          id?: string
          idempotency_key: string
          pdf_attached?: boolean
          rule_days: number
          source_id: string
          source_type: string
          status?: string
          tenant_id?: string | null
          trigger_source?: string
          updated_at?: string
          whatsapp_message_id?: string | null
        }
        Update: {
          channel?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          detail?: string | null
          due_date?: string
          id?: string
          idempotency_key?: string
          pdf_attached?: boolean
          rule_days?: number
          source_id?: string
          source_type?: string
          status?: string
          tenant_id?: string | null
          trigger_source?: string
          updated_at?: string
          whatsapp_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_reminder_log_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_routine_executions: {
        Row: {
          company_id: string
          competence_id: string
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          id: string
          observacao: string | null
          status: string
          step_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competence_id: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          status?: string
          step_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          competence_id?: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          status?: string
          step_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_routine_executions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_routine_executions_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_routine_executions_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_routine_executions_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "team_performance_metrics"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fiscal_routine_executions_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "fiscal_routine_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_routine_steps: {
        Row: {
          ativo: boolean | null
          codigo: string
          created_at: string
          descricao: string | null
          id: string
          nome: string
          ordem: number
          prazo_dias: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          ordem: number
          prazo_dias?: number | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          codigo?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          ordem?: number
          prazo_dias?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      fiscal_rule_audit: {
        Row: {
          acao: string
          created_at: string
          id: string
          params_anterior: Json | null
          params_novo: Json | null
          rule_id: string | null
          scenario_id: string | null
          tax_type: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          id?: string
          params_anterior?: Json | null
          params_novo?: Json | null
          rule_id?: string | null
          scenario_id?: string | null
          tax_type?: string | null
          user_id?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          id?: string
          params_anterior?: Json | null
          params_novo?: Json | null
          rule_id?: string | null
          scenario_id?: string | null
          tax_type?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      fiscal_rules: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          id: string
          is_general_rule: boolean
          ncm: string | null
          params: NonNullable<Json>
          priority: number
          product_id: string | null
          scenario_id: string
          tax_type: string
          uf: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          is_general_rule?: boolean
          ncm?: string | null
          params?: NonNullable<Json>
          priority?: number
          product_id?: string | null
          scenario_id: string
          tax_type: string
          uf?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          is_general_rule?: boolean
          ncm?: string | null
          params?: NonNullable<Json>
          priority?: number
          product_id?: string | null
          scenario_id?: string
          tax_type?: string
          uf?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_rules_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "fiscal_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_scenarios: {
        Row: {
          ativo: boolean
          company_id: string
          created_at: string
          created_by: string | null
          descricao: string | null
          finalidade: string
          id: string
          info_complementar: string | null
          natureza_operacao: string | null
          nome: string
          tipos_atividade: string[]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          finalidade?: string
          id?: string
          info_complementar?: string | null
          natureza_operacao?: string | null
          nome: string
          tipos_atividade?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean
          company_id?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          finalidade?: string
          id?: string
          info_complementar?: string | null
          natureza_operacao?: string | null
          nome?: string
          tipos_atividade?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_scenarios_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_settings: {
        Row: {
          auto_send_email: boolean | null
          commerce_environment: string | null
          created_at: string | null
          default_cfop_interestadual: string | null
          default_cfop_interno: string | null
          default_city_service_code: string | null
          default_cofins_cst: string | null
          default_federal_service_code: string | null
          default_icms_csosn: string | null
          default_icms_cst: string | null
          default_icms_origin: number | null
          default_iss_rate: number | null
          default_pis_cst: string | null
          default_taxation_type: string | null
          environment: string | null
          id: string
          nfce_csc: string | null
          nfce_serie: string | null
          nfce_token_id: string | null
          nfe_proximo_numero: number | null
          nfe_serie: string | null
          service_environment: string | null
          spedy_api_key: string | null
          spedy_api_key_production: string | null
          spedy_api_key_sandbox: string | null
          tenant_id: string | null
          updated_at: string | null
          webhook_id_spedy: string | null
          webhook_id_spedy_production: string | null
          webhook_id_spedy_sandbox: string | null
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          auto_send_email?: boolean | null
          commerce_environment?: string | null
          created_at?: string | null
          default_cfop_interestadual?: string | null
          default_cfop_interno?: string | null
          default_city_service_code?: string | null
          default_cofins_cst?: string | null
          default_federal_service_code?: string | null
          default_icms_csosn?: string | null
          default_icms_cst?: string | null
          default_icms_origin?: number | null
          default_iss_rate?: number | null
          default_pis_cst?: string | null
          default_taxation_type?: string | null
          environment?: string | null
          id?: string
          nfce_csc?: string | null
          nfce_serie?: string | null
          nfce_token_id?: string | null
          nfe_proximo_numero?: number | null
          nfe_serie?: string | null
          service_environment?: string | null
          spedy_api_key?: string | null
          spedy_api_key_production?: string | null
          spedy_api_key_sandbox?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          webhook_id_spedy?: string | null
          webhook_id_spedy_production?: string | null
          webhook_id_spedy_sandbox?: string | null
          webhook_url?: string | null
        }
        Update: {
          auto_send_email?: boolean | null
          commerce_environment?: string | null
          created_at?: string | null
          default_cfop_interestadual?: string | null
          default_cfop_interno?: string | null
          default_city_service_code?: string | null
          default_cofins_cst?: string | null
          default_federal_service_code?: string | null
          default_icms_csosn?: string | null
          default_icms_cst?: string | null
          default_icms_origin?: number | null
          default_iss_rate?: number | null
          default_pis_cst?: string | null
          default_taxation_type?: string | null
          environment?: string | null
          id?: string
          nfce_csc?: string | null
          nfce_serie?: string | null
          nfce_token_id?: string | null
          nfe_proximo_numero?: number | null
          nfe_serie?: string | null
          service_environment?: string | null
          spedy_api_key?: string | null
          spedy_api_key_production?: string | null
          spedy_api_key_sandbox?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          webhook_id_spedy?: string | null
          webhook_id_spedy_production?: string | null
          webhook_id_spedy_sandbox?: string | null
          webhook_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_simples_monthly_revenues: {
        Row: {
          company_id: string
          created_at: string
          domestic: number | null
          foreign_revenue: number | null
          month: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          domestic?: number | null
          foreign_revenue?: number | null
          month: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          domestic?: number | null
          foreign_revenue?: number | null
          month?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_simples_monthly_revenues_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_simples_periods: {
        Row: {
          company_id: string
          created_at: string
          fs_current: number | null
          fs12: number | null
          month: string
          notes: string
          rba: number | null
          rbaa: number | null
          rbt12: number | null
          regime: string
          revenue_source: string
          revenues: NonNullable<Json>
          special_case: boolean
          start_month: string | null
          sublimite: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          fs_current?: number | null
          fs12?: number | null
          month: string
          notes?: string
          rba?: number | null
          rbaa?: number | null
          rbt12?: number | null
          regime?: string
          revenue_source?: string
          revenues?: NonNullable<Json>
          special_case?: boolean
          start_month?: string | null
          sublimite?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          fs_current?: number | null
          fs12?: number | null
          month?: string
          notes?: string
          rba?: number | null
          rbaa?: number | null
          rbt12?: number | null
          regime?: string
          revenue_source?: string
          revenues?: NonNullable<Json>
          special_case?: boolean
          start_month?: string | null
          sublimite?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_simples_periods_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_workflow_executions: {
        Row: {
          arquivo_nome: string | null
          arquivo_url: string | null
          company_id: string
          competence_id: string
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          declaracao_chave: string | null
          declaracao_protocolo: string | null
          descricao_compras: string | null
          desobrigada: boolean | null
          faturamento_extrato: number | null
          houve_compra_fora_estado: boolean | null
          id: string
          obligation_id: string | null
          observacao: string | null
          responsavel_id: string | null
          status: string
          substage_id: string | null
          updated_at: string
          valor_comercializacao: number | null
          valor_entradas: number | null
          valor_imobilizado: number | null
          valor_nota_fixa: number | null
          valor_notas_emitidas: number | null
          valor_saidas: number | null
        }
        ComputedFields: never
        Insert: {
          arquivo_nome?: string | null
          arquivo_url?: string | null
          company_id: string
          competence_id: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          declaracao_chave?: string | null
          declaracao_protocolo?: string | null
          descricao_compras?: string | null
          desobrigada?: boolean | null
          faturamento_extrato?: number | null
          houve_compra_fora_estado?: boolean | null
          id?: string
          obligation_id?: string | null
          observacao?: string | null
          responsavel_id?: string | null
          status?: string
          substage_id?: string | null
          updated_at?: string
          valor_comercializacao?: number | null
          valor_entradas?: number | null
          valor_imobilizado?: number | null
          valor_nota_fixa?: number | null
          valor_notas_emitidas?: number | null
          valor_saidas?: number | null
        }
        Update: {
          arquivo_nome?: string | null
          arquivo_url?: string | null
          company_id?: string
          competence_id?: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          declaracao_chave?: string | null
          declaracao_protocolo?: string | null
          descricao_compras?: string | null
          desobrigada?: boolean | null
          faturamento_extrato?: number | null
          houve_compra_fora_estado?: boolean | null
          id?: string
          obligation_id?: string | null
          observacao?: string | null
          responsavel_id?: string | null
          status?: string
          substage_id?: string | null
          updated_at?: string
          valor_comercializacao?: number | null
          valor_entradas?: number | null
          valor_imobilizado?: number | null
          valor_nota_fixa?: number | null
          valor_notas_emitidas?: number | null
          valor_saidas?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_workflow_executions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_concluido_por_fkey"
            columns: ["concluido_por"]
            isOneToOne: false
            referencedRelation: "team_performance_metrics"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligation_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "team_performance_metrics"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fiscal_workflow_executions_substage_id_fkey"
            columns: ["substage_id"]
            isOneToOne: false
            referencedRelation: "fiscal_workflow_substages"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_workflow_stages: {
        Row: {
          ativo: boolean | null
          codigo: string
          created_at: string
          descricao: string | null
          icone: string | null
          id: string
          nome: string
          ordem: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo: string
          created_at?: string
          descricao?: string | null
          icone?: string | null
          id?: string
          nome: string
          ordem: number
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          codigo?: string
          created_at?: string
          descricao?: string | null
          icone?: string | null
          id?: string
          nome?: string
          ordem?: number
          updated_at?: string
        }
        Relationships: []
      }
      fiscal_workflow_substages: {
        Row: {
          ativo: boolean | null
          codigo: string
          created_at: string
          descricao: string | null
          id: string
          nome: string
          ordem: number
          regime_tributario_requerido: string[] | null
          requer_inscricao_estadual: boolean | null
          requer_inscricao_municipal: boolean | null
          requer_parcelamento_ativo: boolean | null
          requires_fiscal_step_code: string | null
          requires_obligation_code: string | null
          stage_id: string
          tipo_atividade_requerido: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          ordem: number
          regime_tributario_requerido?: string[] | null
          requer_inscricao_estadual?: boolean | null
          requer_inscricao_municipal?: boolean | null
          requer_parcelamento_ativo?: boolean | null
          requires_fiscal_step_code?: string | null
          requires_obligation_code?: string | null
          stage_id: string
          tipo_atividade_requerido?: string[] | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          codigo?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          ordem?: number
          regime_tributario_requerido?: string[] | null
          requer_inscricao_estadual?: boolean | null
          requer_inscricao_municipal?: boolean | null
          requer_parcelamento_ativo?: boolean | null
          requires_fiscal_step_code?: string | null
          requires_obligation_code?: string | null
          stage_id?: string
          tipo_atividade_requerido?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_workflow_substages_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "fiscal_workflow_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_workflow_subtask_executions: {
        Row: {
          concluido: boolean | null
          concluido_em: string | null
          concluido_por: string | null
          created_at: string | null
          id: string
          subtask_id: string | null
          updated_at: string | null
          workflow_execution_id: string | null
        }
        ComputedFields: never
        Insert: {
          concluido?: boolean | null
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string | null
          id?: string
          subtask_id?: string | null
          updated_at?: string | null
          workflow_execution_id?: string | null
        }
        Update: {
          concluido?: boolean | null
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string | null
          id?: string
          subtask_id?: string | null
          updated_at?: string | null
          workflow_execution_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_workflow_subtask_executions_subtask_id_fkey"
            columns: ["subtask_id"]
            isOneToOne: false
            referencedRelation: "obligation_subtasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_workflow_subtask_executions_workflow_execution_id_fkey"
            columns: ["workflow_execution_id"]
            isOneToOne: false
            referencedRelation: "fiscal_workflow_executions"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_assets: {
        Row: {
          chart_account_depreciacao_id: string | null
          chart_account_id: string | null
          company_id: string
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          data_aquisicao: string | null
          descricao: string
          fornecedor: string | null
          id: string
          localizacao: string | null
          numero_nota: string | null
          observacoes: string | null
          purchase_id: string | null
          purchase_item_id: string | null
          quantidade: number
          status: string
          updated_at: string
          valor_total: number
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          chart_account_depreciacao_id?: string | null
          chart_account_id?: string | null
          company_id: string
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          data_aquisicao?: string | null
          descricao: string
          fornecedor?: string | null
          id?: string
          localizacao?: string | null
          numero_nota?: string | null
          observacoes?: string | null
          purchase_id?: string | null
          purchase_item_id?: string | null
          quantidade?: number
          status?: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Update: {
          chart_account_depreciacao_id?: string | null
          chart_account_id?: string | null
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          data_aquisicao?: string | null
          descricao?: string
          fornecedor?: string | null
          id?: string
          localizacao?: string | null
          numero_nota?: string | null
          observacoes?: string | null
          purchase_id?: string | null
          purchase_item_id?: string | null
          quantidade?: number
          status?: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "fixed_assets_chart_account_depreciacao_id_fkey"
            columns: ["chart_account_depreciacao_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_assets_chart_account_id_fkey"
            columns: ["chart_account_id"]
            isOneToOne: false
            referencedRelation: "chart_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_assets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_assets_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_assets_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fixed_assets_purchase_item_id_fkey"
            columns: ["purchase_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_items"
            referencedColumns: ["id"]
          },
        ]
      }
      food_addon_groups: {
        Row: {
          created_at: string
          id: string
          max: number | null
          min: number | null
          nome: string
          store_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          max?: number | null
          min?: number | null
          nome: string
          store_id: string
          tipo?: string
        }
        Update: {
          created_at?: string
          id?: string
          max?: number | null
          min?: number | null
          nome?: string
          store_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_addon_groups_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "food_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      food_addon_options: {
        Row: {
          ativo: boolean | null
          created_at: string
          group_id: string
          id: string
          nome: string
          ordem: number | null
          preco_extra: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          created_at?: string
          group_id: string
          id?: string
          nome: string
          ordem?: number | null
          preco_extra?: number | null
        }
        Update: {
          ativo?: boolean | null
          created_at?: string
          group_id?: string
          id?: string
          nome?: string
          ordem?: number | null
          preco_extra?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "food_addon_options_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "food_addon_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      food_categorias: {
        Row: {
          ativo: boolean | null
          created_at: string
          id: string
          nome: string
          ordem: number | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          created_at?: string
          id?: string
          nome: string
          ordem?: number | null
          store_id: string
        }
        Update: {
          ativo?: boolean | null
          created_at?: string
          id?: string
          nome?: string
          ordem?: number | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_categorias_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "food_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      food_delivery_zones: {
        Row: {
          ativo: boolean | null
          bairro: string
          created_at: string
          id: string
          store_id: string
          taxa: number
          tempo_min: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          bairro: string
          created_at?: string
          id?: string
          store_id: string
          taxa?: number
          tempo_min?: number | null
        }
        Update: {
          ativo?: boolean | null
          bairro?: string
          created_at?: string
          id?: string
          store_id?: string
          taxa?: number
          tempo_min?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "food_delivery_zones_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "food_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      food_order_items: {
        Row: {
          addons: Json | null
          created_at: string
          id: string
          nome_snapshot: string
          observacoes: string | null
          order_id: string
          preco_unit: number
          product_id: string | null
          qtd: number
        }
        ComputedFields: never
        Insert: {
          addons?: Json | null
          created_at?: string
          id?: string
          nome_snapshot: string
          observacoes?: string | null
          order_id: string
          preco_unit: number
          product_id?: string | null
          qtd?: number
        }
        Update: {
          addons?: Json | null
          created_at?: string
          id?: string
          nome_snapshot?: string
          observacoes?: string | null
          order_id?: string
          preco_unit?: number
          product_id?: string | null
          qtd?: number
        }
        Relationships: [
          {
            foreignKeyName: "food_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "food_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      food_orders: {
        Row: {
          cliente_nome: string
          cliente_telefone: string
          comprovante_url: string | null
          created_at: string
          endereco: Json | null
          fiscal_scenario_id: string | null
          id: string
          janela_retirada: string | null
          modo: string
          numero: number
          observacoes: string | null
          pagamento: string
          status: string
          store_id: string
          subtotal: number
          taxa_entrega: number | null
          total: number
          troco_para: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cliente_nome: string
          cliente_telefone: string
          comprovante_url?: string | null
          created_at?: string
          endereco?: Json | null
          fiscal_scenario_id?: string | null
          id?: string
          janela_retirada?: string | null
          modo: string
          numero?: number
          observacoes?: string | null
          pagamento: string
          status?: string
          store_id: string
          subtotal?: number
          taxa_entrega?: number | null
          total?: number
          troco_para?: number | null
          updated_at?: string
        }
        Update: {
          cliente_nome?: string
          cliente_telefone?: string
          comprovante_url?: string | null
          created_at?: string
          endereco?: Json | null
          fiscal_scenario_id?: string | null
          id?: string
          janela_retirada?: string | null
          modo?: string
          numero?: number
          observacoes?: string | null
          pagamento?: string
          status?: string
          store_id?: string
          subtotal?: number
          taxa_entrega?: number | null
          total?: number
          troco_para?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_orders_fiscal_scenario_id_fkey"
            columns: ["fiscal_scenario_id"]
            isOneToOne: false
            referencedRelation: "fiscal_scenarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "food_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      food_product_addons: {
        Row: {
          group_id: string
          id: string
          obrigatorio: boolean | null
          ordem: number | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          obrigatorio?: boolean | null
          ordem?: number | null
          product_id: string
        }
        Update: {
          group_id?: string
          id?: string
          obrigatorio?: boolean | null
          ordem?: number | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "food_product_addons_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "food_addon_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "food_product_addons_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      food_stores: {
        Row: {
          aceita_delivery: boolean | null
          aceita_retirada: boolean | null
          ativo: boolean | null
          capa_url: string | null
          company_id: string
          cor_primaria: string | null
          created_at: string
          descricao: string | null
          horarios: Json | null
          id: string
          logo_url: string | null
          nome: string
          pagamentos_aceitos: string[] | null
          pedido_minimo: number | null
          raio_km: number | null
          regra_entrega: string | null
          slug: string
          taxa_por_km: number | null
          tempo_preparo_min: number | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          aceita_delivery?: boolean | null
          aceita_retirada?: boolean | null
          ativo?: boolean | null
          capa_url?: string | null
          company_id: string
          cor_primaria?: string | null
          created_at?: string
          descricao?: string | null
          horarios?: Json | null
          id?: string
          logo_url?: string | null
          nome: string
          pagamentos_aceitos?: string[] | null
          pedido_minimo?: number | null
          raio_km?: number | null
          regra_entrega?: string | null
          slug: string
          taxa_por_km?: number | null
          tempo_preparo_min?: number | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          aceita_delivery?: boolean | null
          aceita_retirada?: boolean | null
          ativo?: boolean | null
          capa_url?: string | null
          company_id?: string
          cor_primaria?: string | null
          created_at?: string
          descricao?: string | null
          horarios?: Json | null
          id?: string
          logo_url?: string | null
          nome?: string
          pagamentos_aceitos?: string[] | null
          pedido_minimo?: number | null
          raio_km?: number | null
          regra_entrega?: string | null
          slug?: string
          taxa_por_km?: number | null
          tempo_preparo_min?: number | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "food_stores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      help_article_steps: {
        Row: {
          article_id: string
          body: string
          bullets: string[]
          created_at: string
          id: string
          image_alt: string | null
          image_url: string | null
          position: number
          tip: string | null
          title: string
          updated_at: string
          warning: string | null
        }
        ComputedFields: never
        Insert: {
          article_id: string
          body?: string
          bullets?: string[]
          created_at?: string
          id?: string
          image_alt?: string | null
          image_url?: string | null
          position?: number
          tip?: string | null
          title?: string
          updated_at?: string
          warning?: string | null
        }
        Update: {
          article_id?: string
          body?: string
          bullets?: string[]
          created_at?: string
          id?: string
          image_alt?: string | null
          image_url?: string | null
          position?: number
          tip?: string | null
          title?: string
          updated_at?: string
          warning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "help_article_steps_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "help_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      help_articles: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          id: string
          keywords: string[]
          reading_minutes: number
          slug: string
          status: string
          summary: string
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          keywords?: string[]
          reading_minutes?: number
          slug: string
          status?: string
          summary?: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          keywords?: string[]
          reading_minutes?: number
          slug?: string
          status?: string
          summary?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      help_editors: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      inbound_invoices: {
        Row: {
          access_key: string
          company_id: string
          created_at: string
          emissao: string | null
          emitente_cnpj: string | null
          emitente_nome: string | null
          environment_type: string | null
          eventos: NonNullable<Json>
          id: string
          imported_at: string | null
          is_complete: boolean
          manifestation_status: string | null
          nsu: string | null
          numero: string | null
          operation_type: string | null
          payload: Json | null
          pdf_url: string | null
          purchase_id: string | null
          serie: string | null
          spedy_id: string | null
          status: string | null
          synced_at: string
          updated_at: string
          valor_total: number | null
          xml_url: string | null
        }
        ComputedFields: never
        Insert: {
          access_key: string
          company_id: string
          created_at?: string
          emissao?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          environment_type?: string | null
          eventos?: NonNullable<Json>
          id?: string
          imported_at?: string | null
          is_complete?: boolean
          manifestation_status?: string | null
          nsu?: string | null
          numero?: string | null
          operation_type?: string | null
          payload?: Json | null
          pdf_url?: string | null
          purchase_id?: string | null
          serie?: string | null
          spedy_id?: string | null
          status?: string | null
          synced_at?: string
          updated_at?: string
          valor_total?: number | null
          xml_url?: string | null
        }
        Update: {
          access_key?: string
          company_id?: string
          created_at?: string
          emissao?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          environment_type?: string | null
          eventos?: NonNullable<Json>
          id?: string
          imported_at?: string | null
          is_complete?: boolean
          manifestation_status?: string | null
          nsu?: string | null
          numero?: string | null
          operation_type?: string | null
          payload?: Json | null
          pdf_url?: string | null
          purchase_id?: string | null
          serie?: string | null
          spedy_id?: string | null
          status?: string | null
          synced_at?: string
          updated_at?: string
          valor_total?: number | null
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inbound_invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbound_invoices_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      installment_documents: {
        Row: {
          arquivo_url: string
          client_informed_payment: boolean | null
          competence_id: string | null
          competencia_ref: string | null
          comprovante_url: string | null
          created_at: string
          created_by: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          enviado_cliente: boolean | null
          enviado_cliente_em: string | null
          enviado_cliente_por: string | null
          id: string
          installment_id: string
          nome: string
          pago: boolean | null
          payment_id: string | null
          tipo: string
          updated_at: string
          valor: number | null
          visibilidade: string
        }
        ComputedFields: never
        Insert: {
          arquivo_url: string
          client_informed_payment?: boolean | null
          competence_id?: string | null
          competencia_ref?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          enviado_cliente?: boolean | null
          enviado_cliente_em?: string | null
          enviado_cliente_por?: string | null
          id?: string
          installment_id: string
          nome: string
          pago?: boolean | null
          payment_id?: string | null
          tipo: string
          updated_at?: string
          valor?: number | null
          visibilidade?: string
        }
        Update: {
          arquivo_url?: string
          client_informed_payment?: boolean | null
          competence_id?: string | null
          competencia_ref?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string | null
          data_vencimento?: string | null
          enviado_cliente?: boolean | null
          enviado_cliente_em?: string | null
          enviado_cliente_por?: string | null
          id?: string
          installment_id?: string
          nome?: string
          pago?: boolean | null
          payment_id?: string | null
          tipo?: string
          updated_at?: string
          valor?: number | null
          visibilidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "installment_documents_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "team_performance_metrics"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "installment_documents_enviado_cliente_por_fkey"
            columns: ["enviado_cliente_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_documents_enviado_cliente_por_fkey"
            columns: ["enviado_cliente_por"]
            isOneToOne: false
            referencedRelation: "team_performance_metrics"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "installment_documents_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "company_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_documents_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "installment_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      installment_payments: {
        Row: {
          comprovante_url: string | null
          created_at: string
          data_pagamento: string | null
          data_vencimento: string
          financial_transaction_id: string | null
          id: string
          installment_id: string
          numero_parcela: number
          observacao: string | null
          pago_em: string | null
          pago_por: string | null
          status: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          comprovante_url?: string | null
          created_at?: string
          data_pagamento?: string | null
          data_vencimento: string
          financial_transaction_id?: string | null
          id?: string
          installment_id: string
          numero_parcela: number
          observacao?: string | null
          pago_em?: string | null
          pago_por?: string | null
          status?: string
          updated_at?: string
          valor: number
        }
        Update: {
          comprovante_url?: string | null
          created_at?: string
          data_pagamento?: string | null
          data_vencimento?: string
          financial_transaction_id?: string | null
          id?: string
          installment_id?: string
          numero_parcela?: number
          observacao?: string | null
          pago_em?: string | null
          pago_por?: string | null
          status?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "installment_payments_financial_transaction_id_fkey"
            columns: ["financial_transaction_id"]
            isOneToOne: false
            referencedRelation: "company_financial_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_payments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "company_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_payments_pago_por_fkey"
            columns: ["pago_por"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_payments_pago_por_fkey"
            columns: ["pago_por"]
            isOneToOne: false
            referencedRelation: "team_performance_metrics"
            referencedColumns: ["user_id"]
          },
        ]
      }
      installment_type_catalog: {
        Row: {
          ativo: boolean
          codigo: string
          created_at: string
          descricao: string | null
          id: string
          nome: string
          orgao: string
          tenant_id: string
          tipo_debito: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          codigo: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          orgao: string
          tenant_id: string
          tipo_debito: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          codigo?: string
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          orgao?: string
          tenant_id?: string
          tipo_debito?: string
          updated_at?: string
        }
        Relationships: []
      }
      invoice_send_logs: {
        Row: {
          attachment_id: string | null
          channel: string
          company_id: string
          documents: string[]
          guide_id: string | null
          guide_type: string | null
          id: string
          invoice_id: string | null
          recipient: string
          sent_at: string
          sent_by: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_id?: string | null
          channel: string
          company_id: string
          documents?: string[]
          guide_id?: string | null
          guide_type?: string | null
          id?: string
          invoice_id?: string | null
          recipient: string
          sent_at?: string
          sent_by?: string | null
        }
        Update: {
          attachment_id?: string | null
          channel?: string
          company_id?: string
          documents?: string[]
          guide_id?: string | null
          guide_type?: string | null
          id?: string
          invoice_id?: string | null
          recipient?: string
          sent_at?: string
          sent_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_send_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_change_history: {
        Row: {
          action: string
          added_serial_id: string | null
          added_serial_number: string | null
          company_id: string
          created_at: string
          id: string
          kit_id: string | null
          kit_instance_id: string | null
          performed_by: string | null
          product_id: string | null
          reason: string
          reference_id: string | null
          reference_table: string | null
          removed_serial_id: string | null
          removed_serial_number: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          added_serial_id?: string | null
          added_serial_number?: string | null
          company_id: string
          created_at?: string
          id?: string
          kit_id?: string | null
          kit_instance_id?: string | null
          performed_by?: string | null
          product_id?: string | null
          reason?: string
          reference_id?: string | null
          reference_table?: string | null
          removed_serial_id?: string | null
          removed_serial_number?: string | null
        }
        Update: {
          action?: string
          added_serial_id?: string | null
          added_serial_number?: string | null
          company_id?: string
          created_at?: string
          id?: string
          kit_id?: string | null
          kit_instance_id?: string | null
          performed_by?: string | null
          product_id?: string | null
          reason?: string
          reference_id?: string | null
          reference_table?: string | null
          removed_serial_id?: string | null
          removed_serial_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kit_change_history_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_change_history_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "product_kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_change_history_kit_instance_id_fkey"
            columns: ["kit_instance_id"]
            isOneToOne: false
            referencedRelation: "kit_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_images: {
        Row: {
          company_id: string
          created_at: string
          id: string
          image_url: string
          kit_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          image_url: string
          kit_id: string
          sort_order?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          image_url?: string
          kit_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "kit_images_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_images_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "product_kits"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_instance_serials: {
        Row: {
          created_at: string
          id: string
          kit_instance_id: string
          product_id: string
          serial_number_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kit_instance_id: string
          product_id: string
          serial_number_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kit_instance_id?: string
          product_id?: string
          serial_number_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_instance_serials_kit_instance_id_fkey"
            columns: ["kit_instance_id"]
            isOneToOne: false
            referencedRelation: "kit_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_instance_serials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_instance_serials_serial_number_id_fkey"
            columns: ["serial_number_id"]
            isOneToOne: false
            referencedRelation: "product_serial_numbers"
            referencedColumns: ["id"]
          },
        ]
      }
      kit_instances: {
        Row: {
          assembled_at: string
          assembled_by: string | null
          company_id: string
          created_at: string
          disassembled_at: string | null
          id: string
          kit_id: string
          name: string | null
          notes: string | null
          serial_number: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assembled_at?: string
          assembled_by?: string | null
          company_id: string
          created_at?: string
          disassembled_at?: string | null
          id?: string
          kit_id: string
          name?: string | null
          notes?: string | null
          serial_number?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assembled_at?: string
          assembled_by?: string | null
          company_id?: string
          created_at?: string
          disassembled_at?: string | null
          id?: string
          kit_id?: string
          name?: string | null
          notes?: string | null
          serial_number?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kit_instances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kit_instances_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "product_kits"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_termination_deductions: {
        Row: {
          base: number
          created_at: string | null
          descricao: string
          id: string
          percentual: number | null
          termination_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          base: number
          created_at?: string | null
          descricao: string
          id?: string
          percentual?: number | null
          termination_id: string
          valor: number
        }
        Update: {
          base?: number
          created_at?: string | null
          descricao?: string
          id?: string
          percentual?: number | null
          termination_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "labor_termination_deductions_termination_id_fkey"
            columns: ["termination_id"]
            isOneToOne: false
            referencedRelation: "labor_terminations"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_termination_history: {
        Row: {
          campo: string
          created_at: string | null
          id: string
          motivo: string | null
          termination_id: string | null
          user_id: string | null
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          campo: string
          created_at?: string | null
          id?: string
          motivo?: string | null
          termination_id?: string | null
          user_id?: string | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          campo?: string
          created_at?: string | null
          id?: string
          motivo?: string | null
          termination_id?: string | null
          user_id?: string | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "labor_termination_history_termination_id_fkey"
            columns: ["termination_id"]
            isOneToOne: false
            referencedRelation: "labor_terminations"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_termination_items: {
        Row: {
          base: number
          codigo: string | null
          created_at: string | null
          descricao: string
          id: string
          memoria: Json | null
          ordem: number | null
          quantidade: string | null
          termination_id: string
          tipo: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          base: number
          codigo?: string | null
          created_at?: string | null
          descricao: string
          id?: string
          memoria?: Json | null
          ordem?: number | null
          quantidade?: string | null
          termination_id: string
          tipo: string
          valor: number
        }
        Update: {
          base?: number
          codigo?: string | null
          created_at?: string | null
          descricao?: string
          id?: string
          memoria?: Json | null
          ordem?: number | null
          quantidade?: string | null
          termination_id?: string
          tipo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "labor_termination_items_termination_id_fkey"
            columns: ["termination_id"]
            isOneToOne: false
            referencedRelation: "labor_terminations"
            referencedColumns: ["id"]
          },
        ]
      }
      labor_terminations: {
        Row: {
          aviso_previo: string
          company_id: string
          configuracao: Json | null
          contrato: Json | null
          created_at: string | null
          created_by: string | null
          data_admissao: string
          data_desligamento: string
          dependentes: number | null
          employee_cpf: string | null
          employee_id: string | null
          employee_name: string
          empregador: Json | null
          finalized_at: string | null
          id: string
          media_variavel: number | null
          parametros: Json | null
          resultado: Json | null
          salario_base: number
          status: string
          tipo_rescisao: string
          trabalhador: Json | null
          updated_at: string | null
          valor_descontos: number | null
          valor_liquido: number | null
          valor_proventos: number | null
        }
        ComputedFields: never
        Insert: {
          aviso_previo: string
          company_id: string
          configuracao?: Json | null
          contrato?: Json | null
          created_at?: string | null
          created_by?: string | null
          data_admissao: string
          data_desligamento: string
          dependentes?: number | null
          employee_cpf?: string | null
          employee_id?: string | null
          employee_name: string
          empregador?: Json | null
          finalized_at?: string | null
          id?: string
          media_variavel?: number | null
          parametros?: Json | null
          resultado?: Json | null
          salario_base?: number
          status?: string
          tipo_rescisao: string
          trabalhador?: Json | null
          updated_at?: string | null
          valor_descontos?: number | null
          valor_liquido?: number | null
          valor_proventos?: number | null
        }
        Update: {
          aviso_previo?: string
          company_id?: string
          configuracao?: Json | null
          contrato?: Json | null
          created_at?: string | null
          created_by?: string | null
          data_admissao?: string
          data_desligamento?: string
          dependentes?: number | null
          employee_cpf?: string | null
          employee_id?: string | null
          employee_name?: string
          empregador?: Json | null
          finalized_at?: string | null
          id?: string
          media_variavel?: number | null
          parametros?: Json | null
          resultado?: Json | null
          salario_base?: number
          status?: string
          tipo_rescisao?: string
          trabalhador?: Json | null
          updated_at?: string | null
          valor_descontos?: number | null
          valor_liquido?: number | null
          valor_proventos?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "labor_terminations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_terminations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "labor_terminations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_addons: {
        Row: {
          ativo: boolean
          company_id: string
          created_at: string
          descricao: string | null
          icone: string | null
          id: string
          nome: string
          ordem: number | null
          preco: number
          precos_por_veiculo: Json | null
          product_id: string | null
          service_catalog_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id: string
          created_at?: string
          descricao?: string | null
          icone?: string | null
          id?: string
          nome: string
          ordem?: number | null
          preco?: number
          precos_por_veiculo?: Json | null
          product_id?: string | null
          service_catalog_id?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string
          created_at?: string
          descricao?: string | null
          icone?: string | null
          id?: string
          nome?: string
          ordem?: number | null
          preco?: number
          precos_por_veiculo?: Json | null
          product_id?: string | null
          service_catalog_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_addons_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_drivers: {
        Row: {
          ativo: boolean
          categoria_cnh: string | null
          cnh: string | null
          company_id: string
          cpf: string | null
          created_at: string
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
          updated_at: string
          validade_cnh: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria_cnh?: string | null
          cnh?: string | null
          company_id: string
          cpf?: string | null
          created_at?: string
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
          updated_at?: string
          validade_cnh?: string | null
        }
        Update: {
          ativo?: boolean
          categoria_cnh?: string | null
          cnh?: string | null
          company_id?: string
          cpf?: string | null
          created_at?: string
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
          updated_at?: string
          validade_cnh?: string | null
        }
        Relationships: []
      }
      lavajato_order_events: {
        Row: {
          company_id: string
          created_at: string
          descricao: string | null
          id: string
          order_id: string
          tipo: string
          user_id: string | null
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          descricao?: string | null
          id?: string
          order_id: string
          tipo: string
          user_id?: string | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          descricao?: string | null
          id?: string
          order_id?: string
          tipo?: string
          user_id?: string | null
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lavajato_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_order_items: {
        Row: {
          addon_id: string | null
          company_id: string
          created_at: string
          etapa_fim_at: string | null
          etapa_inicio_at: string | null
          etapa_status: string
          executor_commission_amount: number
          executor_commission_percent: number | null
          executor_employee_id: string | null
          executor_name: string | null
          id: string
          nome: string
          order_id: string
          preco_unitario: number
          product_id: string | null
          quantidade: number
          service_id: string | null
          tipo: string
          total: number
        }
        ComputedFields: never
        Insert: {
          addon_id?: string | null
          company_id: string
          created_at?: string
          etapa_fim_at?: string | null
          etapa_inicio_at?: string | null
          etapa_status?: string
          executor_commission_amount?: number
          executor_commission_percent?: number | null
          executor_employee_id?: string | null
          executor_name?: string | null
          id?: string
          nome: string
          order_id: string
          preco_unitario?: number
          product_id?: string | null
          quantidade?: number
          service_id?: string | null
          tipo?: string
          total?: number
        }
        Update: {
          addon_id?: string | null
          company_id?: string
          created_at?: string
          etapa_fim_at?: string | null
          etapa_inicio_at?: string | null
          etapa_status?: string
          executor_commission_amount?: number
          executor_commission_percent?: number | null
          executor_employee_id?: string | null
          executor_name?: string | null
          id?: string
          nome?: string
          order_id?: string
          preco_unitario?: number
          product_id?: string | null
          quantidade?: number
          service_id?: string | null
          tipo?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "lavajato_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_orders: {
        Row: {
          cancelado_motivo: string | null
          checklist: Json | null
          cliente_nome: string | null
          combustivel: string | null
          commission_by_type: boolean
          company_id: string
          comprovante_path: string | null
          comprovante_status: string
          comprovante_url: string | null
          contract_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          desconto_tipo: string
          desconto_valor: number
          driver_id: string | null
          entrada_at: string
          fiado_vencimento: string | null
          fim_at: string | null
          finalizado_por: string | null
          forma_pagamento: string | null
          forma_pagamento_codigo: string | null
          forma_pagamento_prevista: string | null
          forma_pagamento_prevista_label: string | null
          fotos_antes: string[] | null
          fotos_depois: string[] | null
          id: string
          inicio_at: string | null
          nota_fiscal_chave: string | null
          nota_fiscal_emitida_em: string | null
          nota_fiscal_numero: string | null
          nota_fiscal_url: string | null
          numero: number | null
          observacoes: string | null
          pagamento_status: string | null
          pago: boolean
          pausa_at: string | null
          payment_fee_snapshot: Json | null
          payment_splits: Json | null
          placa: string | null
          quilometragem: number | null
          revenue_generating: boolean
          saida_at: string | null
          sale_id: string | null
          status: string
          subtotal: number
          tempo_pausa_seg: number
          total: number
          updated_at: string
          valor_pago: number
          vehicle_id: string | null
          washer_commission_amount: number
          washer_commission_percent: number | null
          washer_commission_percent_original: number | null
          washer_employee_id: string | null
          washer_name: string | null
        }
        ComputedFields: never
        Insert: {
          cancelado_motivo?: string | null
          checklist?: Json | null
          cliente_nome?: string | null
          combustivel?: string | null
          commission_by_type?: boolean
          company_id: string
          comprovante_path?: string | null
          comprovante_status?: string
          comprovante_url?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          desconto_tipo?: string
          desconto_valor?: number
          driver_id?: string | null
          entrada_at?: string
          fiado_vencimento?: string | null
          fim_at?: string | null
          finalizado_por?: string | null
          forma_pagamento?: string | null
          forma_pagamento_codigo?: string | null
          forma_pagamento_prevista?: string | null
          forma_pagamento_prevista_label?: string | null
          fotos_antes?: string[] | null
          fotos_depois?: string[] | null
          id?: string
          inicio_at?: string | null
          nota_fiscal_chave?: string | null
          nota_fiscal_emitida_em?: string | null
          nota_fiscal_numero?: string | null
          nota_fiscal_url?: string | null
          numero?: number | null
          observacoes?: string | null
          pagamento_status?: string | null
          pago?: boolean
          pausa_at?: string | null
          payment_fee_snapshot?: Json | null
          payment_splits?: Json | null
          placa?: string | null
          quilometragem?: number | null
          revenue_generating?: boolean
          saida_at?: string | null
          sale_id?: string | null
          status?: string
          subtotal?: number
          tempo_pausa_seg?: number
          total?: number
          updated_at?: string
          valor_pago?: number
          vehicle_id?: string | null
          washer_commission_amount?: number
          washer_commission_percent?: number | null
          washer_commission_percent_original?: number | null
          washer_employee_id?: string | null
          washer_name?: string | null
        }
        Update: {
          cancelado_motivo?: string | null
          checklist?: Json | null
          cliente_nome?: string | null
          combustivel?: string | null
          commission_by_type?: boolean
          company_id?: string
          comprovante_path?: string | null
          comprovante_status?: string
          comprovante_url?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          desconto_tipo?: string
          desconto_valor?: number
          driver_id?: string | null
          entrada_at?: string
          fiado_vencimento?: string | null
          fim_at?: string | null
          finalizado_por?: string | null
          forma_pagamento?: string | null
          forma_pagamento_codigo?: string | null
          forma_pagamento_prevista?: string | null
          forma_pagamento_prevista_label?: string | null
          fotos_antes?: string[] | null
          fotos_depois?: string[] | null
          id?: string
          inicio_at?: string | null
          nota_fiscal_chave?: string | null
          nota_fiscal_emitida_em?: string | null
          nota_fiscal_numero?: string | null
          nota_fiscal_url?: string | null
          numero?: number | null
          observacoes?: string | null
          pagamento_status?: string | null
          pago?: boolean
          pausa_at?: string | null
          payment_fee_snapshot?: Json | null
          payment_splits?: Json | null
          placa?: string | null
          quilometragem?: number | null
          revenue_generating?: boolean
          saida_at?: string | null
          sale_id?: string | null
          status?: string
          subtotal?: number
          tempo_pausa_seg?: number
          total?: number
          updated_at?: string
          valor_pago?: number
          vehicle_id?: string | null
          washer_commission_amount?: number
          washer_commission_percent?: number | null
          washer_commission_percent_original?: number | null
          washer_employee_id?: string | null
          washer_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "lavajato_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lavajato_orders_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "lavajato_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lavajato_orders_washer_employee_id_fkey"
            columns: ["washer_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lavajato_orders_washer_employee_id_fkey"
            columns: ["washer_employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_services: {
        Row: {
          ativo: boolean
          categoria: string | null
          company_id: string
          created_at: string
          descricao: string | null
          icone: string | null
          id: string
          nome: string
          ordem: number | null
          preco: number
          precos_por_veiculo: Json | null
          product_id: string | null
          service_catalog_id: string | null
          tempo_estimado_min: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria?: string | null
          company_id: string
          created_at?: string
          descricao?: string | null
          icone?: string | null
          id?: string
          nome: string
          ordem?: number | null
          preco?: number
          precos_por_veiculo?: Json | null
          product_id?: string | null
          service_catalog_id?: string | null
          tempo_estimado_min?: number | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          categoria?: string | null
          company_id?: string
          created_at?: string
          descricao?: string | null
          icone?: string | null
          id?: string
          nome?: string
          ordem?: number | null
          preco?: number
          precos_por_veiculo?: Json | null
          product_id?: string | null
          service_catalog_id?: string | null
          tempo_estimado_min?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_services_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_settings: {
        Row: {
          app_nome: string | null
          ativo: boolean
          categorias_veiculos: Json | null
          company_id: string
          cor_tema: string
          created_at: string
          etapas_por_lavador: boolean
          formas_pagamento: NonNullable<Json>
          id: string
          layout_config: Json | null
          logo_url: string | null
          notificacoes_whatsapp: NonNullable<Json>
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          app_nome?: string | null
          ativo?: boolean
          categorias_veiculos?: Json | null
          company_id: string
          cor_tema?: string
          created_at?: string
          etapas_por_lavador?: boolean
          formas_pagamento?: NonNullable<Json>
          id?: string
          layout_config?: Json | null
          logo_url?: string | null
          notificacoes_whatsapp?: NonNullable<Json>
          slug: string
          updated_at?: string
        }
        Update: {
          app_nome?: string | null
          ativo?: boolean
          categorias_veiculos?: Json | null
          company_id?: string
          cor_tema?: string
          created_at?: string
          etapas_por_lavador?: boolean
          formas_pagamento?: NonNullable<Json>
          id?: string
          layout_config?: Json | null
          logo_url?: string | null
          notificacoes_whatsapp?: NonNullable<Json>
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      lavajato_vehicles: {
        Row: {
          ano: number | null
          ativo: boolean
          company_id: string
          contract_id: string | null
          cor: string | null
          created_at: string
          customer_id: string | null
          customer_is_driver: boolean
          default_driver_name: string | null
          default_driver_phone: string | null
          default_service_id: string | null
          default_value: number | null
          id: string
          internal_notes: string | null
          marca: string | null
          modelo: string | null
          observacoes: string | null
          placa: string
          responsavel: string | null
          telefone: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano?: number | null
          ativo?: boolean
          company_id: string
          contract_id?: string | null
          cor?: string | null
          created_at?: string
          customer_id?: string | null
          customer_is_driver?: boolean
          default_driver_name?: string | null
          default_driver_phone?: string | null
          default_service_id?: string | null
          default_value?: number | null
          id?: string
          internal_notes?: string | null
          marca?: string | null
          modelo?: string | null
          observacoes?: string | null
          placa: string
          responsavel?: string | null
          telefone?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          ano?: number | null
          ativo?: boolean
          company_id?: string
          contract_id?: string | null
          cor?: string | null
          created_at?: string
          customer_id?: string | null
          customer_is_driver?: boolean
          default_driver_name?: string | null
          default_driver_phone?: string | null
          default_service_id?: string | null
          default_value?: number | null
          id?: string
          internal_notes?: string | null
          marca?: string | null
          modelo?: string | null
          observacoes?: string | null
          placa?: string
          responsavel?: string | null
          telefone?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lavajato_vehicles_default_service_id_fkey"
            columns: ["default_service_id"]
            isOneToOne: false
            referencedRelation: "lavajato_services"
            referencedColumns: ["id"]
          },
        ]
      }
      login_verification_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
        }
        Relationships: []
      }
      mei_annual_declarations: {
        Row: {
          ano_referencia: number
          company_id: string
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          id: string
          observacao: string | null
          receita_bruta: number | null
          status: string
          teve_funcionario: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_referencia: number
          company_id: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          receita_bruta?: number | null
          status?: string
          teve_funcionario?: boolean | null
          updated_at?: string
        }
        Update: {
          ano_referencia?: number
          company_id?: string
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          receita_bruta?: number | null
          status?: string
          teve_funcionario?: boolean | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mei_annual_declarations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      merchandise_loan_items: {
        Row: {
          created_at: string
          id: string
          loan_id: string
          product_id: string | null
          quantity: number
          returned_quantity: number
          serial_number_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          loan_id: string
          product_id?: string | null
          quantity?: number
          returned_quantity?: number
          serial_number_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          loan_id?: string
          product_id?: string | null
          quantity?: number
          returned_quantity?: number
          serial_number_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "merchandise_loan_items_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "merchandise_loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchandise_loan_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchandise_loan_items_serial_number_id_fkey"
            columns: ["serial_number_id"]
            isOneToOne: false
            referencedRelation: "product_serial_numbers"
            referencedColumns: ["id"]
          },
        ]
      }
      merchandise_loans: {
        Row: {
          company_id: string
          created_at: string
          customer_document: string | null
          customer_name: string | null
          id: string
          notes: string | null
          returned_at: string | null
          returned_by: string | null
          sale_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          customer_document?: string | null
          customer_name?: string | null
          id?: string
          notes?: string | null
          returned_at?: string | null
          returned_by?: string | null
          sale_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_document?: string | null
          customer_name?: string | null
          id?: string
          notes?: string | null
          returned_at?: string | null
          returned_by?: string | null
          sale_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "merchandise_loans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "merchandise_loans_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      ncm_change_history: {
        Row: {
          codigo: string
          criado_em: string
          id: string
          tipo_alteracao: string
          valor_anterior: Json | null
          valor_novo: Json | null
          versao_id: string | null
        }
        ComputedFields: never
        Insert: {
          codigo: string
          criado_em?: string
          id?: string
          tipo_alteracao: string
          valor_anterior?: Json | null
          valor_novo?: Json | null
          versao_id?: string | null
        }
        Update: {
          codigo?: string
          criado_em?: string
          id?: string
          tipo_alteracao?: string
          valor_anterior?: Json | null
          valor_novo?: Json | null
          versao_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ncm_change_history_versao_id_fkey"
            columns: ["versao_id"]
            isOneToOne: false
            referencedRelation: "ncm_database_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ncm_cron_secrets: {
        Row: {
          created_at: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          token?: string
        }
        Update: {
          created_at?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      ncm_database_versions: {
        Row: {
          created_at: string
          executado_por: string | null
          finalizado_em: string | null
          hash_arquivo: string | null
          id: string
          iniciado_em: string
          is_ativa: boolean
          mensagem: string | null
          nome_versao: string
          origem: string
          quantidade_alterados: number
          quantidade_ausentes: number
          quantidade_erros: number
          quantidade_novos: number
          quantidade_registros: number
          snapshot: Json | null
          status: string
          tipo_execucao: string
          updated_at: string
          url_fonte: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          executado_por?: string | null
          finalizado_em?: string | null
          hash_arquivo?: string | null
          id?: string
          iniciado_em?: string
          is_ativa?: boolean
          mensagem?: string | null
          nome_versao: string
          origem?: string
          quantidade_alterados?: number
          quantidade_ausentes?: number
          quantidade_erros?: number
          quantidade_novos?: number
          quantidade_registros?: number
          snapshot?: Json | null
          status?: string
          tipo_execucao?: string
          updated_at?: string
          url_fonte?: string | null
        }
        Update: {
          created_at?: string
          executado_por?: string | null
          finalizado_em?: string | null
          hash_arquivo?: string | null
          id?: string
          iniciado_em?: string
          is_ativa?: boolean
          mensagem?: string | null
          nome_versao?: string
          origem?: string
          quantidade_alterados?: number
          quantidade_ausentes?: number
          quantidade_erros?: number
          quantidade_novos?: number
          quantidade_registros?: number
          snapshot?: Json | null
          status?: string
          tipo_execucao?: string
          updated_at?: string
          url_fonte?: string | null
        }
        Relationships: []
      }
      ncm_import_errors: {
        Row: {
          codigo: string | null
          criado_em: string
          dados_recebidos: Json | null
          id: string
          linha: number | null
          mensagem: string | null
          tipo_erro: string | null
          versao_id: string | null
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          criado_em?: string
          dados_recebidos?: Json | null
          id?: string
          linha?: number | null
          mensagem?: string | null
          tipo_erro?: string | null
          versao_id?: string | null
        }
        Update: {
          codigo?: string | null
          criado_em?: string
          dados_recebidos?: Json | null
          id?: string
          linha?: number | null
          mensagem?: string | null
          tipo_erro?: string | null
          versao_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ncm_import_errors_versao_id_fkey"
            columns: ["versao_id"]
            isOneToOne: false
            referencedRelation: "ncm_database_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ncm_manager_grants: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      ncm_official_records: {
        Row: {
          ato_legal: string | null
          atualizado_em: string
          capitulo: string | null
          codigo: string
          codigo_formatado: string | null
          codigo_pai: string | null
          criado_em: string
          descricao: string
          descricao_completa: string | null
          fim_vigencia: string | null
          fonte: string
          hash_registro: string | null
          id: string
          inicio_vigencia: string | null
          item: string | null
          nivel: number | null
          posicao: string | null
          situacao: string
          subitem: string | null
          subposicao: string | null
          tipo: string | null
          versao_id: string | null
        }
        ComputedFields: never
        Insert: {
          ato_legal?: string | null
          atualizado_em?: string
          capitulo?: string | null
          codigo: string
          codigo_formatado?: string | null
          codigo_pai?: string | null
          criado_em?: string
          descricao?: string
          descricao_completa?: string | null
          fim_vigencia?: string | null
          fonte?: string
          hash_registro?: string | null
          id?: string
          inicio_vigencia?: string | null
          item?: string | null
          nivel?: number | null
          posicao?: string | null
          situacao?: string
          subitem?: string | null
          subposicao?: string | null
          tipo?: string | null
          versao_id?: string | null
        }
        Update: {
          ato_legal?: string | null
          atualizado_em?: string
          capitulo?: string | null
          codigo?: string
          codigo_formatado?: string | null
          codigo_pai?: string | null
          criado_em?: string
          descricao?: string
          descricao_completa?: string | null
          fim_vigencia?: string | null
          fonte?: string
          hash_registro?: string | null
          id?: string
          inicio_vigencia?: string | null
          item?: string | null
          nivel?: number | null
          posicao?: string | null
          situacao?: string
          subitem?: string | null
          subposicao?: string | null
          tipo?: string | null
          versao_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ncm_official_records_versao_id_fkey"
            columns: ["versao_id"]
            isOneToOne: false
            referencedRelation: "ncm_database_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      ncm_source_settings: {
        Row: {
          auto_update_enabled: boolean
          created_at: string
          frequencia: string
          horario: string
          id: string
          intervalo_tentativas_min: number
          limite_reducao_percentual: number
          lock_ativo: boolean
          lock_iniciado_em: string | null
          nome_fonte: string
          notificar_admins: boolean
          proxima_atualizacao: string | null
          status_fonte: string
          tentativas: number
          tipo: string
          ultima_atualizacao: string | null
          ultima_consulta: string | null
          ultimo_etag: string | null
          ultimo_hash: string | null
          ultimo_last_modified: string | null
          updated_at: string
          url_fonte: string
        }
        ComputedFields: never
        Insert: {
          auto_update_enabled?: boolean
          created_at?: string
          frequencia?: string
          horario?: string
          id?: string
          intervalo_tentativas_min?: number
          limite_reducao_percentual?: number
          lock_ativo?: boolean
          lock_iniciado_em?: string | null
          nome_fonte?: string
          notificar_admins?: boolean
          proxima_atualizacao?: string | null
          status_fonte?: string
          tentativas?: number
          tipo?: string
          ultima_atualizacao?: string | null
          ultima_consulta?: string | null
          ultimo_etag?: string | null
          ultimo_hash?: string | null
          ultimo_last_modified?: string | null
          updated_at?: string
          url_fonte?: string
        }
        Update: {
          auto_update_enabled?: boolean
          created_at?: string
          frequencia?: string
          horario?: string
          id?: string
          intervalo_tentativas_min?: number
          limite_reducao_percentual?: number
          lock_ativo?: boolean
          lock_iniciado_em?: string | null
          nome_fonte?: string
          notificar_admins?: boolean
          proxima_atualizacao?: string | null
          status_fonte?: string
          tentativas?: number
          tipo?: string
          ultima_atualizacao?: string | null
          ultima_consulta?: string | null
          ultimo_etag?: string | null
          ultimo_hash?: string | null
          ultimo_last_modified?: string | null
          updated_at?: string
          url_fonte?: string
        }
        Relationships: []
      }
      obligation_catalog: {
        Row: {
          ativo: boolean | null
          codigo: string
          created_at: string
          departamento: Database["public"]["Enums"]["department_type"]
          descricao: string | null
          id: string
          nome: string
          periodicidade: Database["public"]["Enums"]["periodicity_type"]
          tenant_id: string
          updated_at: string
          vencimento_padrao: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo: string
          created_at?: string
          departamento: Database["public"]["Enums"]["department_type"]
          descricao?: string | null
          id?: string
          nome: string
          periodicidade?: Database["public"]["Enums"]["periodicity_type"]
          tenant_id: string
          updated_at?: string
          vencimento_padrao?: number | null
        }
        Update: {
          ativo?: boolean | null
          codigo?: string
          created_at?: string
          departamento?: Database["public"]["Enums"]["department_type"]
          descricao?: string | null
          id?: string
          nome?: string
          periodicidade?: Database["public"]["Enums"]["periodicity_type"]
          tenant_id?: string
          updated_at?: string
          vencimento_padrao?: number | null
        }
        Relationships: []
      }
      obligation_subtasks: {
        Row: {
          created_at: string | null
          descricao: string | null
          id: string
          nome: string
          obligation_id: string | null
          ordem: number | null
          required: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome: string
          obligation_id?: string | null
          ordem?: number | null
          required?: boolean | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          obligation_id?: string | null
          ordem?: number | null
          required?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "obligation_subtasks_obligation_id_fkey"
            columns: ["obligation_id"]
            isOneToOne: false
            referencedRelation: "obligation_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      office_accountants: {
        Row: {
          cpf: string | null
          crc: string | null
          crc_uf: string | null
          created_at: string
          email: string | null
          id: string
          nome: string
          telefone: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cpf?: string | null
          crc?: string | null
          crc_uf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome: string
          telefone?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          cpf?: string | null
          crc?: string | null
          crc_uf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "office_accountants_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      office_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          tenant_id: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          tenant_id: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          tenant_id?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      office_spedy_credentials: {
        Row: {
          api_key_encrypted: string
          created_at: string
          environment: string
          id: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          api_key_encrypted: string
          created_at?: string
          environment: string
          id?: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          api_key_encrypted?: string
          created_at?: string
          environment?: string
          id?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      order_invoice_allocations: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          created_by: string | null
          fiscal_invoice_id: string | null
          id: string
          invoice_number: string | null
          invoice_status: string | null
          invoice_url: string | null
          issuer_company_id: string
          issuer_company_name: string | null
          item_id: string
          order_key: string
          order_kind: string
          quantity: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          company_id: string
          created_at?: string
          created_by?: string | null
          fiscal_invoice_id?: string | null
          id?: string
          invoice_number?: string | null
          invoice_status?: string | null
          invoice_url?: string | null
          issuer_company_id: string
          issuer_company_name?: string | null
          item_id: string
          order_key: string
          order_kind: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          created_by?: string | null
          fiscal_invoice_id?: string | null
          id?: string
          invoice_number?: string | null
          invoice_status?: string | null
          invoice_url?: string | null
          issuer_company_id?: string
          issuer_company_name?: string | null
          item_id?: string
          order_key?: string
          order_kind?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: []
      }
      partner_logos: {
        Row: {
          ativo: boolean
          created_at: string
          created_by: string | null
          id: string
          logo_url: string
          nome_empresa: string
          ordem: number
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          logo_url: string
          nome_empresa: string
          ordem?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          logo_url?: string
          nome_empresa?: string
          ordem?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_logos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_recipients: {
        Row: {
          ativo: boolean
          company_id: string
          created_at: string
          documento: string | null
          id: string
          nome: string
          observacao: string | null
          termos_busca: string[]
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id: string
          created_at?: string
          documento?: string | null
          id?: string
          nome: string
          observacao?: string | null
          termos_busca?: string[]
          tipo?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string
          created_at?: string
          documento?: string | null
          id?: string
          nome?: string
          observacao?: string | null
          termos_busca?: string[]
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_recipients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll: {
        Row: {
          ano_mes: string
          aprovado_por: string | null
          company_id: string
          competence_id: string | null
          created_at: string
          data_pagamento: string | null
          id: string
          observacoes: string | null
          processado_por: string | null
          status: string | null
          total_bruto: number | null
          total_descontos: number | null
          total_encargos: number | null
          total_liquido: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano_mes: string
          aprovado_por?: string | null
          company_id: string
          competence_id?: string | null
          created_at?: string
          data_pagamento?: string | null
          id?: string
          observacoes?: string | null
          processado_por?: string | null
          status?: string | null
          total_bruto?: number | null
          total_descontos?: number | null
          total_encargos?: number | null
          total_liquido?: number | null
          updated_at?: string
        }
        Update: {
          ano_mes?: string
          aprovado_por?: string | null
          company_id?: string
          competence_id?: string | null
          created_at?: string
          data_pagamento?: string | null
          id?: string
          observacoes?: string | null
          processado_por?: string | null
          status?: string | null
          total_bruto?: number | null
          total_descontos?: number | null
          total_encargos?: number | null
          total_liquido?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_entries: {
        Row: {
          ano_mes: string
          comissao: number | null
          company_id: string
          competence_id: string | null
          created_at: string | null
          desconto: number | null
          desconto_descricao: string | null
          diaria_dias: number
          diaria_total: number
          employee_id: string
          id: string
          kpi_alcancado: number | null
          kpi_porcentagem_alvo: number | null
          kpi_valor: number | null
          observacoes: string | null
          salario_fixo: number | null
          total: number | null
          updated_at: string | null
          vale_alimentacao: number | null
          vale_transporte: number | null
        }
        ComputedFields: never
        Insert: {
          ano_mes: string
          comissao?: number | null
          company_id: string
          competence_id?: string | null
          created_at?: string | null
          desconto?: number | null
          desconto_descricao?: string | null
          diaria_dias?: number
          diaria_total?: number
          employee_id: string
          id?: string
          kpi_alcancado?: number | null
          kpi_porcentagem_alvo?: number | null
          kpi_valor?: number | null
          observacoes?: string | null
          salario_fixo?: number | null
          total?: number | null
          updated_at?: string | null
          vale_alimentacao?: number | null
          vale_transporte?: number | null
        }
        Update: {
          ano_mes?: string
          comissao?: number | null
          company_id?: string
          competence_id?: string | null
          created_at?: string | null
          desconto?: number | null
          desconto_descricao?: string | null
          diaria_dias?: number
          diaria_total?: number
          employee_id?: string
          id?: string
          kpi_alcancado?: number | null
          kpi_porcentagem_alvo?: number | null
          kpi_valor?: number | null
          observacoes?: string | null
          salario_fixo?: number | null
          total?: number | null
          updated_at?: string | null
          vale_alimentacao?: number | null
          vale_transporte?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_entries_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_items: {
        Row: {
          adicional_noturno: number | null
          comissoes: number | null
          created_at: string
          desconto_inss: number | null
          desconto_irrf: number | null
          desconto_plano_saude: number | null
          desconto_vr: number | null
          desconto_vt: number | null
          descricao_outros_descontos: string | null
          descricao_outros_proventos: string | null
          employee_id: string
          fgts: number | null
          horas_extras: number | null
          id: string
          inss_patronal: number | null
          outros_descontos: number | null
          outros_proventos: number | null
          payroll_id: string
          salario_base: number
          salario_liquido: number | null
          total_descontos: number | null
          total_proventos: number | null
          updated_at: string
          valor_horas_extras: number | null
        }
        ComputedFields: never
        Insert: {
          adicional_noturno?: number | null
          comissoes?: number | null
          created_at?: string
          desconto_inss?: number | null
          desconto_irrf?: number | null
          desconto_plano_saude?: number | null
          desconto_vr?: number | null
          desconto_vt?: number | null
          descricao_outros_descontos?: string | null
          descricao_outros_proventos?: string | null
          employee_id: string
          fgts?: number | null
          horas_extras?: number | null
          id?: string
          inss_patronal?: number | null
          outros_descontos?: number | null
          outros_proventos?: number | null
          payroll_id: string
          salario_base: number
          salario_liquido?: never
          total_descontos?: never
          total_proventos?: never
          updated_at?: string
          valor_horas_extras?: number | null
        }
        Update: {
          adicional_noturno?: number | null
          comissoes?: number | null
          created_at?: string
          desconto_inss?: number | null
          desconto_irrf?: number | null
          desconto_plano_saude?: number | null
          desconto_vr?: number | null
          desconto_vt?: number | null
          descricao_outros_descontos?: string | null
          descricao_outros_proventos?: string | null
          employee_id?: string
          fgts?: number | null
          horas_extras?: number | null
          id?: string
          inss_patronal?: number | null
          outros_descontos?: number | null
          outros_proventos?: number | null
          payroll_id?: string
          salario_base?: number
          salario_liquido?: never
          total_descontos?: never
          total_proventos?: never
          updated_at?: string
          valor_horas_extras?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_payroll_id_fkey"
            columns: ["payroll_id"]
            isOneToOne: false
            referencedRelation: "payroll"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_branches: {
        Row: {
          ativo: boolean | null
          codigo: string | null
          company_id: string
          created_at: string
          email: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_numero: string | null
          endereco_rua: string | null
          endereco_uf: string | null
          estoque_proprio: boolean | null
          id: string
          nome: string
          responsavel_nome: string | null
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo?: string | null
          company_id: string
          created_at?: string
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estoque_proprio?: boolean | null
          id?: string
          nome: string
          responsavel_nome?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          codigo?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estoque_proprio?: boolean | null
          id?: string
          nome?: string
          responsavel_nome?: string | null
          telefone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_branches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_cash_movements: {
        Row: {
          amount: number
          branch_id: string | null
          client_operation_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          device_id: string | null
          id: string
          occurred_at: string
          payment_method: string | null
          reason: string | null
          sale_id: string | null
          session_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          branch_id?: string | null
          client_operation_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          id?: string
          occurred_at?: string
          payment_method?: string | null
          reason?: string | null
          sale_id?: string | null
          session_id?: string | null
          type: string
        }
        Update: {
          amount?: number
          branch_id?: string | null
          client_operation_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          device_id?: string | null
          id?: string
          occurred_at?: string
          payment_method?: string | null
          reason?: string | null
          sale_id?: string | null
          session_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_cash_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_cash_movements_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "pdv_cash_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_cash_sessions: {
        Row: {
          branch_id: string | null
          client_operation_id: string | null
          close_operation_id: string | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          counted_amount: number | null
          created_at: string
          device_id: string | null
          difference_amount: number | null
          expected_amount: number | null
          id: string
          notes: string | null
          opened_at: string
          opened_by: string | null
          opening_amount: number
          register_code: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          client_operation_id?: string | null
          close_operation_id?: string | null
          closed_at?: string | null
          closed_by?: string | null
          company_id: string
          counted_amount?: number | null
          created_at?: string
          device_id?: string | null
          difference_amount?: number | null
          expected_amount?: number | null
          id?: string
          notes?: string | null
          opened_at?: string
          opened_by?: string | null
          opening_amount?: number
          register_code?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          client_operation_id?: string | null
          close_operation_id?: string | null
          closed_at?: string | null
          closed_by?: string | null
          company_id?: string
          counted_amount?: number | null
          created_at?: string
          device_id?: string | null
          difference_amount?: number | null
          expected_amount?: number | null
          id?: string
          notes?: string | null
          opened_at?: string
          opened_by?: string | null
          opening_amount?: number
          register_code?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_cash_sessions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_customers: {
        Row: {
          acesso_site_habilitado: boolean | null
          asc_field: string | null
          ativo: boolean | null
          cargo: string | null
          categoria: string | null
          categorias_produto_visiveis: string[] | null
          chave_acesso: string | null
          client_operation_id: string | null
          cod_prm_filial: string | null
          cod_prm_matriz: string | null
          codigo_ibge: string | null
          company_id: string
          coordenadas: string | null
          cpf_cnpj: string | null
          created_at: string
          data_aniversario: string | null
          data_nascimento: string | null
          data_qualificacao: string | null
          dia_vencimento: number | null
          email: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_complemento: string | null
          endereco_numero: string | null
          endereco_rua: string | null
          endereco_uf: string | null
          estoques_visiveis: string[] | null
          id: string
          indicador_ie: string
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          ip_acesso: string | null
          lembrete_antes_vencimento: boolean | null
          lembrete_apos_vencimento: boolean | null
          lembrete_dia_vencimento: boolean | null
          mensagem_aniversario: string | null
          nivel_confianca: string | null
          nome: string
          observacoes: string | null
          observacoes_acesso: string | null
          observacoes_cobranca: string | null
          observacoes_site: string | null
          porta_acesso: string | null
          posvenda_id: string | null
          produtos_pos_vendas: boolean | null
          produtos_pre_vendas: boolean | null
          razao: string | null
          regime_tributario: string | null
          representante_vendedor_id: string | null
          responsavel: string | null
          senha_loja: string | null
          servidor_acesso: string | null
          status_financeiro: string | null
          suframa: string | null
          telefone: string | null
          tipo_loja: string | null
          tipo_pessoa: string | null
          unidades_visiveis: string[] | null
          updated_at: string
          url_acesso: string | null
          vencimento_fixo: boolean | null
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          acesso_site_habilitado?: boolean | null
          asc_field?: string | null
          ativo?: boolean | null
          cargo?: string | null
          categoria?: string | null
          categorias_produto_visiveis?: string[] | null
          chave_acesso?: string | null
          client_operation_id?: string | null
          cod_prm_filial?: string | null
          cod_prm_matriz?: string | null
          codigo_ibge?: string | null
          company_id: string
          coordenadas?: string | null
          cpf_cnpj?: string | null
          created_at?: string
          data_aniversario?: string | null
          data_nascimento?: string | null
          data_qualificacao?: string | null
          dia_vencimento?: number | null
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estoques_visiveis?: string[] | null
          id?: string
          indicador_ie?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          ip_acesso?: string | null
          lembrete_antes_vencimento?: boolean | null
          lembrete_apos_vencimento?: boolean | null
          lembrete_dia_vencimento?: boolean | null
          mensagem_aniversario?: string | null
          nivel_confianca?: string | null
          nome: string
          observacoes?: string | null
          observacoes_acesso?: string | null
          observacoes_cobranca?: string | null
          observacoes_site?: string | null
          porta_acesso?: string | null
          posvenda_id?: string | null
          produtos_pos_vendas?: boolean | null
          produtos_pre_vendas?: boolean | null
          razao?: string | null
          regime_tributario?: string | null
          representante_vendedor_id?: string | null
          responsavel?: string | null
          senha_loja?: string | null
          servidor_acesso?: string | null
          status_financeiro?: string | null
          suframa?: string | null
          telefone?: string | null
          tipo_loja?: string | null
          tipo_pessoa?: string | null
          unidades_visiveis?: string[] | null
          updated_at?: string
          url_acesso?: string | null
          vencimento_fixo?: boolean | null
          vendedor_id?: string | null
        }
        Update: {
          acesso_site_habilitado?: boolean | null
          asc_field?: string | null
          ativo?: boolean | null
          cargo?: string | null
          categoria?: string | null
          categorias_produto_visiveis?: string[] | null
          chave_acesso?: string | null
          client_operation_id?: string | null
          cod_prm_filial?: string | null
          cod_prm_matriz?: string | null
          codigo_ibge?: string | null
          company_id?: string
          coordenadas?: string | null
          cpf_cnpj?: string | null
          created_at?: string
          data_aniversario?: string | null
          data_nascimento?: string | null
          data_qualificacao?: string | null
          dia_vencimento?: number | null
          email?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          estoques_visiveis?: string[] | null
          id?: string
          indicador_ie?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          ip_acesso?: string | null
          lembrete_antes_vencimento?: boolean | null
          lembrete_apos_vencimento?: boolean | null
          lembrete_dia_vencimento?: boolean | null
          mensagem_aniversario?: string | null
          nivel_confianca?: string | null
          nome?: string
          observacoes?: string | null
          observacoes_acesso?: string | null
          observacoes_cobranca?: string | null
          observacoes_site?: string | null
          porta_acesso?: string | null
          posvenda_id?: string | null
          produtos_pos_vendas?: boolean | null
          produtos_pre_vendas?: boolean | null
          razao?: string | null
          regime_tributario?: string | null
          representante_vendedor_id?: string | null
          responsavel?: string | null
          senha_loja?: string | null
          servidor_acesso?: string | null
          status_financeiro?: string | null
          suframa?: string | null
          telefone?: string | null
          tipo_loja?: string | null
          tipo_pessoa?: string | null
          unidades_visiveis?: string[] | null
          updated_at?: string
          url_acesso?: string | null
          vencimento_fixo?: boolean | null
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdv_customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_customers_posvenda_id_fkey"
            columns: ["posvenda_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_customers_representante_vendedor_id_fkey"
            columns: ["representante_vendedor_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_customers_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_deliveries: {
        Row: {
          client_operation_id: string | null
          company_id: string
          created_at: string
          customer_id: string | null
          data_entregue: string | null
          data_prevista: string | null
          despacho_assinatura_url: string | null
          despacho_cpf: string | null
          despacho_data_hora: string | null
          despacho_foto_url: string | null
          despacho_observacao: string | null
          despacho_produto_nome: string | null
          despacho_quantidade: number | null
          despacho_selfie_url: string | null
          driver_id: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_complemento: string | null
          endereco_numero: string | null
          endereco_rua: string
          endereco_uf: string | null
          entrega_assinatura_url: string | null
          entrega_confirmada_em: string | null
          entrega_confirmada_por: string | null
          entrega_data_hora: string | null
          entrega_foto_url: string | null
          entrega_observacao: string | null
          entrega_produto_nome: string | null
          entrega_quantidade: number | null
          entrega_recebedor_cpf: string | null
          entrega_recebedor_nome: string | null
          forma_entrega: string | null
          garantia_fim: string | null
          garantia_inicio: string | null
          garantia_origem: string | null
          garantia_prazo_meses: number | null
          id: string
          latitude: number | null
          longitude: number | null
          observacoes: string | null
          pagamento_confirmado_em: string | null
          pagamento_confirmado_por: string | null
          pesquisa_aprovada_em: string | null
          pesquisa_aprovada_por: string | null
          retirada_cor_veiculo: string | null
          retirada_modelo_veiculo: string | null
          retirada_ordem_criada_em: string | null
          retirada_ordem_criada_por: string | null
          retirada_placa_veiculo: string | null
          retirada_recebedor_cpf: string | null
          retirada_recebedor_nome: string | null
          retirada_recebedor_rg: string | null
          retirada_responsavel_venda: string | null
          retirada_termo_assinado_url: string | null
          retirada_veiculo_cor: string | null
          retirada_veiculo_modelo: string | null
          retirada_veiculo_placa: string | null
          retirado_por: string | null
          saida_confirmada_em: string | null
          saida_confirmada_por: string | null
          sale_id: string
          status: string | null
          taxa_entrega: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_operation_id?: string | null
          company_id: string
          created_at?: string
          customer_id?: string | null
          data_entregue?: string | null
          data_prevista?: string | null
          despacho_assinatura_url?: string | null
          despacho_cpf?: string | null
          despacho_data_hora?: string | null
          despacho_foto_url?: string | null
          despacho_observacao?: string | null
          despacho_produto_nome?: string | null
          despacho_quantidade?: number | null
          despacho_selfie_url?: string | null
          driver_id?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua: string
          endereco_uf?: string | null
          entrega_assinatura_url?: string | null
          entrega_confirmada_em?: string | null
          entrega_confirmada_por?: string | null
          entrega_data_hora?: string | null
          entrega_foto_url?: string | null
          entrega_observacao?: string | null
          entrega_produto_nome?: string | null
          entrega_quantidade?: number | null
          entrega_recebedor_cpf?: string | null
          entrega_recebedor_nome?: string | null
          forma_entrega?: string | null
          garantia_fim?: string | null
          garantia_inicio?: string | null
          garantia_origem?: string | null
          garantia_prazo_meses?: number | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          observacoes?: string | null
          pagamento_confirmado_em?: string | null
          pagamento_confirmado_por?: string | null
          pesquisa_aprovada_em?: string | null
          pesquisa_aprovada_por?: string | null
          retirada_cor_veiculo?: string | null
          retirada_modelo_veiculo?: string | null
          retirada_ordem_criada_em?: string | null
          retirada_ordem_criada_por?: string | null
          retirada_placa_veiculo?: string | null
          retirada_recebedor_cpf?: string | null
          retirada_recebedor_nome?: string | null
          retirada_recebedor_rg?: string | null
          retirada_responsavel_venda?: string | null
          retirada_termo_assinado_url?: string | null
          retirada_veiculo_cor?: string | null
          retirada_veiculo_modelo?: string | null
          retirada_veiculo_placa?: string | null
          retirado_por?: string | null
          saida_confirmada_em?: string | null
          saida_confirmada_por?: string | null
          sale_id: string
          status?: string | null
          taxa_entrega?: number | null
          updated_at?: string
        }
        Update: {
          client_operation_id?: string | null
          company_id?: string
          created_at?: string
          customer_id?: string | null
          data_entregue?: string | null
          data_prevista?: string | null
          despacho_assinatura_url?: string | null
          despacho_cpf?: string | null
          despacho_data_hora?: string | null
          despacho_foto_url?: string | null
          despacho_observacao?: string | null
          despacho_produto_nome?: string | null
          despacho_quantidade?: number | null
          despacho_selfie_url?: string | null
          driver_id?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_rua?: string
          endereco_uf?: string | null
          entrega_assinatura_url?: string | null
          entrega_confirmada_em?: string | null
          entrega_confirmada_por?: string | null
          entrega_data_hora?: string | null
          entrega_foto_url?: string | null
          entrega_observacao?: string | null
          entrega_produto_nome?: string | null
          entrega_quantidade?: number | null
          entrega_recebedor_cpf?: string | null
          entrega_recebedor_nome?: string | null
          forma_entrega?: string | null
          garantia_fim?: string | null
          garantia_inicio?: string | null
          garantia_origem?: string | null
          garantia_prazo_meses?: number | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          observacoes?: string | null
          pagamento_confirmado_em?: string | null
          pagamento_confirmado_por?: string | null
          pesquisa_aprovada_em?: string | null
          pesquisa_aprovada_por?: string | null
          retirada_cor_veiculo?: string | null
          retirada_modelo_veiculo?: string | null
          retirada_ordem_criada_em?: string | null
          retirada_ordem_criada_por?: string | null
          retirada_placa_veiculo?: string | null
          retirada_recebedor_cpf?: string | null
          retirada_recebedor_nome?: string | null
          retirada_recebedor_rg?: string | null
          retirada_responsavel_venda?: string | null
          retirada_termo_assinado_url?: string | null
          retirada_veiculo_cor?: string | null
          retirada_veiculo_modelo?: string | null
          retirada_veiculo_placa?: string | null
          retirado_por?: string | null
          saida_confirmada_em?: string | null
          saida_confirmada_por?: string | null
          sale_id?: string
          status?: string | null
          taxa_entrega?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_deliveries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_deliveries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_deliveries_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "pdv_delivery_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdv_deliveries_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_delivery_drivers: {
        Row: {
          ativo: boolean | null
          company_id: string
          created_at: string
          id: string
          nome: string
          telefone: string | null
          updated_at: string
          veiculo_placa: string | null
          veiculo_tipo: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          company_id: string
          created_at?: string
          id?: string
          nome: string
          telefone?: string | null
          updated_at?: string
          veiculo_placa?: string | null
          veiculo_tipo?: string | null
        }
        Update: {
          ativo?: boolean | null
          company_id?: string
          created_at?: string
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
          veiculo_placa?: string | null
          veiculo_tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdv_delivery_drivers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_delivery_history: {
        Row: {
          created_at: string
          created_by: string | null
          delivery_id: string
          id: string
          observacao: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delivery_id: string
          id?: string
          observacao?: string | null
          status: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delivery_id?: string
          id?: string
          observacao?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdv_delivery_history_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "pdv_deliveries"
            referencedColumns: ["id"]
          },
        ]
      }
      pdv_sync_conflicts: {
        Row: {
          branch_id: string | null
          client_operation_id: string | null
          company_id: string
          created_at: string
          details: string | null
          device_id: string | null
          id: string
          operation_type: string
          payload: NonNullable<Json>
          reason: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          client_operation_id?: string | null
          company_id: string
          created_at?: string
          details?: string | null
          device_id?: string | null
          id?: string
          operation_type: string
          payload?: NonNullable<Json>
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          client_operation_id?: string | null
          company_id?: string
          created_at?: string
          details?: string | null
          device_id?: string | null
          id?: string
          operation_type?: string
          payload?: NonNullable<Json>
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      pendency_payment_plans: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          monthly_amount: number | null
          notes: string | null
          pendency_id: string
          priority: number | null
          status: string
          strategy: string
          target_date: string
          total_installments: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          monthly_amount?: number | null
          notes?: string | null
          pendency_id: string
          priority?: number | null
          status?: string
          strategy: string
          target_date: string
          total_installments?: number | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          monthly_amount?: number | null
          notes?: string | null
          pendency_id?: string
          priority?: number | null
          status?: string
          strategy?: string
          target_date?: string
          total_installments?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pendency_payment_plans_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pendency_payment_plans_pendency_id_fkey"
            columns: ["pendency_id"]
            isOneToOne: true
            referencedRelation: "fiscal_pendencies"
            referencedColumns: ["id"]
          },
        ]
      }
      process_accesses: {
        Row: {
          access_type: string
          created_at: string | null
          id: string
          login_encrypted: string | null
          notes: string | null
          password_encrypted: string | null
          portal_url: string | null
          process_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          access_type: string
          created_at?: string | null
          id?: string
          login_encrypted?: string | null
          notes?: string | null
          password_encrypted?: string | null
          portal_url?: string | null
          process_id: string
          updated_at?: string | null
        }
        Update: {
          access_type?: string
          created_at?: string | null
          id?: string
          login_encrypted?: string | null
          notes?: string | null
          password_encrypted?: string | null
          portal_url?: string | null
          process_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "process_accesses_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "company_processes"
            referencedColumns: ["id"]
          },
        ]
      }
      process_documents: {
        Row: {
          created_at: string
          document_id: string | null
          id: string
          nome: string
          obrigatorio: boolean | null
          observacao: string | null
          process_id: string
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id?: string | null
          id?: string
          nome: string
          obrigatorio?: boolean | null
          observacao?: string | null
          process_id: string
          status?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_id?: string | null
          id?: string
          nome?: string
          obrigatorio?: boolean | null
          observacao?: string | null
          process_id?: string
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_documents_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "company_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "process_documents_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "company_processes"
            referencedColumns: ["id"]
          },
        ]
      }
      process_history: {
        Row: {
          created_at: string
          created_by: string | null
          descricao: string
          id: string
          process_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          descricao: string
          id?: string
          process_id: string
          tipo: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          descricao?: string
          id?: string
          process_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_history_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "company_processes"
            referencedColumns: ["id"]
          },
        ]
      }
      process_notes: {
        Row: {
          conteudo: string | null
          created_at: string
          created_by: string | null
          id: string
          process_id: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conteudo?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          process_id: string
          titulo: string
          updated_at?: string
        }
        Update: {
          conteudo?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          process_id?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_notes_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "company_processes"
            referencedColumns: ["id"]
          },
        ]
      }
      process_steps: {
        Row: {
          concluido: boolean | null
          concluido_em: string | null
          concluido_por: string | null
          created_at: string
          descricao: string | null
          id: string
          observacao: string | null
          ordem: number
          prazo: string | null
          process_id: string
          status: string | null
          template_step_id: string | null
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          concluido?: boolean | null
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          observacao?: string | null
          ordem?: number
          prazo?: string | null
          process_id: string
          status?: string | null
          template_step_id?: string | null
          titulo: string
          updated_at?: string
        }
        Update: {
          concluido?: boolean | null
          concluido_em?: string | null
          concluido_por?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          observacao?: string | null
          ordem?: number
          prazo?: string | null
          process_id?: string
          status?: string | null
          template_step_id?: string | null
          titulo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_steps_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "company_processes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "process_steps_template_step_id_fkey"
            columns: ["template_step_id"]
            isOneToOne: false
            referencedRelation: "process_template_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      process_template_documents: {
        Row: {
          created_at: string | null
          description: string | null
          document_name: string
          id: string
          is_mandatory: boolean | null
          template_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          document_name: string
          id?: string
          is_mandatory?: boolean | null
          template_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          document_name?: string
          id?: string
          is_mandatory?: boolean | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_template_documents_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "process_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      process_template_steps: {
        Row: {
          access_type: string | null
          created_at: string | null
          description: string | null
          document_type: string | null
          estimated_days: number | null
          id: string
          name: string
          order_index: number
          requires_access_save: boolean | null
          requires_document: boolean | null
          template_id: string
        }
        ComputedFields: never
        Insert: {
          access_type?: string | null
          created_at?: string | null
          description?: string | null
          document_type?: string | null
          estimated_days?: number | null
          id?: string
          name: string
          order_index?: number
          requires_access_save?: boolean | null
          requires_document?: boolean | null
          template_id: string
        }
        Update: {
          access_type?: string | null
          created_at?: string | null
          description?: string | null
          document_type?: string | null
          estimated_days?: number | null
          id?: string
          name?: string
          order_index?: number
          requires_access_save?: boolean | null
          requires_document?: boolean | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "process_template_steps_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "process_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      process_templates: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          process_type: string
          subtype: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          process_type: string
          subtype?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          process_type?: string
          subtype?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          color: string | null
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_colors: {
        Row: {
          company_id: string
          created_at: string
          hex_code: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          hex_code?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          hex_code?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_colors_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_damage_comments: {
        Row: {
          comment: string
          company_id: string
          created_at: string
          damage_id: string
          id: string
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          comment: string
          company_id: string
          created_at?: string
          damage_id: string
          id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          comment?: string
          company_id?: string
          created_at?: string
          damage_id?: string
          id?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_damage_comments_damage_id_fkey"
            columns: ["damage_id"]
            isOneToOne: false
            referencedRelation: "product_damages"
            referencedColumns: ["id"]
          },
        ]
      }
      product_damage_history: {
        Row: {
          action: string
          company_id: string
          created_at: string
          damage_id: string
          field: string | null
          id: string
          new_value: string | null
          old_value: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          company_id: string
          created_at?: string
          damage_id: string
          field?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          damage_id?: string
          field?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_damage_history_damage_id_fkey"
            columns: ["damage_id"]
            isOneToOne: false
            referencedRelation: "product_damages"
            referencedColumns: ["id"]
          },
        ]
      }
      product_damages: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          descricao: string | null
          documentos: NonNullable<Json>
          fotos: string[] | null
          id: string
          motivo: string
          observacoes: string | null
          product_id: string | null
          quantidade: number
          responsaveis: string[] | null
          serial_number_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          documentos?: NonNullable<Json>
          fotos?: string[] | null
          id?: string
          motivo: string
          observacoes?: string | null
          product_id?: string | null
          quantidade?: number
          responsaveis?: string[] | null
          serial_number_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          documentos?: NonNullable<Json>
          fotos?: string[] | null
          id?: string
          motivo?: string
          observacoes?: string | null
          product_id?: string | null
          quantidade?: number
          responsaveis?: string[] | null
          serial_number_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_damages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_damages_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_damages_serial_number_id_fkey"
            columns: ["serial_number_id"]
            isOneToOne: false
            referencedRelation: "product_serial_numbers"
            referencedColumns: ["id"]
          },
        ]
      }
      product_ibpt_data: {
        Row: {
          chave: string | null
          company_id: string
          created_at: string
          descricao: string | null
          estadual_percent: number
          ex_code: string | null
          federal_percent_aplicado: number
          fonte: string | null
          id: string
          importado_percent: number
          municipal_percent: number
          nacional_percent: number
          ncm: string | null
          origem_aplicada: string | null
          origem_codigo: number | null
          product_id: string
          tipo: string | null
          total_percent: number
          uf: string | null
          ultima_consulta_at: string
          updated_at: string
          valor_aproximado: number
          valor_estadual: number
          valor_federal: number
          valor_municipal: number
          valor_unitario: number
          versao: string | null
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          chave?: string | null
          company_id: string
          created_at?: string
          descricao?: string | null
          estadual_percent?: number
          ex_code?: string | null
          federal_percent_aplicado?: number
          fonte?: string | null
          id?: string
          importado_percent?: number
          municipal_percent?: number
          nacional_percent?: number
          ncm?: string | null
          origem_aplicada?: string | null
          origem_codigo?: number | null
          product_id: string
          tipo?: string | null
          total_percent?: number
          uf?: string | null
          ultima_consulta_at?: string
          updated_at?: string
          valor_aproximado?: number
          valor_estadual?: number
          valor_federal?: number
          valor_municipal?: number
          valor_unitario?: number
          versao?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          chave?: string | null
          company_id?: string
          created_at?: string
          descricao?: string | null
          estadual_percent?: number
          ex_code?: string | null
          federal_percent_aplicado?: number
          fonte?: string | null
          id?: string
          importado_percent?: number
          municipal_percent?: number
          nacional_percent?: number
          ncm?: string | null
          origem_aplicada?: string | null
          origem_codigo?: number | null
          product_id?: string
          tipo?: string | null
          total_percent?: number
          uf?: string | null
          ultima_consulta_at?: string
          updated_at?: string
          valor_aproximado?: number
          valor_estadual?: number
          valor_federal?: number
          valor_municipal?: number
          valor_unitario?: number
          versao?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_ibpt_data_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_ibpt_data_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_ibpt_query_history: {
        Row: {
          chave: string | null
          company_id: string
          created_at: string
          erro_mensagem: string | null
          estadual_percent: number | null
          ex_code: string | null
          fonte: string | null
          id: string
          importado_percent: number | null
          municipal_percent: number | null
          nacional_percent: number | null
          ncm: string | null
          origem_aplicada: string | null
          origem_codigo: number | null
          product_id: string | null
          request_payload: Json | null
          response_payload: Json | null
          resultado: string | null
          sucesso: boolean
          total_percent: number | null
          uf: string | null
          user_id: string | null
          valor_aproximado: number | null
          valor_unitario: number | null
          versao: string | null
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          chave?: string | null
          company_id: string
          created_at?: string
          erro_mensagem?: string | null
          estadual_percent?: number | null
          ex_code?: string | null
          fonte?: string | null
          id?: string
          importado_percent?: number | null
          municipal_percent?: number | null
          nacional_percent?: number | null
          ncm?: string | null
          origem_aplicada?: string | null
          origem_codigo?: number | null
          product_id?: string | null
          request_payload?: Json | null
          response_payload?: Json | null
          resultado?: string | null
          sucesso?: boolean
          total_percent?: number | null
          uf?: string | null
          user_id?: string | null
          valor_aproximado?: number | null
          valor_unitario?: number | null
          versao?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          chave?: string | null
          company_id?: string
          created_at?: string
          erro_mensagem?: string | null
          estadual_percent?: number | null
          ex_code?: string | null
          fonte?: string | null
          id?: string
          importado_percent?: number | null
          municipal_percent?: number | null
          nacional_percent?: number | null
          ncm?: string | null
          origem_aplicada?: string | null
          origem_codigo?: number | null
          product_id?: string | null
          request_payload?: Json | null
          response_payload?: Json | null
          resultado?: string | null
          sucesso?: boolean
          total_percent?: number | null
          uf?: string | null
          user_id?: string | null
          valor_aproximado?: number | null
          valor_unitario?: number | null
          versao?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_ibpt_query_history_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_ibpt_query_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          company_id: string
          created_at: string
          id: string
          image_url: string
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          image_url: string
          product_id: string
          sort_order?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          image_url?: string
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_images_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_internal_uses: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          descricao: string | null
          documentos: NonNullable<Json>
          fotos: string[] | null
          id: string
          motivo: string
          observacoes: string | null
          product_id: string | null
          quantidade: number
          responsaveis: string[] | null
          serial_number_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          documentos?: NonNullable<Json>
          fotos?: string[] | null
          id?: string
          motivo: string
          observacoes?: string | null
          product_id?: string | null
          quantidade?: number
          responsaveis?: string[] | null
          serial_number_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          documentos?: NonNullable<Json>
          fotos?: string[] | null
          id?: string
          motivo?: string
          observacoes?: string | null
          product_id?: string | null
          quantidade?: number
          responsaveis?: string[] | null
          serial_number_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_kit_items: {
        Row: {
          component_name: string | null
          component_sku: string | null
          component_unit: string | null
          created_at: string
          deduct_stock: boolean
          id: string
          kit_id: string
          product_id: string | null
          quantity: number
        }
        ComputedFields: never
        Insert: {
          component_name?: string | null
          component_sku?: string | null
          component_unit?: string | null
          created_at?: string
          deduct_stock?: boolean
          id?: string
          kit_id: string
          product_id?: string | null
          quantity?: number
        }
        Update: {
          component_name?: string | null
          component_sku?: string | null
          component_unit?: string | null
          created_at?: string
          deduct_stock?: boolean
          id?: string
          kit_id?: string
          product_id?: string | null
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_kit_items_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "product_kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_kit_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_kits: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          description: string | null
          fixed_discount_percentage: number
          id: string
          image_url: string | null
          name: string
          price: number
          price_bronze: number | null
          price_ouro: number | null
          price_prata: number | null
          sku: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          description?: string | null
          fixed_discount_percentage?: number
          id?: string
          image_url?: string | null
          name: string
          price?: number
          price_bronze?: number | null
          price_ouro?: number | null
          price_prata?: number | null
          sku?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          description?: string | null
          fixed_discount_percentage?: number
          id?: string
          image_url?: string | null
          name?: string
          price?: number
          price_bronze?: number | null
          price_ouro?: number | null
          price_prata?: number | null
          sku?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_kits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_model_compatibility: {
        Row: {
          created_at: string
          id: string
          model_id: string
          notes: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_id: string
          notes?: string | null
          product_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model_id?: string
          notes?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_model_compatibility_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "product_models"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_model_compatibility_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_models: {
        Row: {
          category: string | null
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_models_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      product_serial_numbers: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          product_id: string
          serial_number: string
          status: string
          updated_at: string
          warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          product_id: string
          serial_number: string
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          product_id?: string
          serial_number?: string
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_serial_numbers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_serial_numbers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_serial_numbers_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean | null
          aliquota_cbs: number | null
          aliquota_cofins: number | null
          aliquota_ibs: number | null
          aliquota_icms: number | null
          aliquota_icms_st: number | null
          aliquota_ipi: number | null
          aliquota_pis: number | null
          altura_cm: number | null
          barcode: string | null
          bloco_prateleira: string | null
          category_id: string | null
          cest: string | null
          cfop: string | null
          codigo_beneficio_fiscal: string | null
          codigo_fiscal: string | null
          cofins_bc_modalidade: number | null
          color_id: string | null
          company_id: string
          corredor: string | null
          cost: number | null
          created_at: string
          cst_cbs: string | null
          cst_cofins: string | null
          cst_ibs: string | null
          cst_icms: string | null
          cst_icms_st: string | null
          cst_pis: string | null
          description: string | null
          fixed_discount_percentage: number | null
          food_categoria_id: string | null
          food_destaque: boolean | null
          food_visivel: boolean | null
          gtin: string | null
          id: string
          image_url: string | null
          is_service: boolean | null
          lado: string | null
          largura_cm: number | null
          min_stock: number | null
          modalidade_bc_icms: number | null
          modalidade_bc_icms_st: number | null
          mva_icms_st: number | null
          name: string
          ncm: string | null
          nivel_prateleira: string | null
          nome_fiscal: string | null
          observacoes: string | null
          origem: number | null
          percentual_fcp: number | null
          percentual_fcp_st: number | null
          peso_bruto: number | null
          peso_kg: number | null
          peso_liquido: number | null
          pis_bc_modalidade: number | null
          prateleira: string | null
          price: number
          price_bronze: number | null
          price_ouro: number | null
          price_prata: number | null
          profundidade_cm: number | null
          protocolo_final: string | null
          protocolo_inicial: string | null
          reducao_bc_icms: number | null
          reducao_bc_icms_st: number | null
          reserved_quantity: number
          service_catalog_id: string | null
          sku: string | null
          stock_quantity: number | null
          tipo_base_icms: string
          tipo_item: string
          unit: string | null
          updated_at: string
          warehouse_id: string | null
          zona: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          aliquota_cbs?: number | null
          aliquota_cofins?: number | null
          aliquota_ibs?: number | null
          aliquota_icms?: number | null
          aliquota_icms_st?: number | null
          aliquota_ipi?: number | null
          aliquota_pis?: number | null
          altura_cm?: number | null
          barcode?: string | null
          bloco_prateleira?: string | null
          category_id?: string | null
          cest?: string | null
          cfop?: string | null
          codigo_beneficio_fiscal?: string | null
          codigo_fiscal?: string | null
          cofins_bc_modalidade?: number | null
          color_id?: string | null
          company_id: string
          corredor?: string | null
          cost?: number | null
          created_at?: string
          cst_cbs?: string | null
          cst_cofins?: string | null
          cst_ibs?: string | null
          cst_icms?: string | null
          cst_icms_st?: string | null
          cst_pis?: string | null
          description?: string | null
          fixed_discount_percentage?: number | null
          food_categoria_id?: string | null
          food_destaque?: boolean | null
          food_visivel?: boolean | null
          gtin?: string | null
          id?: string
          image_url?: string | null
          is_service?: boolean | null
          lado?: string | null
          largura_cm?: number | null
          min_stock?: number | null
          modalidade_bc_icms?: number | null
          modalidade_bc_icms_st?: number | null
          mva_icms_st?: number | null
          name: string
          ncm?: string | null
          nivel_prateleira?: string | null
          nome_fiscal?: string | null
          observacoes?: string | null
          origem?: number | null
          percentual_fcp?: number | null
          percentual_fcp_st?: number | null
          peso_bruto?: number | null
          peso_kg?: number | null
          peso_liquido?: number | null
          pis_bc_modalidade?: number | null
          prateleira?: string | null
          price?: number
          price_bronze?: number | null
          price_ouro?: number | null
          price_prata?: number | null
          profundidade_cm?: number | null
          protocolo_final?: string | null
          protocolo_inicial?: string | null
          reducao_bc_icms?: number | null
          reducao_bc_icms_st?: number | null
          reserved_quantity?: number
          service_catalog_id?: string | null
          sku?: string | null
          stock_quantity?: number | null
          tipo_base_icms?: string
          tipo_item?: string
          unit?: string | null
          updated_at?: string
          warehouse_id?: string | null
          zona?: string | null
        }
        Update: {
          active?: boolean | null
          aliquota_cbs?: number | null
          aliquota_cofins?: number | null
          aliquota_ibs?: number | null
          aliquota_icms?: number | null
          aliquota_icms_st?: number | null
          aliquota_ipi?: number | null
          aliquota_pis?: number | null
          altura_cm?: number | null
          barcode?: string | null
          bloco_prateleira?: string | null
          category_id?: string | null
          cest?: string | null
          cfop?: string | null
          codigo_beneficio_fiscal?: string | null
          codigo_fiscal?: string | null
          cofins_bc_modalidade?: number | null
          color_id?: string | null
          company_id?: string
          corredor?: string | null
          cost?: number | null
          created_at?: string
          cst_cbs?: string | null
          cst_cofins?: string | null
          cst_ibs?: string | null
          cst_icms?: string | null
          cst_icms_st?: string | null
          cst_pis?: string | null
          description?: string | null
          fixed_discount_percentage?: number | null
          food_categoria_id?: string | null
          food_destaque?: boolean | null
          food_visivel?: boolean | null
          gtin?: string | null
          id?: string
          image_url?: string | null
          is_service?: boolean | null
          lado?: string | null
          largura_cm?: number | null
          min_stock?: number | null
          modalidade_bc_icms?: number | null
          modalidade_bc_icms_st?: number | null
          mva_icms_st?: number | null
          name?: string
          ncm?: string | null
          nivel_prateleira?: string | null
          nome_fiscal?: string | null
          observacoes?: string | null
          origem?: number | null
          percentual_fcp?: number | null
          percentual_fcp_st?: number | null
          peso_bruto?: number | null
          peso_kg?: number | null
          peso_liquido?: number | null
          pis_bc_modalidade?: number | null
          prateleira?: string | null
          price?: number
          price_bronze?: number | null
          price_ouro?: number | null
          price_prata?: number | null
          profundidade_cm?: number | null
          protocolo_final?: string | null
          protocolo_inicial?: string | null
          reducao_bc_icms?: number | null
          reducao_bc_icms_st?: number | null
          reserved_quantity?: number
          service_catalog_id?: string | null
          sku?: string | null
          stock_quantity?: number | null
          tipo_base_icms?: string
          tipo_item?: string
          unit?: string | null
          updated_at?: string
          warehouse_id?: string | null
          zona?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "product_colors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_food_categoria_id_fkey"
            columns: ["food_categoria_id"]
            isOneToOne: false
            referencedRelation: "food_categorias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          departamento: Database["public"]["Enums"]["department_type"] | null
          display_name: string | null
          email: string
          full_name: string | null
          id: string
          idioma: string
          modulos_habilitados: string[] | null
          must_change_password: boolean
          tenant_id: string | null
          updated_at: string
          user_type: Database["public"]["Enums"]["user_type"]
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          departamento?: Database["public"]["Enums"]["department_type"] | null
          display_name?: string | null
          email: string
          full_name?: string | null
          id: string
          idioma?: string
          modulos_habilitados?: string[] | null
          must_change_password?: boolean
          tenant_id?: string | null
          updated_at?: string
          user_type?: Database["public"]["Enums"]["user_type"]
        }
        Update: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          departamento?: Database["public"]["Enums"]["department_type"] | null
          display_name?: string | null
          email?: string
          full_name?: string | null
          id?: string
          idioma?: string
          modulos_habilitados?: string[] | null
          must_change_password?: boolean
          tenant_id?: string | null
          updated_at?: string
          user_type?: Database["public"]["Enums"]["user_type"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_classification_memory: {
        Row: {
          chave: string
          company_id: string
          cost_center_id: string | null
          created_at: string
          destino: string | null
          finalidade: string | null
          financial_category_id: string | null
          id: string
          product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          company_id: string
          cost_center_id?: string | null
          created_at?: string
          destino?: string | null
          finalidade?: string | null
          financial_category_id?: string | null
          id?: string
          product_id?: string | null
          updated_at?: string
        }
        Update: {
          chave?: string
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          destino?: string | null
          finalidade?: string | null
          financial_category_id?: string | null
          id?: string
          product_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_classification_memory_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_classification_memory_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_classification_memory_financial_category_id_fkey"
            columns: ["financial_category_id"]
            isOneToOne: false
            referencedRelation: "purchase_financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_classification_memory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_financial_categories: {
        Row: {
          ativo: boolean
          company_id: string | null
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string | null
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_financial_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_item_classification_history: {
        Row: {
          changed_by: string | null
          cost_center_anterior: string | null
          cost_center_novo: string | null
          created_at: string
          destino_anterior: string | null
          destino_novo: string | null
          estorno_realizado: boolean
          finalidade_anterior: string | null
          finalidade_nova: string | null
          financial_category_anterior: string | null
          financial_category_nova: string | null
          id: string
          justificativa: string | null
          purchase_item_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          cost_center_anterior?: string | null
          cost_center_novo?: string | null
          created_at?: string
          destino_anterior?: string | null
          destino_novo?: string | null
          estorno_realizado?: boolean
          finalidade_anterior?: string | null
          finalidade_nova?: string | null
          financial_category_anterior?: string | null
          financial_category_nova?: string | null
          id?: string
          justificativa?: string | null
          purchase_item_id: string
        }
        Update: {
          changed_by?: string | null
          cost_center_anterior?: string | null
          cost_center_novo?: string | null
          created_at?: string
          destino_anterior?: string | null
          destino_novo?: string | null
          estorno_realizado?: boolean
          finalidade_anterior?: string | null
          finalidade_nova?: string | null
          financial_category_anterior?: string | null
          financial_category_nova?: string | null
          id?: string
          justificativa?: string | null
          purchase_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_item_classification_history_purchase_item_id_fkey"
            columns: ["purchase_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_items"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_item_cost_allocations: {
        Row: {
          cost_center_id: string
          created_at: string
          id: string
          percentual: number
          purchase_item_id: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          cost_center_id: string
          created_at?: string
          id?: string
          percentual?: number
          purchase_item_id: string
          valor?: number
        }
        Update: {
          cost_center_id?: string
          created_at?: string
          id?: string
          percentual?: number
          purchase_item_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_item_cost_allocations_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_item_cost_allocations_purchase_item_id_fkey"
            columns: ["purchase_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_items"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_items: {
        Row: {
          cest: string | null
          cfop: string | null
          cost_center_id: string | null
          created_at: string
          destino: string | null
          finalidade: string | null
          financial_category_id: string | null
          icms_aliquota: number | null
          icms_valor: number | null
          id: string
          ncm: string | null
          observacoes: string | null
          product_id: string | null
          product_name: string
          purchase_id: string
          quantity: number
          received_quantity: number
          sku: string | null
          total: number
          unit: string
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          cest?: string | null
          cfop?: string | null
          cost_center_id?: string | null
          created_at?: string
          destino?: string | null
          finalidade?: string | null
          financial_category_id?: string | null
          icms_aliquota?: number | null
          icms_valor?: number | null
          id?: string
          ncm?: string | null
          observacoes?: string | null
          product_id?: string | null
          product_name: string
          purchase_id: string
          quantity: number
          received_quantity?: number
          sku?: string | null
          total: number
          unit?: string
          unit_cost: number
        }
        Update: {
          cest?: string | null
          cfop?: string | null
          cost_center_id?: string | null
          created_at?: string
          destino?: string | null
          finalidade?: string | null
          financial_category_id?: string | null
          icms_aliquota?: number | null
          icms_valor?: number | null
          id?: string
          ncm?: string | null
          observacoes?: string | null
          product_id?: string | null
          product_name?: string
          purchase_id?: string
          quantity?: number
          received_quantity?: number
          sku?: string | null
          total?: number
          unit?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_items_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_items_financial_category_id_fkey"
            columns: ["financial_category_id"]
            isOneToOne: false
            referencedRelation: "purchase_financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_items_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_receiving: {
        Row: {
          avaria_descricao: string | null
          avaria_fotos: string[] | null
          client_operation_id: string | null
          company_id: string
          condicao: string
          created_at: string
          data_confirmacao_estoque: string | null
          data_recebimento: string
          estoque_confirmado: boolean
          fornecedor: string | null
          id: string
          product_id: string | null
          purchase_id: string
          purchase_item_id: string | null
          quantidade_recebida: number
          recebido_por: string | null
          serial_numbers: string[]
          transportadora: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avaria_descricao?: string | null
          avaria_fotos?: string[] | null
          client_operation_id?: string | null
          company_id: string
          condicao?: string
          created_at?: string
          data_confirmacao_estoque?: string | null
          data_recebimento?: string
          estoque_confirmado?: boolean
          fornecedor?: string | null
          id?: string
          product_id?: string | null
          purchase_id: string
          purchase_item_id?: string | null
          quantidade_recebida?: number
          recebido_por?: string | null
          serial_numbers?: string[]
          transportadora?: string | null
          updated_at?: string
        }
        Update: {
          avaria_descricao?: string | null
          avaria_fotos?: string[] | null
          client_operation_id?: string | null
          company_id?: string
          condicao?: string
          created_at?: string
          data_confirmacao_estoque?: string | null
          data_recebimento?: string
          estoque_confirmado?: boolean
          fornecedor?: string | null
          id?: string
          product_id?: string | null
          purchase_id?: string
          purchase_item_id?: string | null
          quantidade_recebida?: number
          recebido_por?: string | null
          serial_numbers?: string[]
          transportadora?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_receiving_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receiving_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receiving_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receiving_purchase_item_id_fkey"
            columns: ["purchase_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_items"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          observacao: string | null
          purchase_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          purchase_id: string
          status: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          observacao?: string | null
          purchase_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_status_history_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          bl_date: string | null
          bl_number: string | null
          company_id: string
          created_at: string
          custo_real: number | null
          data_pedido: string | null
          data_recebimento: string | null
          desconto: number | null
          forma_pagamento: string | null
          fornecedor_pais: string | null
          icms_aliquota: number | null
          icms_valor: number | null
          id: string
          informacoes_complementares: string | null
          invoice_number: string | null
          nota_url: string | null
          nota_xml_url: string | null
          notes: string | null
          numero_parcelas: number | null
          observacao_financeira: string | null
          observacao_importacao: string | null
          packing_list_number: string | null
          packing_list_peso_bruto: string | null
          packing_list_volumes: string | null
          previsao_chegada: string | null
          purchased_by: string | null
          status: string
          supplier_name: string | null
          tipo: string
          total: number
          transportadora: string | null
          updated_at: string
          valor_frete: number | null
        }
        ComputedFields: never
        Insert: {
          bl_date?: string | null
          bl_number?: string | null
          company_id: string
          created_at?: string
          custo_real?: number | null
          data_pedido?: string | null
          data_recebimento?: string | null
          desconto?: number | null
          forma_pagamento?: string | null
          fornecedor_pais?: string | null
          icms_aliquota?: number | null
          icms_valor?: number | null
          id?: string
          informacoes_complementares?: string | null
          invoice_number?: string | null
          nota_url?: string | null
          nota_xml_url?: string | null
          notes?: string | null
          numero_parcelas?: number | null
          observacao_financeira?: string | null
          observacao_importacao?: string | null
          packing_list_number?: string | null
          packing_list_peso_bruto?: string | null
          packing_list_volumes?: string | null
          previsao_chegada?: string | null
          purchased_by?: string | null
          status?: string
          supplier_name?: string | null
          tipo?: string
          total?: number
          transportadora?: string | null
          updated_at?: string
          valor_frete?: number | null
        }
        Update: {
          bl_date?: string | null
          bl_number?: string | null
          company_id?: string
          created_at?: string
          custo_real?: number | null
          data_pedido?: string | null
          data_recebimento?: string | null
          desconto?: number | null
          forma_pagamento?: string | null
          fornecedor_pais?: string | null
          icms_aliquota?: number | null
          icms_valor?: number | null
          id?: string
          informacoes_complementares?: string | null
          invoice_number?: string | null
          nota_url?: string | null
          nota_xml_url?: string | null
          notes?: string | null
          numero_parcelas?: number | null
          observacao_financeira?: string | null
          observacao_importacao?: string | null
          packing_list_number?: string | null
          packing_list_peso_bruto?: string | null
          packing_list_volumes?: string | null
          previsao_chegada?: string | null
          purchased_by?: string | null
          status?: string
          supplier_name?: string | null
          tipo?: string
          total?: number
          transportadora?: string | null
          updated_at?: string
          valor_frete?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "purchases_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          company_id: string | null
          created_at: string
          device_info: string | null
          endpoint: string
          id: string
          p256dh_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_key: string
          company_id?: string | null
          created_at?: string
          device_info?: string | null
          endpoint: string
          id?: string
          p256dh_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth_key?: string
          company_id?: string | null
          created_at?: string
          device_info?: string | null
          endpoint?: string
          id?: string
          p256dh_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_history: {
        Row: {
          action: string
          created_at: string
          field: string | null
          id: string
          new_value: string | null
          old_value: string | null
          quote_id: string
          reason: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          field?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          quote_id: string
          reason?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          field?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          quote_id?: string
          reason?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_history_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_items: {
        Row: {
          cost: number | null
          created_at: string
          description: string | null
          discount: number
          id: string
          ncm: string | null
          notes: string | null
          original_price: number | null
          position: number
          product_code: string | null
          product_id: string | null
          product_name: string
          quantity: number
          quote_id: string
          serial_numbers: string[] | null
          service_catalog_id: string | null
          sku: string | null
          source_available_qty: number | null
          source_branch_name: string | null
          source_company_id: string | null
          source_company_name: string | null
          source_location: string | null
          source_warehouse_id: string | null
          source_warehouse_name: string | null
          total: number
          unit: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cost?: number | null
          created_at?: string
          description?: string | null
          discount?: number
          id?: string
          ncm?: string | null
          notes?: string | null
          original_price?: number | null
          position?: number
          product_code?: string | null
          product_id?: string | null
          product_name: string
          quantity?: number
          quote_id: string
          serial_numbers?: string[] | null
          service_catalog_id?: string | null
          sku?: string | null
          source_available_qty?: number | null
          source_branch_name?: string | null
          source_company_id?: string | null
          source_company_name?: string | null
          source_location?: string | null
          source_warehouse_id?: string | null
          source_warehouse_name?: string | null
          total?: number
          unit?: string | null
          unit_price?: number
        }
        Update: {
          cost?: number | null
          created_at?: string
          description?: string | null
          discount?: number
          id?: string
          ncm?: string | null
          notes?: string | null
          original_price?: number | null
          position?: number
          product_code?: string | null
          product_id?: string | null
          product_name?: string
          quantity?: number
          quote_id?: string
          serial_numbers?: string[] | null
          service_catalog_id?: string | null
          sku?: string | null
          source_available_qty?: number | null
          source_branch_name?: string | null
          source_company_id?: string | null
          source_company_name?: string | null
          source_location?: string | null
          source_warehouse_id?: string | null
          source_warehouse_name?: string | null
          total?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_items_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_pdf_settings: {
        Row: {
          bank_data: string | null
          commercial_terms: string | null
          company_id: string
          created_at: string
          default_notes: string | null
          default_validity_days: number
          footer_text: string | null
          id: string
          logo_url: string | null
          primary_color: string | null
          show_bank_data: boolean
          show_signature: boolean
          show_stock_origin: boolean
          template: string
          updated_at: string
          warranty_text: string | null
        }
        ComputedFields: never
        Insert: {
          bank_data?: string | null
          commercial_terms?: string | null
          company_id: string
          created_at?: string
          default_notes?: string | null
          default_validity_days?: number
          footer_text?: string | null
          id?: string
          logo_url?: string | null
          primary_color?: string | null
          show_bank_data?: boolean
          show_signature?: boolean
          show_stock_origin?: boolean
          template?: string
          updated_at?: string
          warranty_text?: string | null
        }
        Update: {
          bank_data?: string | null
          commercial_terms?: string | null
          company_id?: string
          created_at?: string
          default_notes?: string | null
          default_validity_days?: number
          footer_text?: string | null
          id?: string
          logo_url?: string | null
          primary_color?: string | null
          show_bank_data?: boolean
          show_signature?: boolean
          show_stock_origin?: boolean
          template?: string
          updated_at?: string
          warranty_text?: string | null
        }
        Relationships: []
      }
      quote_sends: {
        Row: {
          channel: string
          created_at: string
          error_message: string | null
          id: string
          quote_id: string
          recipient: string | null
          status: string
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          error_message?: string | null
          id?: string
          quote_id: string
          recipient?: string | null
          status?: string
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          error_message?: string | null
          id?: string
          quote_id?: string
          recipient?: string | null
          status?: string
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_sends_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          branch_id: string | null
          company_id: string
          converted_at: string | null
          converted_sale_id: string | null
          created_at: string
          created_by: string | null
          customer_address: string | null
          customer_contact: string | null
          customer_document: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          deleted_at: string | null
          delivery_method: string | null
          delivery_place: string | null
          delivery_time: string | null
          discount: number
          extra_info: string | null
          freight: number
          id: string
          incoterm: string | null
          notes: string | null
          other_expenses: number
          payment_method: string | null
          payment_terms: string | null
          quote_number: string
          salesperson_id: string | null
          salesperson_name: string | null
          status: Database["public"]["Enums"]["quote_status"]
          subtotal: number
          taxes: number
          total: number
          updated_at: string
          validity_date: string | null
          warranty: string | null
        }
        ComputedFields: never
        Insert: {
          branch_id?: string | null
          company_id: string
          converted_at?: string | null
          converted_sale_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_address?: string | null
          customer_contact?: string | null
          customer_document?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          deleted_at?: string | null
          delivery_method?: string | null
          delivery_place?: string | null
          delivery_time?: string | null
          discount?: number
          extra_info?: string | null
          freight?: number
          id?: string
          incoterm?: string | null
          notes?: string | null
          other_expenses?: number
          payment_method?: string | null
          payment_terms?: string | null
          quote_number: string
          salesperson_id?: string | null
          salesperson_name?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal?: number
          taxes?: number
          total?: number
          updated_at?: string
          validity_date?: string | null
          warranty?: string | null
        }
        Update: {
          branch_id?: string | null
          company_id?: string
          converted_at?: string | null
          converted_sale_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_address?: string | null
          customer_contact?: string | null
          customer_document?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          deleted_at?: string | null
          delivery_method?: string | null
          delivery_place?: string | null
          delivery_time?: string | null
          discount?: number
          extra_info?: string | null
          freight?: number
          id?: string
          incoterm?: string | null
          notes?: string | null
          other_expenses?: number
          payment_method?: string | null
          payment_terms?: string | null
          quote_number?: string
          salesperson_id?: string | null
          salesperson_name?: string | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal?: number
          taxes?: number
          total?: number
          updated_at?: string
          validity_date?: string | null
          warranty?: string | null
        }
        Relationships: []
      }
      receiving_label_events: {
        Row: {
          codigo_lido: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          label_id: string | null
          location_id: string | null
          mensagem: string | null
          resultado: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          codigo_lido?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label_id?: string | null
          location_id?: string | null
          mensagem?: string | null
          resultado?: string
          tipo: string
        }
        Update: {
          codigo_lido?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label_id?: string | null
          location_id?: string | null
          mensagem?: string | null
          resultado?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "receiving_label_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_label_events_label_id_fkey"
            columns: ["label_id"]
            isOneToOne: false
            referencedRelation: "receiving_labels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_label_events_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
        ]
      }
      receiving_label_templates: {
        Row: {
          company_id: string
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          nome: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          nome: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          nome?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receiving_label_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      receiving_labels: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_reason: string | null
          codigo: string
          company_id: string
          created_at: string
          created_by: string | null
          fornecedor: string | null
          id: string
          location_id: string | null
          observacoes: string | null
          origem: string
          printed_at: string | null
          product_id: string | null
          product_name: string | null
          product_sku: string | null
          purchase_id: string | null
          purchase_item_id: string | null
          quantidade: number
          received_at: string | null
          received_by: string | null
          serial_number: string | null
          status: string
          stored_at: string | null
          stored_by: string | null
          suggested_location_id: string | null
          updated_at: string
          warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_reason?: string | null
          codigo: string
          company_id: string
          created_at?: string
          created_by?: string | null
          fornecedor?: string | null
          id?: string
          location_id?: string | null
          observacoes?: string | null
          origem?: string
          printed_at?: string | null
          product_id?: string | null
          product_name?: string | null
          product_sku?: string | null
          purchase_id?: string | null
          purchase_item_id?: string | null
          quantidade?: number
          received_at?: string | null
          received_by?: string | null
          serial_number?: string | null
          status?: string
          stored_at?: string | null
          stored_by?: string | null
          suggested_location_id?: string | null
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_reason?: string | null
          codigo?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          fornecedor?: string | null
          id?: string
          location_id?: string | null
          observacoes?: string | null
          origem?: string
          printed_at?: string | null
          product_id?: string | null
          product_name?: string | null
          product_sku?: string | null
          purchase_id?: string | null
          purchase_item_id?: string | null
          quantidade?: number
          received_at?: string | null
          received_by?: string | null
          serial_number?: string | null
          status?: string
          stored_at?: string | null
          stored_by?: string | null
          suggested_location_id?: string | null
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "receiving_labels_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_labels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_labels_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_labels_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_labels_purchase_item_id_fkey"
            columns: ["purchase_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_labels_suggested_location_id_fkey"
            columns: ["suggested_location_id"]
            isOneToOne: false
            referencedRelation: "stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receiving_labels_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      recipient_subcategories: {
        Row: {
          ativo: boolean
          categoria_id: string | null
          cor: string | null
          created_at: string
          descricao: string | null
          id: string
          nome: string
          ordem: number
          recipient_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          categoria_id?: string | null
          cor?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          ordem?: number
          recipient_id: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          categoria_id?: string | null
          cor?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          ordem?: number
          recipient_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipient_subcategories_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipient_subcategories_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "payment_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      responsaveis_tecnicos: {
        Row: {
          ativo: boolean
          bairro: string | null
          cargo: string | null
          celular: string | null
          cep: string | null
          complemento: string | null
          cpf: string
          crc_categoria: string | null
          crc_numero: string
          crc_situacao: string
          crc_uf: string
          created_at: string
          data_nascimento: string | null
          email: string | null
          id: string
          logradouro: string | null
          municipio: string | null
          nome: string
          numero: string | null
          observacoes: string | null
          telefone: string | null
          tenant_id: string
          uf: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          bairro?: string | null
          cargo?: string | null
          celular?: string | null
          cep?: string | null
          complemento?: string | null
          cpf: string
          crc_categoria?: string | null
          crc_numero: string
          crc_situacao?: string
          crc_uf: string
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          id?: string
          logradouro?: string | null
          municipio?: string | null
          nome: string
          numero?: string | null
          observacoes?: string | null
          telefone?: string | null
          tenant_id: string
          uf?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          bairro?: string | null
          cargo?: string | null
          celular?: string | null
          cep?: string | null
          complemento?: string | null
          cpf?: string
          crc_categoria?: string | null
          crc_numero?: string
          crc_situacao?: string
          crc_uf?: string
          created_at?: string
          data_nascimento?: string | null
          email?: string | null
          id?: string
          logradouro?: string | null
          municipio?: string | null
          nome?: string
          numero?: string | null
          observacoes?: string | null
          telefone?: string | null
          tenant_id?: string
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "responsaveis_tecnicos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_weekly_payments: {
        Row: {
          beneficiary_key: string
          beneficiary_name: string
          beneficiary_type: string
          commission_amount: number
          company_id: string
          created_at: string
          created_by: string | null
          diaria_amount: number
          diaria_days: number
          discount_amount: number
          employee_id: string | null
          extra_amount: number
          id: string
          notes: string | null
          paid_at: string | null
          paid_by: string | null
          payment_method: string | null
          status: string
          total_amount: number
          updated_at: string
          week_end: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_key: string
          beneficiary_name: string
          beneficiary_type?: string
          commission_amount?: number
          company_id: string
          created_at?: string
          created_by?: string | null
          diaria_amount?: number
          diaria_days?: number
          discount_amount?: number
          employee_id?: string | null
          extra_amount?: number
          id?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          week_end: string
          week_start: string
        }
        Update: {
          beneficiary_key?: string
          beneficiary_name?: string
          beneficiary_type?: string
          commission_amount?: number
          company_id?: string
          created_at?: string
          created_by?: string | null
          diaria_amount?: number
          diaria_days?: number
          discount_amount?: number
          employee_id?: string | null
          extra_amount?: number
          id?: string
          notes?: string | null
          paid_at?: string | null
          paid_by?: string | null
          payment_method?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          week_end?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_weekly_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_weekly_payments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rh_weekly_payments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_template_subtasks: {
        Row: {
          created_at: string
          descricao: string | null
          id: string
          obrigatoria: boolean
          ordem: number
          template_id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string | null
          id?: string
          obrigatoria?: boolean
          ordem?: number
          template_id: string
          titulo: string
        }
        Update: {
          created_at?: string
          descricao?: string | null
          id?: string
          obrigatoria?: boolean
          ordem?: number
          template_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_template_subtasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "routine_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_templates: {
        Row: {
          area: string
          categoria: string | null
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          is_active: boolean
          nome: string
          prioridade: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string
          categoria?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          is_active?: boolean
          nome: string
          prioridade?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          area?: string
          categoria?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          is_active?: boolean
          nome?: string
          prioridade?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          created_at: string
          discount: number | null
          id: string
          kit_instance_id: string | null
          product_id: string | null
          product_name: string
          qty_invoiced: number
          quantity: number
          sale_id: string
          serial_number: string | null
          service_catalog_id: string | null
          source_company_id: string | null
          source_company_name: string | null
          total: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discount?: number | null
          id?: string
          kit_instance_id?: string | null
          product_id?: string | null
          product_name: string
          qty_invoiced?: number
          quantity: number
          sale_id: string
          serial_number?: string | null
          service_catalog_id?: string | null
          source_company_id?: string | null
          source_company_name?: string | null
          total: number
          unit_price: number
        }
        Update: {
          created_at?: string
          discount?: number | null
          id?: string
          kit_instance_id?: string | null
          product_id?: string | null
          product_name?: string
          qty_invoiced?: number
          quantity?: number
          sale_id?: string
          serial_number?: string | null
          service_catalog_id?: string | null
          source_company_id?: string | null
          source_company_name?: string | null
          total?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_kit_instance_id_fkey"
            columns: ["kit_instance_id"]
            isOneToOne: false
            referencedRelation: "kit_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_service_catalog_id_fkey"
            columns: ["service_catalog_id"]
            isOneToOne: false
            referencedRelation: "service_catalog"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_receivable_payments: {
        Row: {
          company_id: string
          comprovante_path: string | null
          comprovante_url: string | null
          created_at: string
          created_by: string | null
          data_pagamento: string
          forma_pagamento: string | null
          id: string
          observacao: string | null
          pagador_documento: string | null
          pagador_nome: string | null
          payment_fee_snapshot: Json | null
          sale_id: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          comprovante_path?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          pagador_documento?: string | null
          pagador_nome?: string | null
          payment_fee_snapshot?: Json | null
          sale_id: string
          updated_at?: string
          valor: number
        }
        Update: {
          company_id?: string
          comprovante_path?: string | null
          comprovante_url?: string | null
          created_at?: string
          created_by?: string | null
          data_pagamento?: string
          forma_pagamento?: string | null
          id?: string
          observacao?: string | null
          pagador_documento?: string | null
          pagador_nome?: string | null
          payment_fee_snapshot?: Json | null
          sale_id?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_receivable_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          amount_paid: number
          boleto_due_dates: string[] | null
          branch_id: string | null
          client_operation_id: string | null
          comissao_valor: number | null
          company_id: string
          contract_execution_id: string | null
          contract_id: string | null
          created_at: string
          customer_document: string | null
          customer_id: string | null
          customer_name: string | null
          discount: number | null
          due_date: string | null
          fiscal_scenario_id: string | null
          id: string
          is_service_sale: boolean
          nf_pendente: boolean
          nota_fiscal_anexada_em: string | null
          nota_fiscal_anexada_origem: string | null
          nota_fiscal_anexada_por: string | null
          nota_fiscal_anexada_por_nome: string | null
          nota_fiscal_chave: string | null
          nota_fiscal_emitida_em: string | null
          nota_fiscal_numero: string | null
          nota_fiscal_observacao: string | null
          nota_fiscal_url: string | null
          nota_fiscal_xml_url: string | null
          notes: string | null
          offline_created_at: string | null
          pagamento_comprovante_anexado_em: string | null
          pagamento_comprovante_anexado_por: string | null
          pagamento_comprovante_anexado_por_nome: string | null
          pagamento_comprovante_observacao: string | null
          pagamento_comprovante_origem: string | null
          pagamento_comprovante_url: string | null
          parcelas: number
          payment_fee_snapshot: Json | null
          payment_method: string
          payment_splits: Json | null
          payment_status: string
          pipeline_stage: string | null
          quote_id: string | null
          revenue_generating: boolean
          sale_number: number
          salesperson_id: string | null
          sold_by: string | null
          spedy_invoice_id: string | null
          spedy_invoice_model: string | null
          spedy_invoice_number: string | null
          spedy_invoice_pdf_url: string | null
          spedy_invoice_status: string | null
          spedy_invoice_xml_url: string | null
          spedy_order_id: string | null
          status: string | null
          subtotal: number
          tipo_venda: string | null
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          boleto_due_dates?: string[] | null
          branch_id?: string | null
          client_operation_id?: string | null
          comissao_valor?: number | null
          company_id: string
          contract_execution_id?: string | null
          contract_id?: string | null
          created_at?: string
          customer_document?: string | null
          customer_id?: string | null
          customer_name?: string | null
          discount?: number | null
          due_date?: string | null
          fiscal_scenario_id?: string | null
          id?: string
          is_service_sale?: boolean
          nf_pendente?: boolean
          nota_fiscal_anexada_em?: string | null
          nota_fiscal_anexada_origem?: string | null
          nota_fiscal_anexada_por?: string | null
          nota_fiscal_anexada_por_nome?: string | null
          nota_fiscal_chave?: string | null
          nota_fiscal_emitida_em?: string | null
          nota_fiscal_numero?: string | null
          nota_fiscal_observacao?: string | null
          nota_fiscal_url?: string | null
          nota_fiscal_xml_url?: string | null
          notes?: string | null
          offline_created_at?: string | null
          pagamento_comprovante_anexado_em?: string | null
          pagamento_comprovante_anexado_por?: string | null
          pagamento_comprovante_anexado_por_nome?: string | null
          pagamento_comprovante_observacao?: string | null
          pagamento_comprovante_origem?: string | null
          pagamento_comprovante_url?: string | null
          parcelas?: number
          payment_fee_snapshot?: Json | null
          payment_method: string
          payment_splits?: Json | null
          payment_status?: string
          pipeline_stage?: string | null
          quote_id?: string | null
          revenue_generating?: boolean
          sale_number?: number
          salesperson_id?: string | null
          sold_by?: string | null
          spedy_invoice_id?: string | null
          spedy_invoice_model?: string | null
          spedy_invoice_number?: string | null
          spedy_invoice_pdf_url?: string | null
          spedy_invoice_status?: string | null
          spedy_invoice_xml_url?: string | null
          spedy_order_id?: string | null
          status?: string | null
          subtotal?: number
          tipo_venda?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          boleto_due_dates?: string[] | null
          branch_id?: string | null
          client_operation_id?: string | null
          comissao_valor?: number | null
          company_id?: string
          contract_execution_id?: string | null
          contract_id?: string | null
          created_at?: string
          customer_document?: string | null
          customer_id?: string | null
          customer_name?: string | null
          discount?: number | null
          due_date?: string | null
          fiscal_scenario_id?: string | null
          id?: string
          is_service_sale?: boolean
          nf_pendente?: boolean
          nota_fiscal_anexada_em?: string | null
          nota_fiscal_anexada_origem?: string | null
          nota_fiscal_anexada_por?: string | null
          nota_fiscal_anexada_por_nome?: string | null
          nota_fiscal_chave?: string | null
          nota_fiscal_emitida_em?: string | null
          nota_fiscal_numero?: string | null
          nota_fiscal_observacao?: string | null
          nota_fiscal_url?: string | null
          nota_fiscal_xml_url?: string | null
          notes?: string | null
          offline_created_at?: string | null
          pagamento_comprovante_anexado_em?: string | null
          pagamento_comprovante_anexado_por?: string | null
          pagamento_comprovante_anexado_por_nome?: string | null
          pagamento_comprovante_observacao?: string | null
          pagamento_comprovante_origem?: string | null
          pagamento_comprovante_url?: string | null
          parcelas?: number
          payment_fee_snapshot?: Json | null
          payment_method?: string
          payment_splits?: Json | null
          payment_status?: string
          pipeline_stage?: string | null
          quote_id?: string | null
          revenue_generating?: boolean
          sale_number?: number
          salesperson_id?: string | null
          sold_by?: string | null
          spedy_invoice_id?: string | null
          spedy_invoice_model?: string | null
          spedy_invoice_number?: string | null
          spedy_invoice_pdf_url?: string | null
          spedy_invoice_status?: string | null
          spedy_invoice_xml_url?: string | null
          spedy_order_id?: string | null
          status?: string | null
          subtotal?: number
          tipo_venda?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "pdv_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_contract_execution_id_fkey"
            columns: ["contract_execution_id"]
            isOneToOne: true
            referencedRelation: "company_contract_executions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "company_commercial_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_fiscal_scenario_id_fkey"
            columns: ["fiscal_scenario_id"]
            isOneToOne: false
            referencedRelation: "fiscal_scenarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_salesperson_id_fkey"
            columns: ["salesperson_id"]
            isOneToOne: false
            referencedRelation: "company_salespeople"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_central_archives: {
        Row: {
          company_id: string
          competencia: string
          complete: boolean
          created_at: string
          error: string | null
          filename: string
          id: string
          imported_count: number
          last_checked_at: string | null
          operation: string
          remote_modified: string | null
          remote_size: number | null
          updated_at: string
          xml_count: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          competencia: string
          complete?: boolean
          created_at?: string
          error?: string | null
          filename: string
          id?: string
          imported_count?: number
          last_checked_at?: string | null
          operation: string
          remote_modified?: string | null
          remote_size?: number | null
          updated_at?: string
          xml_count?: number
        }
        Update: {
          company_id?: string
          competencia?: string
          complete?: boolean
          created_at?: string
          error?: string | null
          filename?: string
          id?: string
          imported_count?: number
          last_checked_at?: string | null
          operation?: string
          remote_modified?: string | null
          remote_size?: number | null
          updated_at?: string
          xml_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_central_archives_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_central_companies: {
        Row: {
          ativo: boolean
          auto_query_enabled: boolean
          certificado_configurado: boolean
          certificado_validade: string | null
          cnpj: string
          company_id: string
          created_at: string
          id: string
          last_document_sync: string | null
          lease_token: string | null
          lease_until: string | null
          next_query_at: string | null
          query_interval_hours: number
          query_months: string
          status_sincronizacao: string
          sync_enabled: boolean
          sync_error: string | null
          ultima_sincronizacao: string | null
          ultimo_erro: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          auto_query_enabled?: boolean
          certificado_configurado?: boolean
          certificado_validade?: string | null
          cnpj: string
          company_id: string
          created_at?: string
          id?: string
          last_document_sync?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_query_at?: string | null
          query_interval_hours?: number
          query_months?: string
          status_sincronizacao?: string
          sync_enabled?: boolean
          sync_error?: string | null
          ultima_sincronizacao?: string | null
          ultimo_erro?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          auto_query_enabled?: boolean
          certificado_configurado?: boolean
          certificado_validade?: string | null
          cnpj?: string
          company_id?: string
          created_at?: string
          id?: string
          last_document_sync?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_query_at?: string | null
          query_interval_hours?: number
          query_months?: string
          status_sincronizacao?: string
          sync_enabled?: boolean
          sync_error?: string | null
          ultima_sincronizacao?: string | null
          ultimo_erro?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_central_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_central_documents: {
        Row: {
          access_key: string | null
          company_id: string
          competencia: string
          created_at: string
          document_key: string
          filename: string
          id: string
          invoice_number: string | null
          issued_at: string | null
          issuer_document: string | null
          issuer_name: string | null
          items: NonNullable<Json>
          model: string | null
          operation: string
          purpose: string | null
          receiver_document: string | null
          receiver_name: string | null
          series: string | null
          source_filename: string
          status: string
          total: number
          updated_at: string
          xml_path: string
        }
        ComputedFields: never
        Insert: {
          access_key?: string | null
          company_id: string
          competencia: string
          created_at?: string
          document_key: string
          filename: string
          id?: string
          invoice_number?: string | null
          issued_at?: string | null
          issuer_document?: string | null
          issuer_name?: string | null
          items?: NonNullable<Json>
          model?: string | null
          operation?: string
          purpose?: string | null
          receiver_document?: string | null
          receiver_name?: string | null
          series?: string | null
          source_filename: string
          status?: string
          total?: number
          updated_at?: string
          xml_path: string
        }
        Update: {
          access_key?: string | null
          company_id?: string
          competencia?: string
          created_at?: string
          document_key?: string
          filename?: string
          id?: string
          invoice_number?: string | null
          issued_at?: string | null
          issuer_document?: string | null
          issuer_name?: string | null
          items?: NonNullable<Json>
          model?: string | null
          operation?: string
          purpose?: string | null
          receiver_document?: string | null
          receiver_name?: string | null
          series?: string | null
          source_filename?: string
          status?: string
          total?: number
          updated_at?: string
          xml_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_central_documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_central_runs: {
        Row: {
          arquivos: NonNullable<Json>
          cnpj: string
          company_id: string | null
          competencia: string
          consulta: string
          created_at: string
          documento: string | null
          finished_at: string | null
          formato: string
          id: string
          mensagem: string | null
          posicao_fila: number | null
          requested_by: string | null
          run_id: string
          started_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arquivos?: NonNullable<Json>
          cnpj: string
          company_id?: string | null
          competencia: string
          consulta: string
          created_at?: string
          documento?: string | null
          finished_at?: string | null
          formato: string
          id?: string
          mensagem?: string | null
          posicao_fila?: number | null
          requested_by?: string | null
          run_id: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          arquivos?: NonNullable<Json>
          cnpj?: string
          company_id?: string | null
          competencia?: string
          consulta?: string
          created_at?: string
          documento?: string | null
          finished_at?: string | null
          formato?: string
          id?: string
          mensagem?: string | null
          posicao_fila?: number | null
          requested_by?: string | null
          run_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_central_runs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_sync_job_items: {
        Row: {
          access_key: string | null
          company_id: string
          competencia: string | null
          created_at: string
          document_key: string | null
          documento: string | null
          filename: string | null
          id: string
          job_id: string
          mensagem: string | null
          operacao: string | null
          resultado: string
          run_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_key?: string | null
          company_id: string
          competencia?: string | null
          created_at?: string
          document_key?: string | null
          documento?: string | null
          filename?: string | null
          id?: string
          job_id: string
          mensagem?: string | null
          operacao?: string | null
          resultado?: string
          run_id?: string | null
          updated_at?: string
        }
        Update: {
          access_key?: string | null
          company_id?: string
          competencia?: string | null
          created_at?: string
          document_key?: string | null
          documento?: string | null
          filename?: string | null
          id?: string
          job_id?: string
          mensagem?: string | null
          operacao?: string | null
          resultado?: string
          run_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_sync_job_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "sefaz_sync_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_sync_jobs: {
        Row: {
          cnpj: string
          company_id: string
          competencia_final: string
          competencia_inicial: string
          created_at: string
          documento: string
          duracao_ms: number | null
          erro: string | null
          finished_at: string | null
          formato: string
          id: string
          mensagem: string | null
          mode: string
          operacao: string
          requested_by: string | null
          requested_by_name: string | null
          runs: NonNullable<Json>
          started_at: string | null
          status: string
          tenant_id: string | null
          total_arquivos: number
          total_duplicados: number
          total_encontrados: number
          total_erros: number
          total_existentes: number
          total_importados: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cnpj: string
          company_id: string
          competencia_final: string
          competencia_inicial: string
          created_at?: string
          documento: string
          duracao_ms?: number | null
          erro?: string | null
          finished_at?: string | null
          formato?: string
          id?: string
          mensagem?: string | null
          mode: string
          operacao: string
          requested_by?: string | null
          requested_by_name?: string | null
          runs?: NonNullable<Json>
          started_at?: string | null
          status?: string
          tenant_id?: string | null
          total_arquivos?: number
          total_duplicados?: number
          total_encontrados?: number
          total_erros?: number
          total_existentes?: number
          total_importados?: number
          updated_at?: string
        }
        Update: {
          cnpj?: string
          company_id?: string
          competencia_final?: string
          competencia_inicial?: string
          created_at?: string
          documento?: string
          duracao_ms?: number | null
          erro?: string | null
          finished_at?: string | null
          formato?: string
          id?: string
          mensagem?: string | null
          mode?: string
          operacao?: string
          requested_by?: string | null
          requested_by_name?: string | null
          runs?: NonNullable<Json>
          started_at?: string | null
          status?: string
          tenant_id?: string | null
          total_arquivos?: number
          total_duplicados?: number
          total_encontrados?: number
          total_erros?: number
          total_existentes?: number
          total_importados?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_sync_jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sefaz_sync_state: {
        Row: {
          company_id: string
          last_incremental_at: string | null
          last_nsu: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          last_incremental_at?: string | null
          last_nsu?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          last_incremental_at?: string | null
          last_nsu?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sefaz_sync_state_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_posvenda_assignments: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          posvenda_member_id: string
          vendedor_member_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          posvenda_member_id: string
          vendedor_member_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          posvenda_member_id?: string
          vendedor_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_posvenda_assignments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_posvenda_assignments_posvenda_member_id_fkey"
            columns: ["posvenda_member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_posvenda_assignments_vendedor_member_id_fkey"
            columns: ["vendedor_member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      service_catalog: {
        Row: {
          active: boolean
          billing_cycle: string
          category: string | null
          city_service_code: string | null
          cnae_code: string | null
          code: string | null
          cofins_rate: number
          cofins_withheld: boolean
          company_id: string
          created_at: string
          csll_rate: number
          csll_withheld: boolean
          cst_pis_cofins: string | null
          default_description: string | null
          default_price: number
          emits_nfse: boolean
          estimated_minutes: number | null
          federal_service_code: string | null
          id: string
          inss_rate: number
          inss_withheld: boolean
          ir_rate: number
          ir_withheld: boolean
          is_addon: boolean
          iss_rate: number
          iss_withheld: boolean
          modules: string[]
          name: string
          national_taxation_code: string | null
          nbs_code: string | null
          pis_rate: number
          pis_withheld: boolean
          service_fiscal_scenario_id: string | null
          suggested_amount: number | null
          tax_location: string
          tax_overrides: NonNullable<Json>
          taxation_type: string
          unit: string
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          billing_cycle?: string
          category?: string | null
          city_service_code?: string | null
          cnae_code?: string | null
          code?: string | null
          cofins_rate?: number
          cofins_withheld?: boolean
          company_id: string
          created_at?: string
          csll_rate?: number
          csll_withheld?: boolean
          cst_pis_cofins?: string | null
          default_description?: string | null
          default_price?: number
          emits_nfse?: boolean
          estimated_minutes?: number | null
          federal_service_code?: string | null
          id?: string
          inss_rate?: number
          inss_withheld?: boolean
          ir_rate?: number
          ir_withheld?: boolean
          is_addon?: boolean
          iss_rate?: number
          iss_withheld?: boolean
          modules?: string[]
          name: string
          national_taxation_code?: string | null
          nbs_code?: string | null
          pis_rate?: number
          pis_withheld?: boolean
          service_fiscal_scenario_id?: string | null
          suggested_amount?: number | null
          tax_location?: string
          tax_overrides?: NonNullable<Json>
          taxation_type?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          billing_cycle?: string
          category?: string | null
          city_service_code?: string | null
          cnae_code?: string | null
          code?: string | null
          cofins_rate?: number
          cofins_withheld?: boolean
          company_id?: string
          created_at?: string
          csll_rate?: number
          csll_withheld?: boolean
          cst_pis_cofins?: string | null
          default_description?: string | null
          default_price?: number
          emits_nfse?: boolean
          estimated_minutes?: number | null
          federal_service_code?: string | null
          id?: string
          inss_rate?: number
          inss_withheld?: boolean
          ir_rate?: number
          ir_withheld?: boolean
          is_addon?: boolean
          iss_rate?: number
          iss_withheld?: boolean
          modules?: string[]
          name?: string
          national_taxation_code?: string | null
          nbs_code?: string | null
          pis_rate?: number
          pis_withheld?: boolean
          service_fiscal_scenario_id?: string | null
          suggested_amount?: number | null
          tax_location?: string
          tax_overrides?: NonNullable<Json>
          taxation_type?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_catalog_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_catalog_service_fiscal_scenario_id_fkey"
            columns: ["service_fiscal_scenario_id"]
            isOneToOne: false
            referencedRelation: "service_fiscal_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      service_fiscal_scenarios: {
        Row: {
          ativo: boolean
          city_service_code: string | null
          company_id: string
          created_at: string
          created_by: string | null
          descricao: string | null
          federal_service_code: string | null
          ibs_cbs: NonNullable<Json>
          id: string
          is_default: boolean
          iss: NonNullable<Json>
          national_taxation_code: string | null
          nbs_code: string | null
          nome: string
          pis_cofins: NonNullable<Json>
          regime: string
          retencoes: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          city_service_code?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          federal_service_code?: string | null
          ibs_cbs?: NonNullable<Json>
          id?: string
          is_default?: boolean
          iss?: NonNullable<Json>
          national_taxation_code?: string | null
          nbs_code?: string | null
          nome: string
          pis_cofins?: NonNullable<Json>
          regime?: string
          retencoes?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ativo?: boolean
          city_service_code?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          federal_service_code?: string | null
          ibs_cbs?: NonNullable<Json>
          id?: string
          is_default?: boolean
          iss?: NonNullable<Json>
          national_taxation_code?: string | null
          nbs_code?: string | null
          nome?: string
          pis_cofins?: NonNullable<Json>
          regime?: string
          retencoes?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      service_invoice_settings: {
        Row: {
          auth_number: string | null
          batch_number: number | null
          city_code: string | null
          city_name: string | null
          city_state: string | null
          company_id: string
          created_at: string
          default_city_service_code: string | null
          default_cnae_code: string | null
          default_federal_service_code: string | null
          default_iss_rate: number
          default_national_taxation_code: string | null
          default_tax_location: string
          default_taxation_type: string
          environment: string | null
          id: string
          issue_type: string
          provider_name: string | null
          provider_password_encrypted: string | null
          provider_username: string | null
          ready_checked_at: string | null
          ready_message: string | null
          ready_to_issue: boolean
          rps_next_number: number | null
          rps_series: string | null
          send_email_to_customer: boolean
          simples_nacional_optante: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_number?: string | null
          batch_number?: number | null
          city_code?: string | null
          city_name?: string | null
          city_state?: string | null
          company_id: string
          created_at?: string
          default_city_service_code?: string | null
          default_cnae_code?: string | null
          default_federal_service_code?: string | null
          default_iss_rate?: number
          default_national_taxation_code?: string | null
          default_tax_location?: string
          default_taxation_type?: string
          environment?: string | null
          id?: string
          issue_type?: string
          provider_name?: string | null
          provider_password_encrypted?: string | null
          provider_username?: string | null
          ready_checked_at?: string | null
          ready_message?: string | null
          ready_to_issue?: boolean
          rps_next_number?: number | null
          rps_series?: string | null
          send_email_to_customer?: boolean
          simples_nacional_optante?: boolean
          updated_at?: string
        }
        Update: {
          auth_number?: string | null
          batch_number?: number | null
          city_code?: string | null
          city_name?: string | null
          city_state?: string | null
          company_id?: string
          created_at?: string
          default_city_service_code?: string | null
          default_cnae_code?: string | null
          default_federal_service_code?: string | null
          default_iss_rate?: number
          default_national_taxation_code?: string | null
          default_tax_location?: string
          default_taxation_type?: string
          environment?: string | null
          id?: string
          issue_type?: string
          provider_name?: string | null
          provider_password_encrypted?: string | null
          provider_username?: string | null
          ready_checked_at?: string | null
          ready_message?: string | null
          ready_to_issue?: boolean
          rps_next_number?: number | null
          rps_series?: string | null
          send_email_to_customer?: boolean
          simples_nacional_optante?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_invoice_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      site_submodule_configs: {
        Row: {
          ativo: boolean
          company_id: string
          config: NonNullable<Json>
          contato: NonNullable<Json>
          created_at: string
          id: string
          identidade: NonNullable<Json>
          seo: NonNullable<Json>
          slug: string | null
          submodule_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id: string
          config?: NonNullable<Json>
          contato?: NonNullable<Json>
          created_at?: string
          id?: string
          identidade?: NonNullable<Json>
          seo?: NonNullable<Json>
          slug?: string | null
          submodule_key: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string
          config?: NonNullable<Json>
          contato?: NonNullable<Json>
          created_at?: string
          id?: string
          identidade?: NonNullable<Json>
          seo?: NonNullable<Json>
          slug?: string | null
          submodule_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_submodule_configs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      spedy_integration_logs: {
        Row: {
          company_id: string
          created_at: string
          endpoint: string
          error: string | null
          id: string
          method: string
          request: Json | null
          response: Json | null
          sale_id: string | null
          status_code: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          endpoint: string
          error?: string | null
          id?: string
          method?: string
          request?: Json | null
          response?: Json | null
          sale_id?: string | null
          status_code?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          endpoint?: string
          error?: string | null
          id?: string
          method?: string
          request?: Json | null
          response?: Json | null
          sale_id?: string | null
          status_code?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "spedy_integration_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spedy_integration_logs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      standalone_serials: {
        Row: {
          anexos: NonNullable<Json>
          company_id: string
          created_at: string
          created_by: string | null
          expedition_id: string | null
          id: string
          motivo: string | null
          observacoes: string | null
          product_id: string | null
          product_name: string
          serial_number: string
          source_branch_id: string | null
          status: string
          updated_at: string
          warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          anexos?: NonNullable<Json>
          company_id: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          motivo?: string | null
          observacoes?: string | null
          product_id?: string | null
          product_name: string
          serial_number: string
          source_branch_id?: string | null
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          anexos?: NonNullable<Json>
          company_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string | null
          id?: string
          motivo?: string | null
          observacoes?: string | null
          product_id?: string | null
          product_name?: string
          serial_number?: string
          source_branch_id?: string | null
          status?: string
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "standalone_serials_source_branch_id_fkey"
            columns: ["source_branch_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "standalone_serials_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_location_options: {
        Row: {
          company_id: string
          created_at: string
          id: string
          tipo: string
          valor: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          tipo: string
          valor: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          tipo?: string
          valor?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_location_options_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_locations: {
        Row: {
          ativo: boolean
          barcode: string | null
          capacidade: number | null
          codigo: string
          company_id: string
          corredor: string | null
          created_at: string
          created_by: string | null
          descricao: string | null
          id: string
          lado: string | null
          nivel: string | null
          prateleira: string | null
          updated_at: string
          warehouse_id: string | null
          zona: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          barcode?: string | null
          capacidade?: number | null
          codigo: string
          company_id: string
          corredor?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          lado?: string | null
          nivel?: string | null
          prateleira?: string | null
          updated_at?: string
          warehouse_id?: string | null
          zona?: string | null
        }
        Update: {
          ativo?: boolean
          barcode?: string | null
          capacidade?: number | null
          codigo?: string
          company_id?: string
          corredor?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          id?: string
          lado?: string | null
          nivel?: string | null
          prateleira?: string | null
          updated_at?: string
          warehouse_id?: string | null
          zona?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_locations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_locations_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          client_operation_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          product_id: string
          quantity: number
          reference_id: string | null
          type: string
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          client_operation_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          product_id: string
          quantity: number
          reference_id?: string | null
          type: string
          unit_cost?: number | null
        }
        Update: {
          client_operation_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          reference_id?: string | null
          type?: string
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      store_orders: {
        Row: {
          company_id: string
          comprovante_url: string | null
          created_at: string
          customer_id: string
          desconto_nome: string | null
          desconto_valor: number | null
          fiscal_scenario_id: string | null
          forma_entrega: string | null
          forma_pagamento: string
          id: string
          kit_id: string | null
          motivo_cancelamento: string | null
          nota_fiscal_numero: string | null
          nota_fiscal_url: string | null
          observacao: string | null
          order_number: string | null
          parcelas: number
          pipeline_stage: string | null
          preco_original: number | null
          preco_total: number
          preco_unitario: number
          product_id: string | null
          produto_nome: string
          qty_invoiced: number
          quantidade: number
          retirada_dados_preenchidos_em: string | null
          retirada_ordem_criada: boolean
          retirada_recebedor_cpf: string | null
          retirada_recebedor_nome: string | null
          retirada_recebedor_rg: string | null
          retirada_veiculo_cor: string | null
          retirada_veiculo_modelo: string | null
          retirada_veiculo_placa: string | null
          salesperson_id: string | null
          serial_numbers_assigned: Json | null
          source_company_id: string | null
          source_company_name: string | null
          status: string
          updated_at: string
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          comprovante_url?: string | null
          created_at?: string
          customer_id: string
          desconto_nome?: string | null
          desconto_valor?: number | null
          fiscal_scenario_id?: string | null
          forma_entrega?: string | null
          forma_pagamento?: string
          id?: string
          kit_id?: string | null
          motivo_cancelamento?: string | null
          nota_fiscal_numero?: string | null
          nota_fiscal_url?: string | null
          observacao?: string | null
          order_number?: string | null
          parcelas?: number
          pipeline_stage?: string | null
          preco_original?: number | null
          preco_total?: number
          preco_unitario?: number
          product_id?: string | null
          produto_nome: string
          qty_invoiced?: number
          quantidade?: number
          retirada_dados_preenchidos_em?: string | null
          retirada_ordem_criada?: boolean
          retirada_recebedor_cpf?: string | null
          retirada_recebedor_nome?: string | null
          retirada_recebedor_rg?: string | null
          retirada_veiculo_cor?: string | null
          retirada_veiculo_modelo?: string | null
          retirada_veiculo_placa?: string | null
          salesperson_id?: string | null
          serial_numbers_assigned?: Json | null
          source_company_id?: string | null
          source_company_name?: string | null
          status?: string
          updated_at?: string
          vendedor_id?: string | null
        }
        Update: {
          company_id?: string
          comprovante_url?: string | null
          created_at?: string
          customer_id?: string
          desconto_nome?: string | null
          desconto_valor?: number | null
          fiscal_scenario_id?: string | null
          forma_entrega?: string | null
          forma_pagamento?: string
          id?: string
          kit_id?: string | null
          motivo_cancelamento?: string | null
          nota_fiscal_numero?: string | null
          nota_fiscal_url?: string | null
          observacao?: string | null
          order_number?: string | null
          parcelas?: number
          pipeline_stage?: string | null
          preco_original?: number | null
          preco_total?: number
          preco_unitario?: number
          product_id?: string | null
          produto_nome?: string
          qty_invoiced?: number
          quantidade?: number
          retirada_dados_preenchidos_em?: string | null
          retirada_ordem_criada?: boolean
          retirada_recebedor_cpf?: string | null
          retirada_recebedor_nome?: string | null
          retirada_recebedor_rg?: string | null
          retirada_veiculo_cor?: string | null
          retirada_veiculo_modelo?: string | null
          retirada_veiculo_placa?: string | null
          salesperson_id?: string | null
          serial_numbers_assigned?: Json | null
          source_company_id?: string | null
          source_company_name?: string | null
          status?: string
          updated_at?: string
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_fiscal_scenario_id_fkey"
            columns: ["fiscal_scenario_id"]
            isOneToOne: false
            referencedRelation: "fiscal_scenarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_kit_id_fkey"
            columns: ["kit_id"]
            isOneToOne: false
            referencedRelation: "product_kits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_salesperson_id_fkey"
            columns: ["salesperson_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_catalog: {
        Row: {
          ativo: boolean | null
          codigo: string
          created_at: string
          descricao: string | null
          id: string
          is_declaracao: boolean | null
          nome: string
          periodicidade: Database["public"]["Enums"]["periodicity_type"]
          tenant_id: string
          tipo: string
          updated_at: string
          vencimento_padrao: number | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          codigo: string
          created_at?: string
          descricao?: string | null
          id?: string
          is_declaracao?: boolean | null
          nome: string
          periodicidade?: Database["public"]["Enums"]["periodicity_type"]
          tenant_id: string
          tipo: string
          updated_at?: string
          vencimento_padrao?: number | null
        }
        Update: {
          ativo?: boolean | null
          codigo?: string
          created_at?: string
          descricao?: string | null
          id?: string
          is_declaracao?: boolean | null
          nome?: string
          periodicidade?: Database["public"]["Enums"]["periodicity_type"]
          tenant_id?: string
          tipo?: string
          updated_at?: string
          vencimento_padrao?: number | null
        }
        Relationships: []
      }
      tax_reform_params: {
        Row: {
          ano: number
          cbs: number
          created_at: string
          fase: string
          fonte: string
          ibs: number
          is_estimado: number
          observacao: string
          updated_at: string
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          cbs?: number
          created_at?: string
          fase?: string
          fonte?: string
          ibs?: number
          is_estimado?: number
          observacao?: string
          updated_at?: string
          vigencia_inicio: string
        }
        Update: {
          ano?: number
          cbs?: number
          created_at?: string
          fase?: string
          fonte?: string
          ibs?: number
          is_estimado?: number
          observacao?: string
          updated_at?: string
          vigencia_inicio?: string
        }
        Relationships: []
      }
      tax_simulator_params: {
        Row: {
          aliquota_nominal: number
          anexo: string
          ano: number
          created_at: string
          faixa: number
          fonte: string
          id: string
          parcela_deduzir: number
          rbt12_max: number | null
          rbt12_min: number
          reparticao: NonNullable<Json>
          updated_at: string
          vigencia_fim: string | null
          vigencia_inicio: string
        }
        ComputedFields: never
        Insert: {
          aliquota_nominal: number
          anexo: string
          ano: number
          created_at?: string
          faixa: number
          fonte?: string
          id?: string
          parcela_deduzir?: number
          rbt12_max?: number | null
          rbt12_min?: number
          reparticao?: NonNullable<Json>
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio: string
        }
        Update: {
          aliquota_nominal?: number
          anexo?: string
          ano?: number
          created_at?: string
          faixa?: number
          fonte?: string
          id?: string
          parcela_deduzir?: number
          rbt12_max?: number | null
          rbt12_min?: number
          reparticao?: NonNullable<Json>
          updated_at?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string
        }
        Relationships: []
      }
      tax_simulator_runs: {
        Row: {
          aliquota_efetiva: number
          company_id: string
          competencia: string
          created_at: string
          created_by: string | null
          id: string
          imposto_estimado: number
          origem: string
          rbt12: number
          receita_mes: number
          regime: string
          resultado: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          aliquota_efetiva?: number
          company_id: string
          competencia: string
          created_at?: string
          created_by?: string | null
          id?: string
          imposto_estimado?: number
          origem?: string
          rbt12?: number
          receita_mes?: number
          regime?: string
          resultado?: NonNullable<Json>
        }
        Update: {
          aliquota_efetiva?: number
          company_id?: string
          competencia?: string
          created_at?: string
          created_by?: string | null
          id?: string
          imposto_estimado?: number
          origem?: string
          rbt12?: number
          receita_mes?: number
          regime?: string
          resultado?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "tax_simulator_runs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          cnpj: string | null
          created_at: string
          dia_vencimento: number
          email: string | null
          id: string
          instagram: string | null
          limite_armazenamento_mb: number
          limite_empresas: number
          limite_usuarios: number
          logo_url: string | null
          modulos_habilitados: string[] | null
          nome: string
          plano: string
          status: string
          telefone: string | null
          updated_at: string
          valor_mensal: number
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          cnpj?: string | null
          created_at?: string
          dia_vencimento?: number
          email?: string | null
          id?: string
          instagram?: string | null
          limite_armazenamento_mb?: number
          limite_empresas?: number
          limite_usuarios?: number
          logo_url?: string | null
          modulos_habilitados?: string[] | null
          nome: string
          plano?: string
          status?: string
          telefone?: string | null
          updated_at?: string
          valor_mensal?: number
          whatsapp?: string | null
        }
        Update: {
          cnpj?: string | null
          created_at?: string
          dia_vencimento?: number
          email?: string | null
          id?: string
          instagram?: string | null
          limite_armazenamento_mb?: number
          limite_empresas?: number
          limite_usuarios?: number
          logo_url?: string | null
          modulos_habilitados?: string[] | null
          nome?: string
          plano?: string
          status?: string
          telefone?: string | null
          updated_at?: string
          valor_mensal?: number
          whatsapp?: string | null
        }
        Relationships: []
      }
      tomadores: {
        Row: {
          aliquota_cofins: number | null
          aliquota_csll: number | null
          aliquota_iss: number | null
          aliquota_pis: number | null
          ativo: boolean
          cnae_servico: string | null
          codigo_municipio_ibge: string | null
          company_id: string
          consumidor_final: boolean | null
          contribuinte_icms: boolean | null
          cpf_cnpj: string
          created_at: string
          descricao_servico_padrao: string | null
          email: string | null
          email_secundario: string | null
          endereco: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_cidade: string | null
          endereco_codigo_pais: string | null
          endereco_complemento: string | null
          endereco_numero: string | null
          endereco_pais: string | null
          endereco_rua: string | null
          endereco_uf: string | null
          id: string
          indicador_ie: string | null
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          inscricao_suframa: string | null
          issqn_beneficio_municipal: boolean | null
          issqn_retido_tomador: boolean | null
          issqn_suspenso: boolean | null
          local_prestacao_municipio: string | null
          local_prestacao_pais: string | null
          local_prestacao_uf: string | null
          nbs: string | null
          nome: string
          nome_fantasia: string | null
          observacoes: string | null
          possui_reducao_base: boolean | null
          prestador_regime_tributario: string | null
          prestador_simples_nacional: boolean | null
          quantidade_servicos: number | null
          reducao_tipo: string | null
          reducao_valor: number | null
          regime_tributario_tomador: string | null
          responsavel_contato: string | null
          retencao_pis_cofins_csll: string | null
          sub_cnae_servico: string | null
          telefone: string | null
          telefone_secundario: string | null
          tipo_pessoa: string | null
          tipo_recolhimento: string | null
          tipo_tributacao: string | null
          tomador_localizado: string | null
          tributacao_federal_codigo: string | null
          updated_at: string
          valor_servico_padrao: number | null
        }
        ComputedFields: never
        Insert: {
          aliquota_cofins?: number | null
          aliquota_csll?: number | null
          aliquota_iss?: number | null
          aliquota_pis?: number | null
          ativo?: boolean
          cnae_servico?: string | null
          codigo_municipio_ibge?: string | null
          company_id: string
          consumidor_final?: boolean | null
          contribuinte_icms?: boolean | null
          cpf_cnpj: string
          created_at?: string
          descricao_servico_padrao?: string | null
          email?: string | null
          email_secundario?: string | null
          endereco?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_codigo_pais?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_pais?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          id?: string
          indicador_ie?: string | null
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          inscricao_suframa?: string | null
          issqn_beneficio_municipal?: boolean | null
          issqn_retido_tomador?: boolean | null
          issqn_suspenso?: boolean | null
          local_prestacao_municipio?: string | null
          local_prestacao_pais?: string | null
          local_prestacao_uf?: string | null
          nbs?: string | null
          nome: string
          nome_fantasia?: string | null
          observacoes?: string | null
          possui_reducao_base?: boolean | null
          prestador_regime_tributario?: string | null
          prestador_simples_nacional?: boolean | null
          quantidade_servicos?: number | null
          reducao_tipo?: string | null
          reducao_valor?: number | null
          regime_tributario_tomador?: string | null
          responsavel_contato?: string | null
          retencao_pis_cofins_csll?: string | null
          sub_cnae_servico?: string | null
          telefone?: string | null
          telefone_secundario?: string | null
          tipo_pessoa?: string | null
          tipo_recolhimento?: string | null
          tipo_tributacao?: string | null
          tomador_localizado?: string | null
          tributacao_federal_codigo?: string | null
          updated_at?: string
          valor_servico_padrao?: number | null
        }
        Update: {
          aliquota_cofins?: number | null
          aliquota_csll?: number | null
          aliquota_iss?: number | null
          aliquota_pis?: number | null
          ativo?: boolean
          cnae_servico?: string | null
          codigo_municipio_ibge?: string | null
          company_id?: string
          consumidor_final?: boolean | null
          contribuinte_icms?: boolean | null
          cpf_cnpj?: string
          created_at?: string
          descricao_servico_padrao?: string | null
          email?: string | null
          email_secundario?: string | null
          endereco?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_cidade?: string | null
          endereco_codigo_pais?: string | null
          endereco_complemento?: string | null
          endereco_numero?: string | null
          endereco_pais?: string | null
          endereco_rua?: string | null
          endereco_uf?: string | null
          id?: string
          indicador_ie?: string | null
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          inscricao_suframa?: string | null
          issqn_beneficio_municipal?: boolean | null
          issqn_retido_tomador?: boolean | null
          issqn_suspenso?: boolean | null
          local_prestacao_municipio?: string | null
          local_prestacao_pais?: string | null
          local_prestacao_uf?: string | null
          nbs?: string | null
          nome?: string
          nome_fantasia?: string | null
          observacoes?: string | null
          possui_reducao_base?: boolean | null
          prestador_regime_tributario?: string | null
          prestador_simples_nacional?: boolean | null
          quantidade_servicos?: number | null
          reducao_tipo?: string | null
          reducao_valor?: number | null
          regime_tributario_tomador?: string | null
          responsavel_contato?: string | null
          retencao_pis_cofins_csll?: string | null
          sub_cnae_servico?: string | null
          telefone?: string | null
          telefone_secundario?: string | null
          tipo_pessoa?: string | null
          tipo_recolhimento?: string | null
          tipo_tributacao?: string | null
          tomador_localizado?: string | null
          tributacao_federal_codigo?: string | null
          updated_at?: string
          valor_servico_padrao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tomadores_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_access_logs: {
        Row: {
          accessed_at: string
          company_id: string | null
          company_name: string | null
          email: string | null
          id: string
          ip_address: string | null
          tenant_id: string | null
          user_agent: string | null
          user_id: string
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          company_id?: string | null
          company_name?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          tenant_id?: string | null
          user_agent?: string | null
          user_id: string
          user_name?: string | null
        }
        Update: {
          accessed_at?: string
          company_id?: string | null
          company_name?: string | null
          email?: string | null
          id?: string
          ip_address?: string | null
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_access_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_access_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_departments: {
        Row: {
          created_at: string
          departamento: Database["public"]["Enums"]["department_type"]
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          departamento: Database["public"]["Enums"]["department_type"]
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          departamento?: Database["public"]["Enums"]["department_type"]
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_tab_orders: {
        Row: {
          created_at: string
          group_key: string
          id: string
          tab_order: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_key: string
          id?: string
          tab_order?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          group_key?: string
          id?: string
          tab_order?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_trusted_devices: {
        Row: {
          created_at: string
          device_hash: string
          email: string
          expires_at: string
          id: string
          last_used_at: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_hash: string
          email: string
          expires_at: string
          id?: string
          last_used_at?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          device_hash?: string
          email?: string
          expires_at?: string
          id?: string
          last_used_at?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      viability_analyses: {
        Row: {
          activity_type: string | null
          available_capital: number | null
          business_name: string | null
          city: string | null
          classification:
            | Database["public"]["Enums"]["viability_classification"]
            | null
          classification_justification: string | null
          classification_manual: boolean | null
          client_document: string | null
          client_name: string | null
          company_id: string | null
          created_at: string | null
          created_by: string | null
          current_step: number | null
          description: string | null
          estimated_start_date: string | null
          financing_amount: number | null
          fixed_costs: Json | null
          id: string
          investments: Json | null
          last_modified_by: string | null
          needs_financing: boolean | null
          parecer_automatico: Json | null
          parecer_manual: string | null
          presentation_mode_active: boolean | null
          products_services: Json | null
          progress: number | null
          project_name: string
          receipt_forms: Json | null
          resource_origin: string | null
          responsible_id: string | null
          results_summary: Json | null
          scenarios: Json | null
          segment: string | null
          state: string | null
          status: Database["public"]["Enums"]["analysis_status"] | null
          tax_regime: string | null
          tax_simulations: Json | null
          tenant_id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          activity_type?: string | null
          available_capital?: number | null
          business_name?: string | null
          city?: string | null
          classification?:
            | Database["public"]["Enums"]["viability_classification"]
            | null
          classification_justification?: string | null
          classification_manual?: boolean | null
          client_document?: string | null
          client_name?: string | null
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          current_step?: number | null
          description?: string | null
          estimated_start_date?: string | null
          financing_amount?: number | null
          fixed_costs?: Json | null
          id?: string
          investments?: Json | null
          last_modified_by?: string | null
          needs_financing?: boolean | null
          parecer_automatico?: Json | null
          parecer_manual?: string | null
          presentation_mode_active?: boolean | null
          products_services?: Json | null
          progress?: number | null
          project_name: string
          receipt_forms?: Json | null
          resource_origin?: string | null
          responsible_id?: string | null
          results_summary?: Json | null
          scenarios?: Json | null
          segment?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["analysis_status"] | null
          tax_regime?: string | null
          tax_simulations?: Json | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          activity_type?: string | null
          available_capital?: number | null
          business_name?: string | null
          city?: string | null
          classification?:
            | Database["public"]["Enums"]["viability_classification"]
            | null
          classification_justification?: string | null
          classification_manual?: boolean | null
          client_document?: string | null
          client_name?: string | null
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          current_step?: number | null
          description?: string | null
          estimated_start_date?: string | null
          financing_amount?: number | null
          fixed_costs?: Json | null
          id?: string
          investments?: Json | null
          last_modified_by?: string | null
          needs_financing?: boolean | null
          parecer_automatico?: Json | null
          parecer_manual?: string | null
          presentation_mode_active?: boolean | null
          products_services?: Json | null
          progress?: number | null
          project_name?: string
          receipt_forms?: Json | null
          resource_origin?: string | null
          responsible_id?: string | null
          results_summary?: Json | null
          scenarios?: Json | null
          segment?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["analysis_status"] | null
          tax_regime?: string | null
          tax_simulations?: Json | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "viability_analyses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viability_analyses_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viability_analyses_responsible_id_fkey"
            columns: ["responsible_id"]
            isOneToOne: false
            referencedRelation: "employees_safe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viability_analyses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      viability_history: {
        Row: {
          action: string
          analysis_id: string | null
          created_at: string | null
          details: Json | null
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          analysis_id?: string | null
          created_at?: string | null
          details?: Json | null
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          analysis_id?: string | null
          created_at?: string | null
          details?: Json | null
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "viability_history_analysis_id_fkey"
            columns: ["analysis_id"]
            isOneToOne: false
            referencedRelation: "viability_analyses"
            referencedColumns: ["id"]
          },
        ]
      }
      viability_tax_regimes: {
        Row: {
          applicable_commerce: boolean | null
          applicable_industry: boolean | null
          applicable_mixed: boolean | null
          applicable_services: boolean | null
          created_at: string | null
          description: string | null
          id: string
          internal_code: string | null
          is_active: boolean | null
          name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          applicable_commerce?: boolean | null
          applicable_industry?: boolean | null
          applicable_mixed?: boolean | null
          applicable_services?: boolean | null
          created_at?: string | null
          description?: string | null
          id?: string
          internal_code?: string | null
          is_active?: boolean | null
          name: string
          updated_at?: string | null
        }
        Update: {
          applicable_commerce?: boolean | null
          applicable_industry?: boolean | null
          applicable_mixed?: boolean | null
          applicable_services?: boolean | null
          created_at?: string | null
          description?: string | null
          id?: string
          internal_code?: string | null
          is_active?: boolean | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      viability_taxes: {
        Row: {
          acronym: string
          additional_limit: number | null
          additional_rate: number | null
          allows_credit: boolean | null
          base_calculation_formula: string | null
          created_at: string | null
          credit_rate: number | null
          id: string
          incidence_type: string | null
          is_active: boolean | null
          main_rate: number | null
          name: string
          periodicity: string | null
          presumption_rate: number | null
          regime_id: string | null
          sphere: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          acronym: string
          additional_limit?: number | null
          additional_rate?: number | null
          allows_credit?: boolean | null
          base_calculation_formula?: string | null
          created_at?: string | null
          credit_rate?: number | null
          id?: string
          incidence_type?: string | null
          is_active?: boolean | null
          main_rate?: number | null
          name: string
          periodicity?: string | null
          presumption_rate?: number | null
          regime_id?: string | null
          sphere?: string | null
          updated_at?: string | null
        }
        Update: {
          acronym?: string
          additional_limit?: number | null
          additional_rate?: number | null
          allows_credit?: boolean | null
          base_calculation_formula?: string | null
          created_at?: string | null
          credit_rate?: number | null
          id?: string
          incidence_type?: string | null
          is_active?: boolean | null
          main_rate?: number | null
          name?: string
          periodicity?: string | null
          presumption_rate?: number | null
          regime_id?: string | null
          sphere?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "viability_taxes_regime_id_fkey"
            columns: ["regime_id"]
            isOneToOne: false
            referencedRelation: "viability_tax_regimes"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_expedition_items: {
        Row: {
          cfop: string | null
          component_selections: Json | null
          created_at: string
          expedition_id: string
          id: string
          kit_action: string | null
          kit_components_snapshot: Json | null
          kit_replacement_serial_id: string | null
          ncm: string | null
          nota_numero: string | null
          nota_qty_original: number | null
          order_item_id: string | null
          product_id: string
          product_name: string
          quantity: number
          separado: boolean
          separado_em: string | null
          separado_por: string | null
          serial_number_ids: string[] | null
          sku: string | null
          source_company_id: string | null
          source_kit_instance_id: string | null
          valor_unitario: number | null
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          component_selections?: Json | null
          created_at?: string
          expedition_id: string
          id?: string
          kit_action?: string | null
          kit_components_snapshot?: Json | null
          kit_replacement_serial_id?: string | null
          ncm?: string | null
          nota_numero?: string | null
          nota_qty_original?: number | null
          order_item_id?: string | null
          product_id: string
          product_name: string
          quantity?: number
          separado?: boolean
          separado_em?: string | null
          separado_por?: string | null
          serial_number_ids?: string[] | null
          sku?: string | null
          source_company_id?: string | null
          source_kit_instance_id?: string | null
          valor_unitario?: number | null
        }
        Update: {
          cfop?: string | null
          component_selections?: Json | null
          created_at?: string
          expedition_id?: string
          id?: string
          kit_action?: string | null
          kit_components_snapshot?: Json | null
          kit_replacement_serial_id?: string | null
          ncm?: string | null
          nota_numero?: string | null
          nota_qty_original?: number | null
          order_item_id?: string | null
          product_id?: string
          product_name?: string
          quantity?: number
          separado?: boolean
          separado_em?: string | null
          separado_por?: string | null
          serial_number_ids?: string[] | null
          sku?: string | null
          source_company_id?: string | null
          source_kit_instance_id?: string | null
          valor_unitario?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_expedition_items_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "warehouse_expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expedition_items_kit_replacement_serial_id_fkey"
            columns: ["kit_replacement_serial_id"]
            isOneToOne: false
            referencedRelation: "product_serial_numbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expedition_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expedition_items_source_company_id_fkey"
            columns: ["source_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expedition_items_source_kit_instance_id_fkey"
            columns: ["source_kit_instance_id"]
            isOneToOne: false
            referencedRelation: "kit_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_expedition_payments: {
        Row: {
          company_id: string
          created_at: string | null
          created_by: string | null
          data_pagamento: string | null
          descricao: string | null
          expedition_id: string
          forma_pagamento: string | null
          id: string
          pagador_documento: string | null
          pagador_nome: string | null
          valor: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          created_by?: string | null
          data_pagamento?: string | null
          descricao?: string | null
          expedition_id: string
          forma_pagamento?: string | null
          id?: string
          pagador_documento?: string | null
          pagador_nome?: string | null
          valor?: number
        }
        Update: {
          company_id?: string
          created_at?: string | null
          created_by?: string | null
          data_pagamento?: string | null
          descricao?: string | null
          expedition_id?: string
          forma_pagamento?: string | null
          id?: string
          pagador_documento?: string | null
          pagador_nome?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_expedition_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expedition_payments_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "warehouse_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_expedition_unlinked_items: {
        Row: {
          cfop: string | null
          created_at: string | null
          expedition_id: string | null
          id: string
          ncm: string | null
          nota_numero: string | null
          nota_qty_original: number | null
          product_code: string
          product_description: string
          quantity: number
          total_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cfop?: string | null
          created_at?: string | null
          expedition_id?: string | null
          id?: string
          ncm?: string | null
          nota_numero?: string | null
          nota_qty_original?: number | null
          product_code: string
          product_description: string
          quantity: number
          total_price: number
          unit_price: number
        }
        Update: {
          cfop?: string | null
          created_at?: string | null
          expedition_id?: string | null
          id?: string
          ncm?: string | null
          nota_numero?: string | null
          nota_qty_original?: number | null
          product_code?: string
          product_description?: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_expedition_unlinked_items_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "warehouse_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_expeditions: {
        Row: {
          acao_em: string | null
          baixa_estoque: boolean | null
          cliente_nome: string | null
          company_id: string
          cotacao_numero: string | null
          created_at: string
          created_by: string | null
          data_venda: string | null
          expedicao_parcial: boolean
          fotos: string[] | null
          id: string
          issuer_company_id: string | null
          nfe_details: Json | null
          nota_fiscal_url: string | null
          nota_fiscal_xml_url: string | null
          notas_fiscais: NonNullable<Json>
          numero_nota: string | null
          observacao: string | null
          pedido_numero: string | null
          quote_id: string | null
          source_branch_id: string | null
          source_scope: string | null
          status: string
          termo_autorizacao_url: string | null
          termo_gerado_url: string | null
          termos_autorizacao_urls: string[]
          updated_at: string
          valor_nota: number | null
          valor_venda: number | null
          warehouse_id: string | null
          warehouse_order_id: string | null
          xml_venda: string | null
        }
        ComputedFields: never
        Insert: {
          acao_em?: string | null
          baixa_estoque?: boolean | null
          cliente_nome?: string | null
          company_id: string
          cotacao_numero?: string | null
          created_at?: string
          created_by?: string | null
          data_venda?: string | null
          expedicao_parcial?: boolean
          fotos?: string[] | null
          id?: string
          issuer_company_id?: string | null
          nfe_details?: Json | null
          nota_fiscal_url?: string | null
          nota_fiscal_xml_url?: string | null
          notas_fiscais?: NonNullable<Json>
          numero_nota?: string | null
          observacao?: string | null
          pedido_numero?: string | null
          quote_id?: string | null
          source_branch_id?: string | null
          source_scope?: string | null
          status?: string
          termo_autorizacao_url?: string | null
          termo_gerado_url?: string | null
          termos_autorizacao_urls?: string[]
          updated_at?: string
          valor_nota?: number | null
          valor_venda?: number | null
          warehouse_id?: string | null
          warehouse_order_id?: string | null
          xml_venda?: string | null
        }
        Update: {
          acao_em?: string | null
          baixa_estoque?: boolean | null
          cliente_nome?: string | null
          company_id?: string
          cotacao_numero?: string | null
          created_at?: string
          created_by?: string | null
          data_venda?: string | null
          expedicao_parcial?: boolean
          fotos?: string[] | null
          id?: string
          issuer_company_id?: string | null
          nfe_details?: Json | null
          nota_fiscal_url?: string | null
          nota_fiscal_xml_url?: string | null
          notas_fiscais?: NonNullable<Json>
          numero_nota?: string | null
          observacao?: string | null
          pedido_numero?: string | null
          quote_id?: string | null
          source_branch_id?: string | null
          source_scope?: string | null
          status?: string
          termo_autorizacao_url?: string | null
          termo_gerado_url?: string | null
          termos_autorizacao_urls?: string[]
          updated_at?: string
          valor_nota?: number | null
          valor_venda?: number | null
          warehouse_id?: string | null
          warehouse_order_id?: string | null
          xml_venda?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_expeditions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expeditions_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expeditions_source_branch_id_fkey"
            columns: ["source_branch_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expeditions_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_expeditions_warehouse_order_id_fkey"
            columns: ["warehouse_order_id"]
            isOneToOne: false
            referencedRelation: "warehouse_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_order_items: {
        Row: {
          comentario: string | null
          created_at: string
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          product_sku: string | null
          qty_expedited: number
          qty_invoiced: number
          qty_separated: number
          quantity: number
          source_company_id: string | null
          source_company_name: string | null
        }
        ComputedFields: never
        Insert: {
          comentario?: string | null
          created_at?: string
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          product_sku?: string | null
          qty_expedited?: number
          qty_invoiced?: number
          qty_separated?: number
          quantity?: number
          source_company_id?: string | null
          source_company_name?: string | null
        }
        Update: {
          comentario?: string | null
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          product_sku?: string | null
          qty_expedited?: number
          qty_invoiced?: number
          qty_separated?: number
          quantity?: number
          source_company_id?: string | null
          source_company_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "warehouse_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_order_sequences: {
        Row: {
          company_id: string
          last_number: number
          tipo: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          last_number?: number
          tipo: string
        }
        Update: {
          company_id?: string
          last_number?: number
          tipo?: string
        }
        Relationships: []
      }
      warehouse_orders: {
        Row: {
          comentario: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name: string | null
          delivered_at: string | null
          delivered_by: string | null
          destino: string | null
          foto_entrega_url: string | null
          fotos_saida: string[] | null
          fulfillment_status: string
          id: string
          motivo: string | null
          observacao_saida: string | null
          order_number: string
          pdf_url: string | null
          quote_id: string | null
          quote_number: string | null
          responsavel_id: string | null
          responsavel_nome: string | null
          status: string
          termo_assinado_url: string | null
          tipo: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        ComputedFields: never
        Insert: {
          comentario?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          delivered_at?: string | null
          delivered_by?: string | null
          destino?: string | null
          foto_entrega_url?: string | null
          fotos_saida?: string[] | null
          fulfillment_status?: string
          id?: string
          motivo?: string | null
          observacao_saida?: string | null
          order_number: string
          pdf_url?: string | null
          quote_id?: string | null
          quote_number?: string | null
          responsavel_id?: string | null
          responsavel_nome?: string | null
          status?: string
          termo_assinado_url?: string | null
          tipo?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          comentario?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          delivered_at?: string | null
          delivered_by?: string | null
          destino?: string | null
          foto_entrega_url?: string | null
          fotos_saida?: string[] | null
          fulfillment_status?: string
          id?: string
          motivo?: string | null
          observacao_saida?: string | null
          order_number?: string
          pdf_url?: string | null
          quote_id?: string | null
          quote_number?: string | null
          responsavel_id?: string | null
          responsavel_nome?: string | null
          status?: string
          termo_assinado_url?: string | null
          tipo?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pdv_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_orders_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_return_items: {
        Row: {
          created_at: string
          expedition_item_id: string
          id: string
          product_id: string
          quantity: number
          return_id: string
          serial_number_ids: string[] | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expedition_item_id: string
          id?: string
          product_id: string
          quantity?: number
          return_id: string
          serial_number_ids?: string[] | null
        }
        Update: {
          created_at?: string
          expedition_item_id?: string
          id?: string
          product_id?: string
          quantity?: number
          return_id?: string
          serial_number_ids?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_return_items_expedition_item_id_fkey"
            columns: ["expedition_item_id"]
            isOneToOne: false
            referencedRelation: "warehouse_expedition_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_return_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "warehouse_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_returns: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          expedition_id: string
          id: string
          observations: string | null
          reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          expedition_id: string
          id?: string
          observations?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          expedition_id?: string
          id?: string
          observations?: string | null
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_returns_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_returns_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "warehouse_expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_separation_items: {
        Row: {
          created_at: string
          id: string
          item_photos: string[]
          kit_action: string | null
          kit_replacement_serial_id: string | null
          order_item_id: string | null
          product_id: string
          product_name: string
          product_sku: string | null
          quantity: number
          separation_id: string
          serial_number_ids: string[] | null
          source_company_id: string
          source_kit_instance_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_photos?: string[]
          kit_action?: string | null
          kit_replacement_serial_id?: string | null
          order_item_id?: string | null
          product_id: string
          product_name: string
          product_sku?: string | null
          quantity: number
          separation_id: string
          serial_number_ids?: string[] | null
          source_company_id: string
          source_kit_instance_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          item_photos?: string[]
          kit_action?: string | null
          kit_replacement_serial_id?: string | null
          order_item_id?: string | null
          product_id?: string
          product_name?: string
          product_sku?: string | null
          quantity?: number
          separation_id?: string
          serial_number_ids?: string[] | null
          source_company_id?: string
          source_kit_instance_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_separation_items_kit_replacement_serial_id_fkey"
            columns: ["kit_replacement_serial_id"]
            isOneToOne: false
            referencedRelation: "product_serial_numbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_separation_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_separation_items_separation_id_fkey"
            columns: ["separation_id"]
            isOneToOne: false
            referencedRelation: "warehouse_separations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_separation_items_source_company_id_fkey"
            columns: ["source_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_separation_items_source_kit_instance_id_fkey"
            columns: ["source_kit_instance_id"]
            isOneToOne: false
            referencedRelation: "kit_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_separations: {
        Row: {
          attachments: NonNullable<Json>
          checklist: NonNullable<Json>
          company_id: string
          conferente: string | null
          created_at: string
          created_by: string | null
          destination: string | null
          expedited_at: string | null
          id: string
          notes: string | null
          peso_kg: number | null
          priority: string
          separated_at: string | null
          separation_photos: string[] | null
          source_branch_id: string | null
          source_scope: string | null
          status: string
          title: string
          transportadora: string | null
          updated_at: string
          volumes: number | null
          warehouse_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          checklist?: NonNullable<Json>
          company_id: string
          conferente?: string | null
          created_at?: string
          created_by?: string | null
          destination?: string | null
          expedited_at?: string | null
          id?: string
          notes?: string | null
          peso_kg?: number | null
          priority?: string
          separated_at?: string | null
          separation_photos?: string[] | null
          source_branch_id?: string | null
          source_scope?: string | null
          status?: string
          title: string
          transportadora?: string | null
          updated_at?: string
          volumes?: number | null
          warehouse_order_id?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          checklist?: NonNullable<Json>
          company_id?: string
          conferente?: string | null
          created_at?: string
          created_by?: string | null
          destination?: string | null
          expedited_at?: string | null
          id?: string
          notes?: string | null
          peso_kg?: number | null
          priority?: string
          separated_at?: string | null
          separation_photos?: string[] | null
          source_branch_id?: string | null
          source_scope?: string | null
          status?: string
          title?: string
          transportadora?: string | null
          updated_at?: string
          volumes?: number | null
          warehouse_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_separations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_separations_source_branch_id_fkey"
            columns: ["source_branch_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_separations_warehouse_order_id_fkey"
            columns: ["warehouse_order_id"]
            isOneToOne: false
            referencedRelation: "warehouse_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_stock_movements: {
        Row: {
          company_id: string
          created_at: string | null
          created_by: string | null
          id: string
          product_id: string
          quantity: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          type: string
          warehouse_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          product_id: string
          quantity: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          type: string
          warehouse_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          product_id?: string
          quantity?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          type?: string
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "warehouse_stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouse_stock_movements_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouse_writeoffs: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          fotos: string[] | null
          id: string
          observacao: string
          product_id: string | null
          product_name: string
          quantity: number
          tipo: string
          writeoff_number: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          fotos?: string[] | null
          id?: string
          observacao: string
          product_id?: string | null
          product_name: string
          quantity: number
          tipo: string
          writeoff_number: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          fotos?: string[] | null
          id?: string
          observacao?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          tipo?: string
          writeoff_number?: string
        }
        Relationships: []
      }
      warehouses: {
        Row: {
          ativo: boolean
          company_id: string
          created_at: string
          endereco: string | null
          id: string
          nome: string
          observacao: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          company_id: string
          created_at?: string
          endereco?: string | null
          id?: string
          nome: string
          observacao?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          company_id?: string
          created_at?: string
          endereco?: string | null
          id?: string
          nome?: string
          observacao?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      waveerp_integrations: {
        Row: {
          company_id: string
          connection_status: string | null
          created_at: string
          id: string
          last_connected_at: string | null
          server_url: string
          updated_at: string
          wave_password_encrypted: string | null
          wave_username: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          connection_status?: string | null
          created_at?: string
          id?: string
          last_connected_at?: string | null
          server_url: string
          updated_at?: string
          wave_password_encrypted?: string | null
          wave_username: string
        }
        Update: {
          company_id?: string
          connection_status?: string | null
          created_at?: string
          id?: string
          last_connected_at?: string | null
          server_url?: string
          updated_at?: string
          wave_password_encrypted?: string | null
          wave_username?: string
        }
        Relationships: [
          {
            foreignKeyName: "waveerp_integrations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_connection_secrets: {
        Row: {
          connection_id: string
          created_at: string
          instance_token: string | null
          updated_at: string
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          connection_id: string
          created_at?: string
          instance_token?: string | null
          updated_at?: string
          webhook_secret?: string
        }
        Update: {
          connection_id?: string
          created_at?: string
          instance_token?: string | null
          updated_at?: string
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_connection_secrets_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_connections: {
        Row: {
          company_id: string | null
          created_at: string
          created_by: string | null
          id: string
          instance_id: string | null
          is_default: boolean
          last_status_at: string | null
          name: string
          owner_id: string
          owner_type: string
          phone_number: string | null
          provider: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          instance_id?: string | null
          is_default?: boolean
          last_status_at?: string | null
          name: string
          owner_id: string
          owner_type: string
          phone_number?: string | null
          provider?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          instance_id?: string | null
          is_default?: boolean
          last_status_at?: string | null
          name?: string
          owner_id?: string
          owner_type?: string
          phone_number?: string | null
          provider?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_connections_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_events_log: {
        Row: {
          connection_id: string | null
          created_at: string
          event_key: string | null
          event_type: string | null
          id: string
          payload: Json | null
        }
        ComputedFields: never
        Insert: {
          connection_id?: string | null
          created_at?: string
          event_key?: string | null
          event_type?: string | null
          id?: string
          payload?: Json | null
        }
        Update: {
          connection_id?: string | null
          created_at?: string
          event_key?: string | null
          event_type?: string | null
          id?: string
          payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_events_log_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages: {
        Row: {
          company_id: string | null
          connection_id: string | null
          content: string | null
          created_at: string
          created_by: string | null
          direction: string
          document_ref: string | null
          error: string | null
          external_message_id: string | null
          from_phone: string | null
          id: string
          message_type: string
          owner_id_snapshot: string
          owner_type_snapshot: string
          status: string
          tenant_id: string
          to_phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          connection_id?: string | null
          content?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          document_ref?: string | null
          error?: string | null
          external_message_id?: string | null
          from_phone?: string | null
          id?: string
          message_type?: string
          owner_id_snapshot: string
          owner_type_snapshot: string
          status?: string
          tenant_id: string
          to_phone: string
          updated_at?: string
        }
        Update: {
          company_id?: string | null
          connection_id?: string | null
          content?: string | null
          created_at?: string
          created_by?: string | null
          direction?: string
          document_ref?: string | null
          error?: string | null
          external_message_id?: string | null
          from_phone?: string | null
          id?: string
          message_type?: string
          owner_id_snapshot?: string
          owner_type_snapshot?: string
          status?: string
          tenant_id?: string
          to_phone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: {
          category: string
          company_id: string | null
          content: string
          created_at: string
          id: string
          is_default: boolean | null
          name: string
          tenant_id: string | null
          updated_at: string
          variables: Json | null
        }
        ComputedFields: never
        Insert: {
          category: string
          company_id?: string | null
          content: string
          created_at?: string
          id?: string
          is_default?: boolean | null
          name: string
          tenant_id?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Update: {
          category?: string
          company_id?: string | null
          content?: string
          created_at?: string
          id?: string
          is_default?: boolean | null
          name?: string
          tenant_id?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_templates_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      company_store_config_public: {
        Row: {
          ativo: boolean | null
          company_id: string | null
          created_at: string | null
          id: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          company_id?: string | null
          created_at?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Update: {
          ativo?: boolean | null
          company_id?: string | null
          created_at?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_store_config_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employees_safe: {
        Row: {
          cargo: string | null
          company_id: string | null
          created_at: string | null
          data_admissao: string | null
          data_demissao: string | null
          departamento: string | null
          id: string | null
          nome: string | null
          status: string | null
          tipo_colaborador: string | null
          tipo_contrato: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cargo?: string | null
          company_id?: string | null
          created_at?: string | null
          data_admissao?: string | null
          data_demissao?: string | null
          departamento?: string | null
          id?: string | null
          nome?: string | null
          status?: string | null
          tipo_colaborador?: string | null
          tipo_contrato?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          cargo?: string | null
          company_id?: string | null
          created_at?: string | null
          data_admissao?: string | null
          data_demissao?: string | null
          departamento?: string | null
          id?: string | null
          nome?: string | null
          status?: string | null
          tipo_colaborador?: string | null
          tipo_contrato?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      team_performance_metrics: {
        Row: {
          avatar_url: string | null
          avg_hours_to_complete: number | null
          completed_this_month: number | null
          full_name: string | null
          on_time_count: number | null
          on_time_percentage: number | null
          on_time_this_month: number | null
          tenant_id: string | null
          total_completed: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _apply_kit_action_for_item: {
        Args: {
          p_company_id: string
          p_kit_action: string
          p_performed_by: string
          p_product_id: string
          p_reference_id: string
          p_reference_table: string
          p_replacement_serial_id: string
          p_serial_id: string
          p_source_kit_instance_id: string
        }
        Returns: undefined
      }
      adjust_product_reservation: {
        Args: { _delta: number; _product_id: string }
        Returns: undefined
      }
      apply_routine_template_to_company: {
        Args: { _company_id: string; _template_id: string }
        Returns: string
      }
      attach_sale_invoice: {
        Args: {
          p_chave?: string
          p_emitida_em?: string
          p_file_path: string
          p_numero: string
          p_observacao?: string
          p_origem?: string
          p_sale_id: string
          p_xml_path?: string
        }
        Returns: Json
      }
      attach_sale_payment_receipt: {
        Args: {
          p_file_path: string
          p_observacao?: string
          p_origem?: string
          p_sale_id: string
        }
        Returns: Json
      }
      calcular_simples_nacional: {
        Args: {
          _anexo_servicos?: string
          _company_id: string
          _competencia: string
          _folha12?: number
          _rbt12?: number
          _receita_comercio?: number
          _receita_servicos?: number
        }
        Returns: Json
      }
      can_access_company: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_company_financials: {
        Args: { p_company_id: string; p_user_id: string }
        Returns: boolean
      }
      can_access_employee_pii: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_process_credentials: {
        Args: { _user_id: string }
        Returns: boolean
      }
      can_access_storage_company_folder: {
        Args: { _object_name: string; _user_id: string }
        Returns: boolean
      }
      can_add_client_user: { Args: { p_company_id: string }; Returns: boolean }
      can_edit_help: { Args: { _user_id?: string }; Returns: boolean }
      can_manage_company_financial_settings: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_company_fiscal: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_ncm: { Args: { _user_id: string }; Returns: boolean }
      can_manage_office_spedy: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_waveerp: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      can_recognize_company_payables: {
        Args: { p_company_id: string }
        Returns: boolean
      }
      cancel_customer_advance: { Args: { p_advance_id: string }; Returns: Json }
      change_lavajato_order_service: {
        Args: {
          _company_id: string
          _item_id: string
          _order_id: string
          _service_id: string
        }
        Returns: Json
      }
      check_product_dependencies: {
        Args: { p_product_id: string }
        Returns: Json
      }
      claim_sefaz_document_sync: {
        Args: { p_company_id: string }
        Returns: string
      }
      company_in_my_tenant: { Args: { _company_id: string }; Returns: boolean }
      company_storage_has_room: { Args: { _folder: string }; Returns: boolean }
      complete_lavajato_stage: { Args: { p_order_id: string }; Returns: number }
      confirm_purchase_receiving: {
        Args: {
          p_defer_stock?: boolean
          p_items: Json
          p_operation_id: string
          p_purchase_id: string
        }
        Returns: Json
      }
      consume_customer_advance: {
        Args: {
          p_amount: number
          p_company_id: string
          p_customer_key: string
          p_data?: string
          p_descricao?: string
          p_operation_id: string
          p_referencia?: string
        }
        Returns: number
      }
      correct_lavajato_fiado_values: {
        Args: { p_discount?: number; p_items: Json; p_order_id: string }
        Returns: number
      }
      count_active_client_users: {
        Args: { p_company_id: string }
        Returns: number
      }
      decrypt_sensitive_text: {
        Args: { encrypted_data: string; row_id: string }
        Returns: string
      }
      delete_employee_commission_rate: {
        Args: { p_rate_id: string }
        Returns: Json
      }
      delete_lavajato_sale: {
        Args: { _company_id: string; _order_id: string }
        Returns: Json
      }
      employee_commission_rate_at: {
        Args: { p_date: string; p_employee_id: string }
        Returns: number
      }
      encrypt_sensitive_text: {
        Args: { plain_text: string; row_id: string }
        Returns: string
      }
      ensure_competence: {
        Args: { _ano_mes: string }
        Returns: {
          aberta_em: string
          ano_mes: string
          company_id: string | null
          created_at: string
          fechada_em: string | null
          fechada_por: string | null
          id: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "competences"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      expire_quotes: { Args: Record<PropertyKey, never>; Returns: number }
      finalize_purchase_receiving_stock: {
        Args: { p_purchase_id: string }
        Returns: Json
      }
      fiscal_revenue_invoices: {
        Args: { _company_id: string; _month: string; _offset?: number }
        Returns: {
          access_key: string
          issued_at: string
          issuer_document: string
          model: string
          numero: string
          production_confirmed: boolean
          receiver_name: string
          series: string
          source: string
          source_id: string
          status: string
          valor: number
        }[]
      }
      force_delete_product: {
        Args: { p_product_id: string }
        Returns: undefined
      }
      force_sync_company_sns: {
        Args: { p_company_id: string }
        Returns: number
      }
      gen_launch_code: { Args: { _company_id: string }; Returns: string }
      get_company_branches: {
        Args: { p_company_id: string }
        Returns: {
          cnpj: string
          email: string
          endereco_cidade: string
          endereco_uf: string
          id: string
          nome_fantasia: string
          razao_social: string
          regime_tributario: string
          status: string
          telefone: string
        }[]
      }
      get_company_certificate_password: {
        Args: { p_company_id: string }
        Returns: string
      }
      get_company_spedy_api_key: {
        Args: { p_company_id: string }
        Returns: string
      }
      get_company_spedy_api_key_env: {
        Args: { p_company_id: string; p_environment: string }
        Returns: string
      }
      get_company_spedy_company_api_key: {
        Args: { p_company_id: string }
        Returns: string
      }
      get_company_spedy_company_api_key_env: {
        Args: { p_company_id: string; p_environment: string }
        Returns: string
      }
      get_cost_center_summary: {
        Args: { _company_ids: string[]; _date_from: string; _date_to: string }
        Returns: {
          cost_center_id: string
          cost_center_nome: string
          mes: string
          origem: string
          total: number
        }[]
      }
      get_filtered_product_serial_counts: {
        Args: { p_company_id: string; p_warehouse_ids?: string[] }
        Returns: {
          available_count: number
          in_kit_count: number
          product_id: string
        }[]
      }
      get_filtered_product_serial_counts_multi: {
        Args: { p_company_ids: string[] }
        Returns: {
          available_count: number
          in_kit_count: number
          product_id: string
        }[]
      }
      get_food_customer_orders: {
        Args: { _phone: string; _store_id: string }
        Returns: Json
      }
      get_food_order_tracking: { Args: { _order_id: string }; Returns: Json }
      get_gov_password: { Args: { process_id: string }; Returns: string }
      get_lavajato_app_by_slug: {
        Args: { _slug: string }
        Returns: {
          app_nome: string
          company_id: string
          cor_tema: string
          logo_url: string
        }[]
      }
      get_leave_medical_details: {
        Args: { p_leave_id: string }
        Returns: {
          cid: string
          documento_url: string
          motivo: string
        }[]
      }
      get_office_spedy_api_key: {
        Args: { p_environment: string; p_tenant_id: string }
        Returns: string
      }
      get_office_spedy_credentials_status: {
        Args: { p_tenant_id?: string }
        Returns: {
          configured: boolean
          environment: string
          updated_at: string
        }[]
      }
      get_process_access_credentials: {
        Args: { access_id: string }
        Returns: Json
      }
      get_product_serial_counts: {
        Args: { p_company_id: string }
        Returns: {
          available_count: number
          in_kit_count: number
          product_id: string
        }[]
      }
      get_public_kit_data: {
        Args: { p_company_id: string }
        Returns: {
          description: string
          fixed_discount_percentage: number
          id: string
          image_url: string
          mounted_count: number
          name: string
          price: number
          price_bronze: number
          price_ouro: number
          price_prata: number
          sku: string
        }[]
      }
      get_service_provider_password: {
        Args: { p_company_id: string }
        Returns: string
      }
      get_store_customer_orders: {
        Args: { p_company_id: string; p_customer_id: string }
        Returns: {
          company_id: string
          comprovante_url: string | null
          created_at: string
          customer_id: string
          desconto_nome: string | null
          desconto_valor: number | null
          fiscal_scenario_id: string | null
          forma_entrega: string | null
          forma_pagamento: string
          id: string
          kit_id: string | null
          motivo_cancelamento: string | null
          nota_fiscal_numero: string | null
          nota_fiscal_url: string | null
          observacao: string | null
          order_number: string | null
          parcelas: number
          pipeline_stage: string | null
          preco_original: number | null
          preco_total: number
          preco_unitario: number
          product_id: string | null
          produto_nome: string
          qty_invoiced: number
          quantidade: number
          retirada_dados_preenchidos_em: string | null
          retirada_ordem_criada: boolean
          retirada_recebedor_cpf: string | null
          retirada_recebedor_nome: string | null
          retirada_recebedor_rg: string | null
          retirada_veiculo_cor: string | null
          retirada_veiculo_modelo: string | null
          retirada_veiculo_placa: string | null
          salesperson_id: string | null
          serial_numbers_assigned: Json | null
          source_company_id: string | null
          source_company_name: string | null
          status: string
          updated_at: string
          vendedor_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "store_orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_team_performance_metrics: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          avg_hours_to_complete: number
          completed_this_month: number
          full_name: string
          on_time_count: number
          on_time_percentage: number
          on_time_this_month: number
          tenant_id: string
          total_completed: number
          user_id: string
        }[]
      }
      get_tenant_storage_usage: {
        Args: { _tenant_id: string }
        Returns: {
          limit_bytes: number
          used_bytes: number
        }[]
      }
      get_user_companies: { Args: { _user_id: string }; Returns: string[] }
      get_user_departments: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["department_type"][]
      }
      get_user_member_ids: { Args: { _user_id: string }; Returns: string[] }
      get_user_tenant_id: { Args: { _user_id?: string }; Returns: string }
      get_waveerp_password: { Args: { p_company_id: string }; Returns: string }
      has_active_company_membership: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_gov_password: { Args: { process_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hash_api_key: { Args: { api_key: string }; Returns: string }
      inbound_invoice_number: {
        Args: { _access_key: string; _numero: string }
        Returns: string
      }
      insert_process_access: {
        Args: {
          p_access_type: string
          p_login?: string
          p_notes?: string
          p_password?: string
          p_portal_url?: string
          p_process_id: string
        }
        Returns: string
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_client_admin_of_company: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      is_company_member: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      is_company_rh: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      is_demand_internal_assignee: {
        Args: { _demand_id: string; _user_id: string }
        Returns: boolean
      }
      is_demand_participant: {
        Args: { _demand_id: string; _user_id: string }
        Returns: boolean
      }
      is_help_admin: { Args: { _user_id?: string }; Returns: boolean }
      is_internal_user:
        | { Args: Record<PropertyKey, never>; Returns: boolean }
        | { Args: { _user_id: string }; Returns: boolean }
      is_member_of_company_group: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      is_member_of_company_or_parent: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      is_responsible_for_company: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      is_stocked_kit_product: {
        Args: { p_kit_instance_id?: string; p_product_id: string }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id?: string }; Returns: boolean }
      list_lavajato_washers: {
        Args: { p_company_id: string }
        Returns: {
          commission_percent: number
          id: string
          nome: string
        }[]
      }
      login_site_v2: {
        Args: { p_email: string; p_password: string }
        Returns: Json
      }
      my_storage_usage: {
        Args: { _company_id?: string }
        Returns: {
          limit_bytes: number
          used_bytes: number
        }[]
      }
      next_quote_number: { Args: { _company_id: string }; Returns: string }
      next_warehouse_order_number: {
        Args: { p_company_id: string; p_tipo: string }
        Returns: string
      }
      normalize_sefaz_competencia: { Args: { p: string }; Returns: string }
      process_merchandise_return: {
        Args: {
          p_expedition_id: string
          p_items: Json
          p_return_id: string
          p_user_id?: string
        }
        Returns: undefined
      }
      reassign_and_delete_product: {
        Args: { p_product_id: string; p_replacement_id: string }
        Returns: undefined
      }
      recalc_warehouse_order_fulfillment: {
        Args: { p_order_item_id: string }
        Returns: undefined
      }
      reconcile_payroll_payable: {
        Args: { p_entry: string }
        Returns: undefined
      }
      record_payable_payment: {
        Args: {
          p_amount: number
          p_date: string
          p_method: string
          p_note: string
          p_operation_id: string
          p_transaction_id: string
        }
        Returns: string
      }
      record_payroll_payment: {
        Args: {
          p_amount: number
          p_date: string
          p_entry_id: string
          p_method: string
          p_note: string
          p_operation_id: string
        }
        Returns: string
      }
      register_contract_execution:
        | {
            Args: {
              p_contract_id: string
              p_description: string
              p_due_date: string
              p_installments: number
              p_items: Json
              p_operation_key: string
              p_payment_method: string
              p_performed_at: string
            }
            Returns: {
              execution_id: string
              sale_id: string
              sale_number: number
              total: number
            }[]
          }
        | {
            Args: {
              p_contract_id: string
              p_customer_id?: string
              p_description: string
              p_due_date: string
              p_installments: number
              p_items: Json
              p_operation_key: string
              p_payment_method: string
              p_performed_at: string
            }
            Returns: {
              execution_id: string
              sale_id: string
              sale_number: number
              total: number
            }[]
          }
      register_employee_time_punch: {
        Args: {
          p_accuracy: number
          p_company_id: string
          p_latitude: number
          p_longitude: number
          p_operation_id: string
          p_punch_type: string
        }
        Returns: {
          accuracy: number
          company_id: string
          created_at: string
          employee_name: string
          id: string
          latitude: number
          longitude: number
          member_id: string
          operation_id: string
          punch_type: string
          punched_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "employee_time_punches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reverse_customer_advance_usage: {
        Args: { p_company_id: string; p_operation_id: string }
        Returns: number
      }
      reverse_financial_receipt: {
        Args: { p_transaction_id: string }
        Returns: Json
      }
      reverse_purchase_receiving: {
        Args: { p_purchase_id: string }
        Returns: Json
      }
      reverse_receivable_payment: {
        Args: {
          p_advance_ref?: string
          p_kind: string
          p_operation_id?: string
          p_payment_id: string
        }
        Returns: Json
      }
      revert_purchase_receiving: {
        Args: { p_purchase_id: string }
        Returns: Json
      }
      rh_sync_weekly_commission: {
        Args: { p_company?: string }
        Returns: undefined
      }
      save_company_purchase_logistics: {
        Args: { p_company_id: string; p_types: Json }
        Returns: Json
      }
      save_employee_commission_rate: {
        Args: {
          p_employee_id: string
          p_observacao?: string
          p_percent: number
          p_rate_id?: string
          p_vigente_desde: string
        }
        Returns: Json
      }
      save_employee_commission_types: {
        Args: {
          p_addon_percent: number
          p_employee_id: string
          p_observacao?: string
          p_percent: number
          p_rate_id?: string
          p_vigente_desde: string
          p_washing_percent: number
        }
        Returns: Json
      }
      save_office_accountant: {
        Args: {
          p_accountant_id: string
          p_company_ids: string[]
          p_data: Json
          p_tenant_id: string
        }
        Returns: string
      }
      save_simples_period_with_history: {
        Args: {
          _company_id: string
          _history: Json
          _month: string
          _period: Json
        }
        Returns: string
      }
      search_quote_ids: {
        Args: { p_company_id: string; p_term: string }
        Returns: {
          matched_products: string[]
          quote_id: string
        }[]
      }
      seed_default_lavajato_catalog: {
        Args: { p_company_id: string }
        Returns: Json
      }
      set_company_certificate_password: {
        Args: { p_company_id: string; p_password: string }
        Returns: undefined
      }
      set_company_spedy_api_key: {
        Args: { p_api_key: string; p_company_id: string }
        Returns: undefined
      }
      set_company_spedy_api_key_env: {
        Args: { p_api_key: string; p_company_id: string; p_environment: string }
        Returns: undefined
      }
      set_company_spedy_company_api_key: {
        Args: { p_api_key: string; p_company_id: string }
        Returns: undefined
      }
      set_company_spedy_company_api_key_env: {
        Args: { p_api_key: string; p_company_id: string; p_environment: string }
        Returns: undefined
      }
      set_gov_password: {
        Args: { new_password: string; process_id: string }
        Returns: undefined
      }
      set_office_spedy_api_key: {
        Args: { p_api_key: string; p_environment: string; p_tenant_id?: string }
        Returns: undefined
      }
      set_process_access_credentials: {
        Args: { access_id: string; new_login: string; new_password: string }
        Returns: undefined
      }
      set_service_provider_password: {
        Args: { p_company_id: string; p_password: string }
        Returns: undefined
      }
      set_waveerp_password: {
        Args: { p_company_id: string; p_password: string }
        Returns: undefined
      }
      start_lavajato_stage: {
        Args: { p_employee_id: string; p_item_id: string; p_order_id: string }
        Returns: Json
      }
      start_lavajato_washing: {
        Args: {
          p_addon_executors?: Json
          p_employee_id: string
          p_order_id: string
        }
        Returns: string
      }
      storage_limit_for_plan: { Args: { _plano: string }; Returns: number }
      store_customer_login: {
        Args: { p_company_id: string; p_email: string; p_senha: string }
        Returns: Json
      }
      submit_store_order_pickup_data: {
        Args: {
          p_company_id: string
          p_customer_id: string
          p_order_number: string
          p_recebedor_cpf: string
          p_recebedor_nome: string
          p_recebedor_rg?: string
          p_veiculo_cor?: string
          p_veiculo_modelo?: string
          p_veiculo_placa?: string
        }
        Returns: Json
      }
      sync_office_spedy_key_to_fiscal_settings: {
        Args: { p_tenant_id?: string }
        Returns: undefined
      }
      sync_subscription_receivables: {
        Args: { p_company_id?: string }
        Returns: number
      }
      update_client_pdv_settings:
        | {
            Args: {
              p_cliente_obrigatorio: boolean
              p_company_id: string
              p_parcelas_boleto: Json
            }
            Returns: Json
          }
        | {
            Args: {
              p_cliente_obrigatorio: boolean
              p_company_id: string
              p_niveis_confianca?: Json
              p_parcelas_boleto: Json
            }
            Returns: Json
          }
        | {
            Args: {
              p_cliente_obrigatorio: boolean
              p_company_id: string
              p_niveis_confianca?: Json
              p_parcelas_boleto: Json
              p_pix_chave?: string
              p_pix_qrcode_url?: string
              p_pix_tipo?: string
              p_taxa_boleto?: number
            }
            Returns: Json
          }
      update_lavajato_order_addons: {
        Args: { _addons: Json; _company_id: string; _order_id: string }
        Returns: Json
      }
      user_has_department: {
        Args: {
          _departamento: Database["public"]["Enums"]["department_type"]
          _user_id: string
        }
        Returns: boolean
      }
      validate_api_key: {
        Args: { api_key: string }
        Returns: {
          api_key_id: string
          is_valid: boolean
          permissions: Json
          tenant_id: string
        }[]
      }
      validate_registration_token: {
        Args: { p_token: string }
        Returns: {
          company_id: string
          company_name: string
          is_valid: boolean
        }[]
      }
      whatsapp_is_connection_owner: {
        Args: { _connection_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      analysis_status:
        | "rascunho"
        | "aguardando_cliente"
        | "em_preenchimento"
        | "em_analise"
        | "em_revisao"
        | "concluida"
        | "apresentada"
        | "arquivada"
      app_role:
        | "socio_admin"
        | "secretaria"
        | "processual"
        | "fiscal"
        | "contabil"
        | "dp"
        | "financeiro"
        | "analista"
        | "cliente_admin"
        | "cliente_gestor"
        | "cliente_rh"
        | "cliente_financeiro"
        | "cliente_readonly"
        | "cliente_pdv"
        | "super_admin"
        | "cliente_colaborador"
      data_source_type: "system" | "manual"
      department_type:
        | "processual"
        | "fiscal"
        | "contabil"
        | "dp"
        | "financeiro"
      document_type:
        | "cartao_cnpj"
        | "sintegra"
        | "contrato_social"
        | "certidao_municipal_negativa"
        | "certidao_municipal_positiva"
        | "certidao_estadual_negativa"
        | "certidao_estadual_positiva"
        | "certidao_receita_federal"
        | "certidao_caixa_fgts"
        | "certidao_tst"
        | "certificado_digital"
        | "outros"
      nota_fiscal_status: "normal" | "inutilizada" | "cancelada"
      periodicity_type:
        | "mensal"
        | "trimestral"
        | "semestral"
        | "anual"
        | "eventual"
      process_status:
        | "novo"
        | "em_andamento"
        | "aguardando_cliente"
        | "aguardando_orgao"
        | "concluido"
        | "cancelado"
      process_type: "abertura" | "alteracao" | "legalizacao" | "baixa"
      quote_status:
        | "rascunho"
        | "enviada"
        | "em_negociacao"
        | "aguardando_resposta"
        | "aprovada"
        | "convertida"
        | "recusada"
        | "expirada"
        | "cancelada"
      termination_status: "rascunho" | "calculado" | "finalizado" | "cancelado"
      termination_type:
        | "dispensa_sem_justa_causa"
        | "pedido_demissao"
        | "dispensa_justa_causa"
        | "termino_contrato_determinado"
        | "termino_experiencia"
        | "acordo"
        | "rescisao_indireta"
        | "falecimento"
        | "outras"
      user_type: "internal" | "external"
      viability_classification:
        | "viavel"
        | "viavel_atencao"
        | "requer_ajustes"
        | "inviavel"
        | "dados_insuficientes"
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
    Enums: {
      analysis_status: [
        "rascunho",
        "aguardando_cliente",
        "em_preenchimento",
        "em_analise",
        "em_revisao",
        "concluida",
        "apresentada",
        "arquivada",
      ],
      app_role: [
        "socio_admin",
        "secretaria",
        "processual",
        "fiscal",
        "contabil",
        "dp",
        "financeiro",
        "analista",
        "cliente_admin",
        "cliente_gestor",
        "cliente_rh",
        "cliente_financeiro",
        "cliente_readonly",
        "cliente_pdv",
        "super_admin",
        "cliente_colaborador",
      ],
      data_source_type: ["system", "manual"],
      department_type: ["processual", "fiscal", "contabil", "dp", "financeiro"],
      document_type: [
        "cartao_cnpj",
        "sintegra",
        "contrato_social",
        "certidao_municipal_negativa",
        "certidao_municipal_positiva",
        "certidao_estadual_negativa",
        "certidao_estadual_positiva",
        "certidao_receita_federal",
        "certidao_caixa_fgts",
        "certidao_tst",
        "certificado_digital",
        "outros",
      ],
      nota_fiscal_status: ["normal", "inutilizada", "cancelada"],
      periodicity_type: [
        "mensal",
        "trimestral",
        "semestral",
        "anual",
        "eventual",
      ],
      process_status: [
        "novo",
        "em_andamento",
        "aguardando_cliente",
        "aguardando_orgao",
        "concluido",
        "cancelado",
      ],
      process_type: ["abertura", "alteracao", "legalizacao", "baixa"],
      quote_status: [
        "rascunho",
        "enviada",
        "em_negociacao",
        "aguardando_resposta",
        "aprovada",
        "convertida",
        "recusada",
        "expirada",
        "cancelada",
      ],
      termination_status: ["rascunho", "calculado", "finalizado", "cancelado"],
      termination_type: [
        "dispensa_sem_justa_causa",
        "pedido_demissao",
        "dispensa_justa_causa",
        "termino_contrato_determinado",
        "termino_experiencia",
        "acordo",
        "rescisao_indireta",
        "falecimento",
        "outras",
      ],
      user_type: ["internal", "external"],
      viability_classification: [
        "viavel",
        "viavel_atencao",
        "requer_ajustes",
        "inviavel",
        "dados_insuficientes",
      ],
    },
  },
} as const
