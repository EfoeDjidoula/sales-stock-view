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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      account_closing_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          closing_id: string
          country_id: string
          created_at: string
          id: string
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          closing_id: string
          country_id: string
          created_at?: string
          id?: string
          reason?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          closing_id?: string
          country_id?: string
          created_at?: string
          id?: string
          reason?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_closing_events_closing_id_fkey"
            columns: ["closing_id"]
            isOneToOne: false
            referencedRelation: "account_closings"
            referencedColumns: ["id"]
          },
        ]
      }
      account_closings: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_by_name: string | null
          control_date: string
          country_id: string
          created_at: string
          date_reprise: string | null
          gerant: string
          gerant_entrant: string | null
          id: string
          include_pending: boolean
          motif: string
          prev_control: string
          price_gasoil: number
          price_super: number
          reference: string
          snapshot: NonNullable<Json>
          station_id: string
          status: string
          tank_gauges: NonNullable<Json>
          tenant_id: string
          totals: NonNullable<Json>
          validated_at: string
          validated_by: string
          validated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_name?: string | null
          control_date: string
          country_id: string
          created_at?: string
          date_reprise?: string | null
          gerant: string
          gerant_entrant?: string | null
          id?: string
          include_pending?: boolean
          motif: string
          prev_control: string
          price_gasoil: number
          price_super: number
          reference: string
          snapshot?: NonNullable<Json>
          station_id: string
          status?: string
          tank_gauges?: NonNullable<Json>
          tenant_id: string
          totals?: NonNullable<Json>
          validated_at?: string
          validated_by: string
          validated_by_name?: string | null
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_name?: string | null
          control_date?: string
          country_id?: string
          created_at?: string
          date_reprise?: string | null
          gerant?: string
          gerant_entrant?: string | null
          id?: string
          include_pending?: boolean
          motif?: string
          prev_control?: string
          price_gasoil?: number
          price_super?: number
          reference?: string
          snapshot?: NonNullable<Json>
          station_id?: string
          status?: string
          tank_gauges?: NonNullable<Json>
          tenant_id?: string
          totals?: NonNullable<Json>
          validated_at?: string
          validated_by?: string
          validated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "account_closings_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_closings_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_closings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          allowed_countries: string[]
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          integration: string | null
          key_hash: string
          last_used_at: string | null
          name: string
          prefix: string
          rate_limit_per_minute: number
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          rotated_from: string | null
          scopes: string[]
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_countries?: string[]
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          integration?: string | null
          key_hash: string
          last_used_at?: string | null
          name: string
          prefix: string
          rate_limit_per_minute?: number
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          rotated_from?: string | null
          scopes?: string[]
          status?: string
          tenant_id: string
        }
        Update: {
          allowed_countries?: string[]
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          integration?: string | null
          key_hash?: string
          last_used_at?: string | null
          name?: string
          prefix?: string
          rate_limit_per_minute?: number
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          rotated_from?: string | null
          scopes?: string[]
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_rotated_from_fkey"
            columns: ["rotated_from"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      api_request_logs: {
        Row: {
          api_key_id: string | null
          api_version: string
          created_at: string
          duration_ms: number | null
          endpoint: string
          error: string | null
          id: number
          ip: string | null
          method: string
          rows_returned: number | null
          status_code: number
          tenant_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          api_key_id?: string | null
          api_version?: string
          created_at?: string
          duration_ms?: number | null
          endpoint: string
          error?: string | null
          id?: never
          ip?: string | null
          method: string
          rows_returned?: number | null
          status_code: number
          tenant_id?: string | null
          user_agent?: string | null
        }
        Update: {
          api_key_id?: string | null
          api_version?: string
          created_at?: string
          duration_ms?: number | null
          endpoint?: string
          error?: string | null
          id?: never
          ip?: string | null
          method?: string
          rows_returned?: number | null
          status_code?: number
          tenant_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_request_logs_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          country_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          ip_address: string | null
          module: string
          new_value: Json | null
          old_value: Json | null
          session_id: string | null
          tenant_id: string | null
          user_agent: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          country_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          module: string
          new_value?: Json | null
          old_value?: Json | null
          session_id?: string | null
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action?: string
          country_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          ip_address?: string | null
          module?: string
          new_value?: Json | null
          old_value?: Json | null
          session_id?: string | null
          tenant_id?: string | null
          user_agent?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      b2b_consumptions: {
        Row: {
          actor_id: string
          amount: number | null
          client_id: string
          consumed_on: string
          country_id: string
          created_at: string
          delivery_id: string | null
          discount_per_litre: number
          id: string
          litres: number
          official_unit_price: number | null
          product_id: string
          reference: string
          station_id: string | null
          tenant_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount?: never
          client_id: string
          consumed_on?: string
          country_id: string
          created_at?: string
          delivery_id?: string | null
          discount_per_litre?: number
          id?: string
          litres: number
          official_unit_price?: number | null
          product_id: string
          reference: string
          station_id?: string | null
          tenant_id: string
          unit_price: number
        }
        Update: {
          actor_id?: string
          amount?: never
          client_id?: string
          consumed_on?: string
          country_id?: string
          created_at?: string
          delivery_id?: string | null
          discount_per_litre?: number
          id?: string
          litres?: number
          official_unit_price?: number | null
          product_id?: string
          reference?: string
          station_id?: string | null
          tenant_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "b2b_consumptions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_consumptions_client_scope_fk"
            columns: ["client_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "b2b_consumptions_delivery_id_fkey"
            columns: ["delivery_id"]
            isOneToOne: false
            referencedRelation: "logistics_load_deliveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_consumptions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_consumptions_product_scope_fk"
            columns: ["product_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "b2b_consumptions_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_consumptions_station_scope_fk"
            columns: ["station_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      b2b_credit_alerts: {
        Row: {
          client_id: string
          country_id: string
          created_at: string
          credit_limit: number
          exposure: number
          id: string
          level: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          country_id: string
          created_at?: string
          credit_limit: number
          exposure: number
          id?: string
          level: number
          tenant_id: string
        }
        Update: {
          client_id?: string
          country_id?: string
          created_at?: string
          credit_limit?: number
          exposure?: number
          id?: string
          level?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_alerts_client_scope_fk"
            columns: ["client_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "b2b_credit_alerts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_customer_order_events: {
        Row: {
          action: string
          actor_id: string | null
          country_id: string
          created_at: string
          customer_order_id: string
          id: string
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          country_id: string
          created_at?: string
          customer_order_id: string
          id?: string
          reason?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          country_id?: string
          created_at?: string
          customer_order_id?: string
          id?: string
          reason?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_customer_order_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_order_events_customer_order_id_fkey"
            columns: ["customer_order_id"]
            isOneToOne: false
            referencedRelation: "b2b_customer_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_order_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_customer_order_lines: {
        Row: {
          country_id: string
          customer_order_id: string
          id: string
          ordered_litres: number
          product_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          customer_order_id: string
          id?: string
          ordered_litres: number
          product_id: string
          tenant_id: string
        }
        Update: {
          country_id?: string
          customer_order_id?: string
          id?: string
          ordered_litres?: number
          product_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_customer_order_lines_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_order_lines_customer_order_id_fkey"
            columns: ["customer_order_id"]
            isOneToOne: false
            referencedRelation: "b2b_customer_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_order_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_order_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_customer_orders: {
        Row: {
          client_id: string
          country_id: string
          created_at: string
          created_by: string | null
          id: string
          is_global: boolean
          notes: string | null
          order_date: string
          reference: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          country_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_global?: boolean
          notes?: string | null
          order_date: string
          reference: string
          status?: string
          tenant_id: string
        }
        Update: {
          client_id?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_global?: boolean
          notes?: string | null
          order_date?: string
          reference?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_customer_orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_orders_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_customer_proforma_events: {
        Row: {
          action: string
          actor_id: string | null
          country_id: string
          created_at: string
          id: string
          proforma_id: string
          reason: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          country_id: string
          created_at?: string
          id?: string
          proforma_id: string
          reason?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          country_id?: string
          created_at?: string
          id?: string
          proforma_id?: string
          reason?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_customer_proforma_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_proforma_events_proforma_id_fkey"
            columns: ["proforma_id"]
            isOneToOne: false
            referencedRelation: "b2b_customer_proformas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_proforma_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_customer_proformas: {
        Row: {
          client_id: string
          country_id: string
          created_at: string
          created_by: string | null
          customer_order_id: string | null
          id: string
          issue_date: string
          number: string
          pdf_path: string | null
          snapshot: NonNullable<Json>
          status: string
          tenant_id: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          country_id: string
          created_at?: string
          created_by?: string | null
          customer_order_id?: string | null
          id?: string
          issue_date: string
          number: string
          pdf_path?: string | null
          snapshot: NonNullable<Json>
          status?: string
          tenant_id: string
          valid_until: string
        }
        Update: {
          client_id?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          customer_order_id?: string | null
          id?: string
          issue_date?: string
          number?: string
          pdf_path?: string | null
          snapshot?: NonNullable<Json>
          status?: string
          tenant_id?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_customer_proformas_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_proformas_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_proformas_customer_order_id_fkey"
            columns: ["customer_order_id"]
            isOneToOne: false
            referencedRelation: "b2b_customer_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_customer_proformas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_exceptions: {
        Row: {
          actor_id: string
          authorized_total: number
          client_id: string
          country_id: string
          created_at: string
          expires_on: string
          id: string
          reason: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          authorized_total: number
          client_id: string
          country_id: string
          created_at?: string
          expires_on: string
          id?: string
          reason: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          authorized_total?: number
          client_id?: string
          country_id?: string
          created_at?: string
          expires_on?: string
          id?: string
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_exceptions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_exceptions_client_scope_fk"
            columns: ["client_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      b2b_invoice_lines: {
        Row: {
          consumption_id: string
          country_id: string
          id: string
          invoice_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          consumption_id: string
          country_id: string
          id?: string
          invoice_id: string
          tenant_id: string
        }
        Update: {
          consumption_id?: string
          country_id?: string
          id?: string
          invoice_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_invoice_lines_consumption_id_tenant_id_country_id_fkey"
            columns: ["consumption_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "b2b_consumptions"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "b2b_invoice_lines_invoice_id_tenant_id_country_id_fkey"
            columns: ["invoice_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "b2b_invoices"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      b2b_invoices: {
        Row: {
          actor_id: string
          amount: number
          client_id: string
          country_id: string
          created_at: string
          due_on: string
          id: string
          number: string
          period_end: string
          period_start: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount: number
          client_id: string
          country_id: string
          created_at?: string
          due_on: string
          id?: string
          number: string
          period_end: string
          period_start: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          amount?: number
          client_id?: string
          country_id?: string
          created_at?: string
          due_on?: string
          id?: string
          number?: string
          period_end?: string
          period_start?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_invoices_client_scope_fk"
            columns: ["client_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      b2b_payments: {
        Row: {
          actor_id: string
          amount: number
          country_id: string
          created_at: string
          id: string
          invoice_id: string
          paid_on: string
          reference: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          amount: number
          country_id: string
          created_at?: string
          id?: string
          invoice_id: string
          paid_on?: string
          reference: string
          tenant_id: string
        }
        Update: {
          actor_id?: string
          amount?: number
          country_id?: string
          created_at?: string
          id?: string
          invoice_id?: string
          paid_on?: string
          reference?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_payments_invoice_id_tenant_id_country_id_fkey"
            columns: ["invoice_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "b2b_invoices"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      b2b_portal_requests: {
        Row: {
          amount: number | null
          card_id: string | null
          client_id: string
          country_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decided_by_name: string | null
          decision_comment: string | null
          id: string
          kind: string
          message: string
          reference: string
          requested_by: string
          requester_name: string | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          card_id?: string | null
          client_id: string
          country_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_name?: string | null
          decision_comment?: string | null
          id?: string
          kind: string
          message: string
          reference?: string
          requested_by: string
          requester_name?: string | null
          status?: string
          tenant_id: string
        }
        Update: {
          amount?: number | null
          card_id?: string | null
          client_id?: string
          country_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_name?: string | null
          decision_comment?: string | null
          id?: string
          kind?: string
          message?: string
          reference?: string
          requested_by?: string
          requester_name?: string | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_portal_requests_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "fuel_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_portal_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_portal_requests_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_portal_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_portal_users: {
        Row: {
          active: boolean
          can_manage: boolean
          client_id: string
          country_id: string
          created_at: string
          created_by: string | null
          email: string
          full_name: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          can_manage?: boolean
          client_id: string
          country_id: string
          created_at?: string
          created_by?: string | null
          email: string
          full_name: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          can_manage?: boolean
          client_id?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          full_name?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_portal_users_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_portal_users_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_portal_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_terms: {
        Row: {
          actor_id: string
          alert_levels: number[]
          client_id: string
          contract_reference: string
          country_id: string
          created_at: string
          credit_limit: number
          effective_at: string
          id: string
          negotiated_prices: NonNullable<Json>
          payment_days: number
          policy: string
          reason: string
          site_discounts: NonNullable<Json>
          site_ids: string[]
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          alert_levels?: number[]
          client_id: string
          contract_reference: string
          country_id: string
          created_at?: string
          credit_limit: number
          effective_at?: string
          id?: string
          negotiated_prices?: NonNullable<Json>
          payment_days?: number
          policy?: string
          reason: string
          site_discounts?: NonNullable<Json>
          site_ids?: string[]
          tenant_id: string
        }
        Update: {
          actor_id?: string
          alert_levels?: number[]
          client_id?: string
          contract_reference?: string
          country_id?: string
          created_at?: string
          credit_limit?: number
          effective_at?: string
          id?: string
          negotiated_prices?: NonNullable<Json>
          payment_days?: number
          policy?: string
          reason?: string
          site_discounts?: NonNullable<Json>
          site_ids?: string[]
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "b2b_terms_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "b2b_terms_client_scope_fk"
            columns: ["client_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          contact_name: string | null
          country_id: string | null
          created_at: string
          email: string | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          parent_client_id: string | null
          perequation_locality: string | null
          phone: string | null
          tax_id: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          country_id?: string | null
          created_at?: string
          email?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          parent_client_id?: string | null
          perequation_locality?: string | null
          phone?: string | null
          tax_id?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id: string
          zone_id?: string | null
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          country_id?: string | null
          created_at?: string
          email?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          parent_client_id?: string | null
          perequation_locality?: string | null
          phone?: string | null
          tax_id?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_parent_client_id_fkey"
            columns: ["parent_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "perequation_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      closure_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          closure_id: string
          country_id: string
          created_at: string
          from_status: string | null
          id: string
          reason: string | null
          tenant_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          closure_id: string
          country_id: string
          created_at?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          tenant_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          closure_id?: string
          country_id?: string
          created_at?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          tenant_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "closure_events_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: false
            referencedRelation: "daily_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      closure_payments: {
        Row: {
          amount: number
          closure_id: string
          country_id: string
          created_at: string
          entered_by: string | null
          id: string
          payment_method_id: string
          reference: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          closure_id: string
          country_id: string
          created_at?: string
          entered_by?: string | null
          id?: string
          payment_method_id: string
          reference?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          closure_id?: string
          country_id?: string
          created_at?: string
          entered_by?: string | null
          id?: string
          payment_method_id?: string
          reference?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "closure_payments_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: false
            referencedRelation: "daily_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_payments_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_payments_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      closure_sales: {
        Row: {
          amount: number
          closure_id: string
          country_id: string
          created_at: string
          entered_by: string | null
          id: string
          index_end: number | null
          index_start: number | null
          nozzle_id: string | null
          product_id: string | null
          pump_id: string | null
          tank_id: string | null
          tenant_id: string
          unit_price: number
          updated_at: string
          volume: number
          volume_mode: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          closure_id: string
          country_id: string
          created_at?: string
          entered_by?: string | null
          id?: string
          index_end?: number | null
          index_start?: number | null
          nozzle_id?: string | null
          product_id?: string | null
          pump_id?: string | null
          tank_id?: string | null
          tenant_id: string
          unit_price?: number
          updated_at?: string
          volume?: number
          volume_mode?: string
        }
        Update: {
          amount?: number
          closure_id?: string
          country_id?: string
          created_at?: string
          entered_by?: string | null
          id?: string
          index_end?: number | null
          index_start?: number | null
          nozzle_id?: string | null
          product_id?: string | null
          pump_id?: string | null
          tank_id?: string | null
          tenant_id?: string
          unit_price?: number
          updated_at?: string
          volume?: number
          volume_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "closure_sales_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: false
            referencedRelation: "daily_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_sales_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_sales_nozzle_id_fkey"
            columns: ["nozzle_id"]
            isOneToOne: false
            referencedRelation: "nozzles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_sales_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_sales_pump_id_fkey"
            columns: ["pump_id"]
            isOneToOne: false
            referencedRelation: "pumps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_sales_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "closure_sales_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_invoices: {
        Row: {
          amount: number
          amount_paid: number
          contract_id: string
          created_at: string
          id: string
          invoice_date: string
          invoice_month: number
          invoice_number: string
          invoice_year: number
          notes: string | null
          payment_date: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_paid?: number
          contract_id: string
          created_at?: string
          id?: string
          invoice_date?: string
          invoice_month: number
          invoice_number?: string
          invoice_year: number
          notes?: string | null
          payment_date?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_paid?: number
          contract_id?: string
          created_at?: string
          id?: string
          invoice_date?: string
          invoice_month?: number
          invoice_number?: string
          invoice_year?: number
          notes?: string | null
          payment_date?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_invoices_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "maintenance_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_payments: {
        Row: {
          amount: number
          contract_id: string
          created_at: string
          id: string
          notes: string | null
          payment_date: string
          payment_month: number
          payment_year: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          contract_id: string
          created_at?: string
          id?: string
          notes?: string | null
          payment_date?: string
          payment_month: number
          payment_year: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          contract_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          payment_date?: string
          payment_month?: number
          payment_year?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_payments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "maintenance_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      countries: {
        Row: {
          code: string
          created_at: string
          currency_code: string
          currency_decimals: number
          currency_symbol: string
          date_format: string
          default_currency: string
          default_language: string
          flag: string | null
          fuel_products: NonNullable<Json>
          id: string
          is_active: boolean
          iso_code: string
          locale: string
          name: string
          timezone: string
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          currency_code?: string
          currency_decimals?: number
          currency_symbol?: string
          date_format?: string
          default_currency: string
          default_language: string
          flag?: string | null
          fuel_products?: NonNullable<Json>
          id?: string
          is_active?: boolean
          iso_code: string
          locale?: string
          name: string
          timezone?: string
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          code?: string
          created_at?: string
          currency_code?: string
          currency_decimals?: number
          currency_symbol?: string
          date_format?: string
          default_currency?: string
          default_language?: string
          flag?: string | null
          fuel_products?: NonNullable<Json>
          id?: string
          is_active?: boolean
          iso_code?: string
          locale?: string
          name?: string
          timezone?: string
          updated_at?: string
          vat_rate?: number
        }
        Relationships: []
      }
      country_modules: {
        Row: {
          country_id: string
          created_at: string
          id: string
          is_enabled: boolean
          module_key: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          module_key: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          country_id?: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          module_key?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "country_modules_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "country_modules_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "country_modules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_closures: {
        Row: {
          cash_variance: number
          closure_date: string
          country_id: string
          created_at: string
          created_by: string | null
          id: string
          index_entry_id: string | null
          last_reason: string | null
          notes: string | null
          rejected_at: string | null
          rejected_by: string | null
          reopened_at: string | null
          reopened_by: string | null
          source: string
          station_id: string
          status: string
          submitted_at: string | null
          submitted_by: string | null
          tenant_id: string
          total_amount: number
          total_collected: number
          total_volume: number
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cash_variance?: number
          closure_date: string
          country_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          index_entry_id?: string | null
          last_reason?: string | null
          notes?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          source?: string
          station_id: string
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id: string
          total_amount?: number
          total_collected?: number
          total_volume?: number
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          cash_variance?: number
          closure_date?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          index_entry_id?: string | null
          last_reason?: string | null
          notes?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          source?: string
          station_id?: string
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id?: string
          total_amount?: number
          total_collected?: number
          total_volume?: number
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_closures_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_closures_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_closures_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_lifting_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          country_id: string
          created_at: string
          data: Json | null
          from_status: string | null
          id: string
          lifting_id: string
          reason: string | null
          tenant_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          country_id: string
          created_at?: string
          data?: Json | null
          from_status?: string | null
          id?: string
          lifting_id: string
          reason?: string | null
          tenant_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          country_id?: string
          created_at?: string
          data?: Json | null
          from_status?: string | null
          id?: string
          lifting_id?: string
          reason?: string | null
          tenant_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "depot_lifting_events_lifting_id_fkey"
            columns: ["lifting_id"]
            isOneToOne: false
            referencedRelation: "depot_lifting_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_lifting_lines: {
        Row: {
          country_id: string
          id: string
          lifting_id: string
          product_id: string
          proforma_line_id: string | null
          qty_litres: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          id?: string
          lifting_id: string
          product_id: string
          proforma_line_id?: string | null
          qty_litres: number
          tenant_id: string
        }
        Update: {
          country_id?: string
          id?: string
          lifting_id?: string
          product_id?: string
          proforma_line_id?: string | null
          qty_litres?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "depot_lifting_lines_lifting_id_fkey"
            columns: ["lifting_id"]
            isOneToOne: false
            referencedRelation: "depot_lifting_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_lines_proforma_line_id_fkey"
            columns: ["proforma_line_id"]
            isOneToOne: false
            referencedRelation: "depot_proforma_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_lifting_orders: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          country_id: string
          created_at: string
          created_by: string | null
          depot_id: string | null
          director_signature_png: string | null
          director_signed_at: string | null
          director_signed_by: string | null
          director_signed_by_name: string | null
          driver_id: string
          id: string
          load_mode: string
          number: string
          observations: string | null
          order_id: string | null
          planned_date: string
          signature_png: string | null
          signed_at: string | null
          signed_by: string | null
          signed_by_name: string | null
          signed_role: string | null
          status: string
          tanker_id: string | null
          tenant_id: string
          total_litres: number
          trip_id: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          country_id: string
          created_at?: string
          created_by?: string | null
          depot_id?: string | null
          director_signature_png?: string | null
          director_signed_at?: string | null
          director_signed_by?: string | null
          director_signed_by_name?: string | null
          driver_id: string
          id?: string
          load_mode?: string
          number: string
          observations?: string | null
          order_id?: string | null
          planned_date?: string
          signature_png?: string | null
          signed_at?: string | null
          signed_by?: string | null
          signed_by_name?: string | null
          signed_role?: string | null
          status?: string
          tanker_id?: string | null
          tenant_id: string
          total_litres?: number
          trip_id: string
          vehicle_id: string
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          country_id?: string
          created_at?: string
          created_by?: string | null
          depot_id?: string | null
          director_signature_png?: string | null
          director_signed_at?: string | null
          director_signed_by?: string | null
          director_signed_by_name?: string | null
          driver_id?: string
          id?: string
          load_mode?: string
          number?: string
          observations?: string | null
          order_id?: string | null
          planned_date?: string
          signature_png?: string | null
          signed_at?: string | null
          signed_by?: string | null
          signed_by_name?: string | null
          signed_role?: string | null
          status?: string
          tanker_id?: string | null
          tenant_id?: string
          total_litres?: number
          trip_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "depot_lifting_orders_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "logistics_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "depot_purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_tanker_id_fkey"
            columns: ["tanker_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_lifting_orders_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_product_thresholds: {
        Row: {
          capacity_liters: number
          country_id: string | null
          created_at: string
          critical_threshold: number | null
          depot_id: string
          id: string
          min_threshold: number | null
          product_id: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity_liters?: number
          country_id?: string | null
          created_at?: string
          critical_threshold?: number | null
          depot_id: string
          id?: string
          min_threshold?: number | null
          product_id: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          capacity_liters?: number
          country_id?: string | null
          created_at?: string
          critical_threshold?: number | null
          depot_id?: string
          id?: string
          min_threshold?: number | null
          product_id?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "depot_product_thresholds_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_product_thresholds_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_product_thresholds_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_product_thresholds_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_proforma_lines: {
        Row: {
          amount_ht: number
          amount_ttc: number
          base_amount: number | null
          country_id: string
          id: string
          product_id: string
          proforma_id: string
          qty_lifted: number
          qty_litres: number
          rcs_amount: number
          rcs_per_l: number
          sts_amount: number
          sts_per_l: number
          tax_amount: number
          tax_rate: number
          tenant_id: string
          tsupp_amount: number
          tsupp_per_l: number
          unit_price: number
          vat_amount: number | null
        }
        ComputedFields: never
        Insert: {
          amount_ht: number
          amount_ttc: number
          base_amount?: number | null
          country_id: string
          id?: string
          product_id: string
          proforma_id: string
          qty_lifted?: number
          qty_litres: number
          rcs_amount?: number
          rcs_per_l?: number
          sts_amount?: number
          sts_per_l?: number
          tax_amount: number
          tax_rate?: number
          tenant_id: string
          tsupp_amount?: number
          tsupp_per_l?: number
          unit_price: number
          vat_amount?: number | null
        }
        Update: {
          amount_ht?: number
          amount_ttc?: number
          base_amount?: number | null
          country_id?: string
          id?: string
          product_id?: string
          proforma_id?: string
          qty_lifted?: number
          qty_litres?: number
          rcs_amount?: number
          rcs_per_l?: number
          sts_amount?: number
          sts_per_l?: number
          tax_amount?: number
          tax_rate?: number
          tenant_id?: string
          tsupp_amount?: number
          tsupp_per_l?: number
          unit_price?: number
          vat_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "depot_proforma_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_proforma_lines_proforma_id_fkey"
            columns: ["proforma_id"]
            isOneToOne: false
            referencedRelation: "depot_proformas"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_proformas: {
        Row: {
          country_id: string
          created_at: string
          created_by: string | null
          depot_id: string | null
          id: string
          number: string
          observations: string | null
          proforma_date: string
          supplier_id: string | null
          tenant_id: string
          total_ht: number
          total_tax: number
          total_ttc: number
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          created_by?: string | null
          depot_id?: string | null
          id?: string
          number: string
          observations?: string | null
          proforma_date: string
          supplier_id?: string | null
          tenant_id: string
          total_ht?: number
          total_tax?: number
          total_ttc?: number
          valid_until?: string | null
        }
        Update: {
          country_id?: string
          created_at?: string
          created_by?: string | null
          depot_id?: string | null
          id?: string
          number?: string
          observations?: string | null
          proforma_date?: string
          supplier_id?: string | null
          tenant_id?: string
          total_ht?: number
          total_tax?: number
          total_ttc?: number
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "depot_proformas_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_proformas_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_proformas_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_proformas_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_purchase_order_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          country_id: string
          created_at: string
          from_status: string | null
          id: string
          order_id: string
          reason: string | null
          tenant_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          country_id: string
          created_at?: string
          from_status?: string | null
          id?: string
          order_id: string
          reason?: string | null
          tenant_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          country_id?: string
          created_at?: string
          from_status?: string | null
          id?: string
          order_id?: string
          reason?: string | null
          tenant_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "depot_purchase_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "depot_purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      depot_purchase_orders: {
        Row: {
          beneficiary_client_id: string | null
          beneficiary_name: string
          country_id: string
          created_at: string
          created_by: string | null
          id: string
          issue_date: string
          number: string
          payment_status: string
          proforma_id: string
          status_at: string
          status_by: string | null
          status_by_name: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          beneficiary_client_id?: string | null
          beneficiary_name: string
          country_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          issue_date?: string
          number: string
          payment_status?: string
          proforma_id: string
          status_at?: string
          status_by?: string | null
          status_by_name?: string | null
          tenant_id: string
        }
        Update: {
          beneficiary_client_id?: string | null
          beneficiary_name?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          issue_date?: string
          number?: string
          payment_status?: string
          proforma_id?: string
          status_at?: string
          status_by?: string | null
          status_by_name?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "depot_purchase_orders_beneficiary_client_id_fkey"
            columns: ["beneficiary_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_purchase_orders_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_purchase_orders_proforma_id_fkey"
            columns: ["proforma_id"]
            isOneToOne: true
            referencedRelation: "depot_proformas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depot_purchase_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      depotages: {
        Row: {
          country_id: string | null
          created_at: string
          depotage_date: string
          depotage_ecart: number | null
          ecart: number | null
          end_time: string | null
          gauge_after: number
          id: string
          notes: string | null
          product_type: string
          quantity_to_unload: number
          quantity_unloaded: number
          start_time: string | null
          station_id: string
          stock_before: number
          stock_theoretical: number | null
          tank_capacity_liters: number
          tank_id: string | null
          tenant_id: string | null
          tolerance_rate: number
          truck_id: string | null
          truck_nominal_capacity: number
          truck_registration: string
          updated_at: string
          user_id: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          depotage_date?: string
          depotage_ecart?: never
          ecart?: never
          end_time?: string | null
          gauge_after?: number
          id?: string
          notes?: string | null
          product_type?: string
          quantity_to_unload?: number
          quantity_unloaded?: number
          start_time?: string | null
          station_id: string
          stock_before?: number
          stock_theoretical?: never
          tank_capacity_liters?: number
          tank_id?: string | null
          tenant_id?: string | null
          tolerance_rate?: number
          truck_id?: string | null
          truck_nominal_capacity?: number
          truck_registration: string
          updated_at?: string
          user_id: string
          vehicle_id?: string | null
        }
        Update: {
          country_id?: string | null
          created_at?: string
          depotage_date?: string
          depotage_ecart?: never
          ecart?: never
          end_time?: string | null
          gauge_after?: number
          id?: string
          notes?: string | null
          product_type?: string
          quantity_to_unload?: number
          quantity_unloaded?: number
          start_time?: string | null
          station_id?: string
          stock_before?: number
          stock_theoretical?: never
          tank_capacity_liters?: number
          tank_id?: string | null
          tenant_id?: string | null
          tolerance_rate?: number
          truck_id?: string | null
          truck_nominal_capacity?: number
          truck_registration?: string
          updated_at?: string
          user_id?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "depotages_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depotages_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depotages_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depotages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depotages_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      depots: {
        Row: {
          capacity_liters: number
          code: string | null
          country_id: string | null
          created_at: string
          equipment_type_id: string | null
          id: string
          location: string | null
          name: string
          notes: string | null
          status: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity_liters?: number
          code?: string | null
          country_id?: string | null
          created_at?: string
          equipment_type_id?: string | null
          id?: string
          location?: string | null
          name: string
          notes?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          capacity_liters?: number
          code?: string | null
          country_id?: string | null
          created_at?: string
          equipment_type_id?: string | null
          id?: string
          location?: string | null
          name?: string
          notes?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "depots_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depots_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "depots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      edge_rate_limits: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      equipment_types: {
        Row: {
          category: string
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_types_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_years: {
        Row: {
          checklist: NonNullable<Json>
          closed_at: string | null
          closing_snapshot: Json | null
          country_id: string | null
          created_at: string
          created_by: string
          id: string
          opened_at: string
          status: string
          tenant_id: string | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          checklist?: NonNullable<Json>
          closed_at?: string | null
          closing_snapshot?: Json | null
          country_id?: string | null
          created_at?: string
          created_by: string
          id?: string
          opened_at?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          checklist?: NonNullable<Json>
          closed_at?: string | null
          closing_snapshot?: Json | null
          country_id?: string | null
          created_at?: string
          created_by?: string
          id?: string
          opened_at?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_years_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_years_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_alert_events: {
        Row: {
          action: string
          alert_id: string
          author_id: string | null
          author_name: string | null
          comment: string | null
          country_id: string
          created_at: string
          from_workflow: string | null
          id: string
          tenant_id: string
          to_workflow: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          alert_id: string
          author_id?: string | null
          author_name?: string | null
          comment?: string | null
          country_id: string
          created_at?: string
          from_workflow?: string | null
          id?: string
          tenant_id: string
          to_workflow?: string | null
        }
        Update: {
          action?: string
          alert_id?: string
          author_id?: string | null
          author_name?: string | null
          comment?: string | null
          country_id?: string
          created_at?: string
          from_workflow?: string | null
          id?: string
          tenant_id?: string
          to_workflow?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fraud_alert_events_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "fraud_alerts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_alert_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_alert_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_alerts: {
        Row: {
          alert_date: string
          country_id: string
          created_at: string
          evidence: NonNullable<Json>
          explanation: string
          fingerprint: string
          id: string
          last_comment: string | null
          priority: number
          rule_code: string
          severity: string
          station_id: string | null
          tenant_id: string
          title: string
          updated_at: string
          workflow: string
        }
        ComputedFields: never
        Insert: {
          alert_date: string
          country_id: string
          created_at?: string
          evidence?: NonNullable<Json>
          explanation: string
          fingerprint: string
          id?: string
          last_comment?: string | null
          priority?: number
          rule_code: string
          severity: string
          station_id?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          workflow?: string
        }
        Update: {
          alert_date?: string
          country_id?: string
          created_at?: string
          evidence?: NonNullable<Json>
          explanation?: string
          fingerprint?: string
          id?: string
          last_comment?: string | null
          priority?: number
          rule_code?: string
          severity?: string
          station_id?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          workflow?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_alerts_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_alerts_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_alerts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_rules: {
        Row: {
          country_id: string
          created_at: string
          id: string
          is_enabled: boolean
          params: NonNullable<Json>
          rule_code: string
          severity: string
          tenant_id: string
          threshold: number
          updated_at: string
          window_days: number
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          params?: NonNullable<Json>
          rule_code: string
          severity?: string
          tenant_id: string
          threshold?: number
          updated_at?: string
          window_days?: number
        }
        Update: {
          country_id?: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          params?: NonNullable<Json>
          rule_code?: string
          severity?: string
          tenant_id?: string
          threshold?: number
          updated_at?: string
          window_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "fraud_rules_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fuel_card_accounts: {
        Row: {
          client_id: string
          contract_reference: string | null
          country_id: string
          created_at: string
          credit_limit: number
          credit_used: number
          id: string
          kind: string
          prepaid_balance: number
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contract_reference?: string | null
          country_id: string
          created_at?: string
          credit_limit?: number
          credit_used?: number
          id?: string
          kind: string
          prepaid_balance?: number
          status?: string
          tenant_id: string
        }
        Update: {
          client_id?: string
          contract_reference?: string | null
          country_id?: string
          created_at?: string
          credit_limit?: number
          credit_used?: number
          id?: string
          kind?: string
          prepaid_balance?: number
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_accounts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fuel_card_accounts_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fuel_card_accounts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      fuel_card_alerts: {
        Row: {
          account_id: string
          card_id: string | null
          country_id: string
          created_at: string
          explanation: string
          id: string
          rule_code: string
          severity: string
          tenant_id: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          card_id?: string | null
          country_id: string
          created_at?: string
          explanation: string
          id?: string
          rule_code: string
          severity?: string
          tenant_id: string
          transaction_id?: string | null
        }
        Update: {
          account_id?: string
          card_id?: string | null
          country_id?: string
          created_at?: string
          explanation?: string
          id?: string
          rule_code?: string
          severity?: string
          tenant_id?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_alerts_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "fuel_card_alerts_card_id_tenant_id_country_id_fkey"
            columns: ["card_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_cards"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      fuel_card_drivers: {
        Row: {
          account_id: string
          active: boolean
          country_id: string
          id: string
          name: string
          phone: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          active?: boolean
          country_id: string
          id?: string
          name: string
          phone?: string | null
          tenant_id: string
        }
        Update: {
          account_id?: string
          active?: boolean
          country_id?: string
          id?: string
          name?: string
          phone?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_drivers_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      fuel_card_invoices: {
        Row: {
          account_id: string
          actor_id: string
          amount: number
          country_id: string
          created_at: string
          due_on: string | null
          id: string
          number: string
          paid: number
          period_end: string
          period_start: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          actor_id: string
          amount: number
          country_id: string
          created_at?: string
          due_on?: string | null
          id?: string
          number: string
          paid?: number
          period_end: string
          period_start: string
          tenant_id: string
        }
        Update: {
          account_id?: string
          actor_id?: string
          amount?: number
          country_id?: string
          created_at?: string
          due_on?: string | null
          id?: string
          number?: string
          paid?: number
          period_end?: string
          period_start?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_invoices_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      fuel_card_limit_events: {
        Row: {
          account_id: string
          actor_id: string
          card_id: string | null
          country_id: string
          created_at: string
          id: string
          new_limit: number
          old_limit: number
          reason: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          actor_id: string
          card_id?: string | null
          country_id: string
          created_at?: string
          id?: string
          new_limit: number
          old_limit: number
          reason: string
          tenant_id: string
        }
        Update: {
          account_id?: string
          actor_id?: string
          card_id?: string | null
          country_id?: string
          created_at?: string
          id?: string
          new_limit?: number
          old_limit?: number
          reason?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_limit_events_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "fuel_card_limit_events_card_id_tenant_id_country_id_fkey"
            columns: ["card_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_cards"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      fuel_card_transactions: {
        Row: {
          account_id: string
          actor_id: string
          amount: number
          card_id: string | null
          country_id: string
          driver_id: string | null
          id: string
          kind: string
          litres: number | null
          note: string | null
          occurred_at: string
          product_id: string | null
          reference: string | null
          station_id: string | null
          tenant_id: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          actor_id: string
          amount: number
          card_id?: string | null
          country_id: string
          driver_id?: string | null
          id?: string
          kind: string
          litres?: number | null
          note?: string | null
          occurred_at?: string
          product_id?: string | null
          reference?: string | null
          station_id?: string | null
          tenant_id: string
          vehicle_id?: string | null
        }
        Update: {
          account_id?: string
          actor_id?: string
          amount?: number
          card_id?: string | null
          country_id?: string
          driver_id?: string | null
          id?: string
          kind?: string
          litres?: number | null
          note?: string | null
          occurred_at?: string
          product_id?: string | null
          reference?: string | null
          station_id?: string | null
          tenant_id?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_transactions_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "fuel_card_transactions_card_id_tenant_id_country_id_fkey"
            columns: ["card_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_cards"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "fuel_card_transactions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fuel_card_transactions_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      fuel_card_vehicles: {
        Row: {
          account_id: string
          active: boolean
          country_id: string
          description: string | null
          id: string
          plate: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          active?: boolean
          country_id: string
          description?: string | null
          id?: string
          plate: string
          tenant_id: string
        }
        Update: {
          account_id?: string
          active?: boolean
          country_id?: string
          description?: string | null
          id?: string
          plate?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fuel_card_vehicles_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      fuel_cards: {
        Row: {
          account_id: string
          allocated_limit: number
          card_number: string
          country_id: string
          created_at: string
          driver_id: string | null
          expires_on: string
          holder_name: string | null
          id: string
          remaining: number
          replaced_by: string | null
          restrictions: NonNullable<Json>
          status: string
          tenant_id: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          allocated_limit?: number
          card_number: string
          country_id: string
          created_at?: string
          driver_id?: string | null
          expires_on: string
          holder_name?: string | null
          id?: string
          remaining?: number
          replaced_by?: string | null
          restrictions?: NonNullable<Json>
          status?: string
          tenant_id: string
          vehicle_id?: string | null
        }
        Update: {
          account_id?: string
          allocated_limit?: number
          card_number?: string
          country_id?: string
          created_at?: string
          driver_id?: string | null
          expires_on?: string
          holder_name?: string | null
          id?: string
          remaining?: number
          replaced_by?: string | null
          restrictions?: NonNullable<Json>
          status?: string
          tenant_id?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fuel_cards_account_id_tenant_id_country_id_fkey"
            columns: ["account_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_accounts"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "fuel_cards_driver_id_tenant_id_country_id_fkey"
            columns: ["driver_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_drivers"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
          {
            foreignKeyName: "fuel_cards_vehicle_id_tenant_id_country_id_fkey"
            columns: ["vehicle_id", "tenant_id", "country_id"]
            isOneToOne: false
            referencedRelation: "fuel_card_vehicles"
            referencedColumns: ["id", "tenant_id", "country_id"]
          },
        ]
      }
      hse_agents: {
        Row: {
          certification: string | null
          certification_expires_on: string | null
          country_id: string
          created_at: string
          email: string | null
          full_name: string
          id: string
          job_title: string | null
          phone: string | null
          status: string
          tenant_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          certification?: string | null
          certification_expires_on?: string | null
          country_id: string
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          job_title?: string | null
          phone?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          certification?: string | null
          certification_expires_on?: string | null
          country_id?: string
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          job_title?: string | null
          phone?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hse_agents_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_agents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_attachments: {
        Row: {
          country_id: string
          created_at: string
          entity_id: string
          entity_type: string
          file_name: string
          file_path: string
          id: string
          tenant_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          entity_id: string
          entity_type: string
          file_name: string
          file_path: string
          id?: string
          tenant_id: string
          uploaded_by?: string | null
        }
        Update: {
          country_id?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          file_name?: string
          file_path?: string
          id?: string
          tenant_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hse_attachments_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_attachments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_checklist_items: {
        Row: {
          checklist_id: string
          country_id: string
          created_at: string
          id: string
          is_active: boolean
          is_critical: boolean
          label: string
          position: number
          tenant_id: string
          updated_at: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          country_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_critical?: boolean
          label: string
          position?: number
          tenant_id: string
          updated_at?: string
          weight?: number
        }
        Update: {
          checklist_id?: string
          country_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_critical?: boolean
          label?: string
          position?: number
          tenant_id?: string
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "hse_checklist_items_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "hse_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_checklist_items_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_checklist_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_checklists: {
        Row: {
          category: string
          country_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          country_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          country_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_checklists_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_checklists_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_events: {
        Row: {
          agent_id: string | null
          country_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          immediate_actions: string | null
          injuries: number
          kind: string
          occurred_at: string
          responsible: string | null
          severity: string
          station_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          country_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          immediate_actions?: string | null
          injuries?: number
          kind: string
          occurred_at?: string
          responsible?: string | null
          severity?: string
          station_id: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          country_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          immediate_actions?: string | null
          injuries?: number
          kind?: string
          occurred_at?: string
          responsible?: string | null
          severity?: string
          station_id?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_events_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "hse_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_events_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_history: {
        Row: {
          action: string
          actor_id: string | null
          comment: string | null
          country_id: string
          created_at: string
          details: Json | null
          entity_id: string
          entity_type: string
          id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          comment?: string | null
          country_id: string
          created_at?: string
          details?: Json | null
          entity_id: string
          entity_type: string
          id?: string
          tenant_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          comment?: string | null
          country_id?: string
          created_at?: string
          details?: Json | null
          entity_id?: string
          entity_type?: string
          id?: string
          tenant_id?: string
        }
        Relationships: []
      }
      hse_inspection_answers: {
        Row: {
          comment: string | null
          country_id: string
          created_at: string
          id: string
          inspection_id: string
          item_id: string
          result: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          country_id: string
          created_at?: string
          id?: string
          inspection_id: string
          item_id: string
          result: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          comment?: string | null
          country_id?: string
          created_at?: string
          id?: string
          inspection_id?: string
          item_id?: string
          result?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_inspection_answers_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspection_answers_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "hse_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspection_answers_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "hse_checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspection_answers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_inspections: {
        Row: {
          agent_id: string | null
          checklist_id: string
          country_id: string
          created_at: string
          created_by: string | null
          id: string
          inspected_on: string
          inspector: string | null
          notes: string | null
          score: number | null
          station_id: string
          status: string
          submitted_at: string | null
          submitted_by: string | null
          tenant_id: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          checklist_id: string
          country_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          inspected_on?: string
          inspector?: string | null
          notes?: string | null
          score?: number | null
          station_id: string
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          agent_id?: string | null
          checklist_id?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          inspected_on?: string
          inspector?: string | null
          notes?: string | null
          score?: number | null
          station_id?: string
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          tenant_id?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hse_inspections_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "hse_agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspections_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "hse_checklists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspections_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspections_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_inspections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_nonconformities: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          closure_attachment: string | null
          closure_proof: string | null
          closure_submitted_at: string | null
          closure_submitted_by: string | null
          corrective_action: string | null
          country_id: string
          created_at: string
          created_by: string | null
          description: string | null
          due_on: string | null
          event_id: string | null
          id: string
          inspection_id: string | null
          item_id: string | null
          responsible: string | null
          severity: string
          station_id: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          closure_attachment?: string | null
          closure_proof?: string | null
          closure_submitted_at?: string | null
          closure_submitted_by?: string | null
          corrective_action?: string | null
          country_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_on?: string | null
          event_id?: string | null
          id?: string
          inspection_id?: string | null
          item_id?: string | null
          responsible?: string | null
          severity?: string
          station_id: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          closure_attachment?: string | null
          closure_proof?: string | null
          closure_submitted_at?: string | null
          closure_submitted_by?: string | null
          corrective_action?: string | null
          country_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_on?: string | null
          event_id?: string | null
          id?: string
          inspection_id?: string | null
          item_id?: string | null
          responsible?: string | null
          severity?: string
          station_id?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_nonconformities_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_nonconformities_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "hse_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_nonconformities_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "hse_inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_nonconformities_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "hse_checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_nonconformities_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_nonconformities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hse_safety_items: {
        Row: {
          country_id: string
          created_at: string
          expires_on: string | null
          id: string
          kind: string
          label: string
          last_check_on: string | null
          next_check_on: string | null
          notes: string | null
          quantity: number
          reference: string | null
          station_id: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          expires_on?: string | null
          id?: string
          kind: string
          label: string
          last_check_on?: string | null
          next_check_on?: string | null
          notes?: string | null
          quantity?: number
          reference?: string | null
          station_id: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          country_id?: string
          created_at?: string
          expires_on?: string | null
          id?: string
          kind?: string
          label?: string
          last_check_on?: string | null
          next_check_on?: string | null
          notes?: string | null
          quantity?: number
          reference?: string | null
          station_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hse_safety_items_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_safety_items_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hse_safety_items_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      index_entries: {
        Row: {
          autoconso_montant: number
          banque_nom: string | null
          bons_carburant_nombre: number
          bons_carburant_valeur: number
          bons_clients_montant: number
          bons_entreprise_nombre: number
          bons_entreprise_valeur: number
          cartes_montant: number
          closure_id: string | null
          country_id: string | null
          created_at: string
          ecart_versement: number | null
          entry_date: string
          gasoil1_index_arrivee: number
          gasoil1_index_depart: number
          gasoil1_jauge: number
          gasoil2_index_arrivee: number
          gasoil2_index_depart: number
          gasoil2_jauge: number
          id: string
          montant_a_verser: number | null
          rejected_at: string | null
          rejected_by: string | null
          rejected_by_name: string | null
          rejection_reason: string | null
          reopen_count: number
          station_id: string
          status: string
          super1_index_arrivee: number
          super1_index_depart: number
          super1_jauge: number
          super2_index_arrivee: number
          super2_index_depart: number
          super2_jauge: number
          sync_warnings: NonNullable<Json>
          tenant_id: string | null
          tickets_valeur_montant: number
          total_bons: number | null
          total_gasoil_liters: number | null
          total_super_liters: number | null
          total_versements: number | null
          updated_at: string
          user_id: string
          validated_at: string | null
          validated_by: string | null
          validated_by_name: string | null
          validation_comment: string | null
          vente_globale: number | null
          versement_banque: number
          versement_banque_ref: string | null
          versement_liquidite: number
          versement_liquidite_note: string | null
          versement_momo: number
          versement_momo_ref: string | null
        }
        ComputedFields: never
        Insert: {
          autoconso_montant?: number
          banque_nom?: string | null
          bons_carburant_nombre?: number
          bons_carburant_valeur?: number
          bons_clients_montant?: number
          bons_entreprise_nombre?: number
          bons_entreprise_valeur?: number
          cartes_montant?: number
          closure_id?: string | null
          country_id?: string | null
          created_at?: string
          ecart_versement?: never
          entry_date: string
          gasoil1_index_arrivee?: number
          gasoil1_index_depart?: number
          gasoil1_jauge?: number
          gasoil2_index_arrivee?: number
          gasoil2_index_depart?: number
          gasoil2_jauge?: number
          id?: string
          montant_a_verser?: never
          rejected_at?: string | null
          rejected_by?: string | null
          rejected_by_name?: string | null
          rejection_reason?: string | null
          reopen_count?: number
          station_id: string
          status?: string
          super1_index_arrivee?: number
          super1_index_depart?: number
          super1_jauge?: number
          super2_index_arrivee?: number
          super2_index_depart?: number
          super2_jauge?: number
          sync_warnings?: NonNullable<Json>
          tenant_id?: string | null
          tickets_valeur_montant?: number
          total_bons?: never
          total_gasoil_liters?: never
          total_super_liters?: never
          total_versements?: never
          updated_at?: string
          user_id: string
          validated_at?: string | null
          validated_by?: string | null
          validated_by_name?: string | null
          validation_comment?: string | null
          vente_globale?: number | null
          versement_banque?: number
          versement_banque_ref?: string | null
          versement_liquidite?: number
          versement_liquidite_note?: string | null
          versement_momo?: number
          versement_momo_ref?: string | null
        }
        Update: {
          autoconso_montant?: number
          banque_nom?: string | null
          bons_carburant_nombre?: number
          bons_carburant_valeur?: number
          bons_clients_montant?: number
          bons_entreprise_nombre?: number
          bons_entreprise_valeur?: number
          cartes_montant?: number
          closure_id?: string | null
          country_id?: string | null
          created_at?: string
          ecart_versement?: never
          entry_date?: string
          gasoil1_index_arrivee?: number
          gasoil1_index_depart?: number
          gasoil1_jauge?: number
          gasoil2_index_arrivee?: number
          gasoil2_index_depart?: number
          gasoil2_jauge?: number
          id?: string
          montant_a_verser?: never
          rejected_at?: string | null
          rejected_by?: string | null
          rejected_by_name?: string | null
          rejection_reason?: string | null
          reopen_count?: number
          station_id?: string
          status?: string
          super1_index_arrivee?: number
          super1_index_depart?: number
          super1_jauge?: number
          super2_index_arrivee?: number
          super2_index_depart?: number
          super2_jauge?: number
          sync_warnings?: NonNullable<Json>
          tenant_id?: string | null
          tickets_valeur_montant?: number
          total_bons?: never
          total_gasoil_liters?: never
          total_super_liters?: never
          total_versements?: never
          updated_at?: string
          user_id?: string
          validated_at?: string | null
          validated_by?: string | null
          validated_by_name?: string | null
          validation_comment?: string | null
          vente_globale?: number | null
          versement_banque?: number
          versement_banque_ref?: string | null
          versement_liquidite?: number
          versement_liquidite_note?: string | null
          versement_momo?: number
          versement_momo_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "index_entries_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "index_entries_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "index_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      index_entry_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          country_id: string | null
          created_at: string
          entry_date: string | null
          entry_id: string
          id: string
          reason: string | null
          station_id: string | null
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          country_id?: string | null
          created_at?: string
          entry_date?: string | null
          entry_id: string
          id?: string
          reason?: string | null
          station_id?: string | null
          tenant_id?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          country_id?: string | null
          created_at?: string
          entry_date?: string | null
          entry_id?: string
          id?: string
          reason?: string | null
          station_id?: string | null
          tenant_id?: string | null
        }
        Relationships: []
      }
      index_tank_readings: {
        Row: {
          country_id: string | null
          created_at: string
          depotage: number
          depotage_reception: number
          depotage_refs: string | null
          ecart: number | null
          entry_date: string
          entry_id: string
          id: string
          jauge: number
          product_type: string
          sortie: number
          station_id: string
          stock_cloture: number | null
          stock_ouverture: number
          tank_id: string
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          depotage?: number
          depotage_reception?: number
          depotage_refs?: string | null
          ecart?: never
          entry_date: string
          entry_id: string
          id?: string
          jauge?: number
          product_type: string
          sortie?: number
          station_id: string
          stock_cloture?: never
          stock_ouverture?: number
          tank_id: string
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          depotage?: number
          depotage_reception?: number
          depotage_refs?: string | null
          ecart?: never
          entry_date?: string
          entry_id?: string
          id?: string
          jauge?: number
          product_type?: string
          sortie?: number
          station_id?: string
          stock_cloture?: never
          stock_ouverture?: number
          tank_id?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "index_tank_readings_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "index_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "index_tank_readings_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "index_tank_readings_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_connectors: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_host: string | null
          approved_routes: Json | null
          category: string
          config: NonNullable<Json>
          consecutive_failures: number
          country_id: string | null
          created_at: string
          created_by: string | null
          credential_hint: string | null
          credential_updated_at: string | null
          direction: string
          environment: string
          has_credentials: boolean
          id: string
          last_error: string | null
          last_success_at: string | null
          last_sync_at: string | null
          name: string
          next_run_at: string | null
          provider: string
          status: string
          sync_interval_minutes: number | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_host?: string | null
          approved_routes?: Json | null
          category: string
          config?: NonNullable<Json>
          consecutive_failures?: number
          country_id?: string | null
          created_at?: string
          created_by?: string | null
          credential_hint?: string | null
          credential_updated_at?: string | null
          direction?: string
          environment?: string
          has_credentials?: boolean
          id?: string
          last_error?: string | null
          last_success_at?: string | null
          last_sync_at?: string | null
          name: string
          next_run_at?: string | null
          provider: string
          status?: string
          sync_interval_minutes?: number | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_host?: string | null
          approved_routes?: Json | null
          category?: string
          config?: NonNullable<Json>
          consecutive_failures?: number
          country_id?: string | null
          created_at?: string
          created_by?: string | null
          credential_hint?: string | null
          credential_updated_at?: string | null
          direction?: string
          environment?: string
          has_credentials?: boolean
          id?: string
          last_error?: string | null
          last_success_at?: string | null
          last_sync_at?: string | null
          name?: string
          next_run_at?: string | null
          provider?: string
          status?: string
          sync_interval_minutes?: number | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_connectors_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_connectors_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_credentials: {
        Row: {
          ciphertext: string
          connector_id: string
          iv: string
          key_version: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ciphertext: string
          connector_id: string
          iv: string
          key_version?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ciphertext?: string
          connector_id?: string
          iv?: string
          key_version?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integration_credentials_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: true
            referencedRelation: "integration_connectors"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_mappings: {
        Row: {
          connector_id: string
          created_at: string
          entity: string
          external_value: string
          id: string
          internal_value: string
          transform: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          connector_id: string
          created_at?: string
          entity: string
          external_value: string
          id?: string
          internal_value: string
          transform?: NonNullable<Json>
        }
        Update: {
          connector_id?: string
          created_at?: string
          entity?: string
          external_value?: string
          id?: string
          internal_value?: string
          transform?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "integration_mappings_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "integration_connectors"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_scheduler_config: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      integration_sync_jobs: {
        Row: {
          attempts: number
          connector_id: string
          created_at: string
          finished_at: string | null
          id: string
          idempotency_key: string
          job_type: string
          last_error: string | null
          max_attempts: number
          next_attempt_at: string
          params: NonNullable<Json>
          requested_by: string | null
          result: Json | null
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          connector_id: string
          created_at?: string
          finished_at?: string | null
          id?: string
          idempotency_key: string
          job_type: string
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          params?: NonNullable<Json>
          requested_by?: string | null
          result?: Json | null
          started_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          connector_id?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          idempotency_key?: string
          job_type?: string
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          params?: NonNullable<Json>
          requested_by?: string | null
          result?: Json | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_sync_jobs_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "integration_connectors"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_sync_logs: {
        Row: {
          connector_id: string
          created_at: string
          details: NonNullable<Json>
          id: number
          job_id: string | null
          level: string
          message: string
        }
        ComputedFields: never
        Insert: {
          connector_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          job_id?: string | null
          level?: string
          message: string
        }
        Update: {
          connector_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: never
          job_id?: string | null
          level?: string
          message?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_sync_logs_connector_id_fkey"
            columns: ["connector_id"]
            isOneToOne: false
            referencedRelation: "integration_connectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "integration_sync_logs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "integration_sync_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      license_modules: {
        Row: {
          created_at: string
          id: string
          module_key: string
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          module_key: string
          plan_id: string
        }
        Update: {
          created_at?: string
          id?: string
          module_key?: string
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_modules_module_key_fkey"
            columns: ["module_key"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "license_modules_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "license_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      license_plans: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_system: boolean
          max_countries: number | null
          max_stations: number | null
          max_users: number | null
          name: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          max_countries?: number | null
          max_stations?: number | null
          max_users?: number | null
          name: string
          position?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          max_countries?: number | null
          max_stations?: number | null
          max_users?: number | null
          name?: string
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      licenses: {
        Row: {
          activation_date: string | null
          automatic_renewal: boolean
          created_at: string
          expiration_date: string
          expiry_policy: string
          grace_period_days: number
          id: string
          license_number: string
          max_countries: number | null
          max_stations: number | null
          max_users: number | null
          notes: string | null
          plan_id: string
          start_date: string
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activation_date?: string | null
          automatic_renewal?: boolean
          created_at?: string
          expiration_date: string
          expiry_policy?: string
          grace_period_days?: number
          id?: string
          license_number: string
          max_countries?: number | null
          max_stations?: number | null
          max_users?: number | null
          notes?: string | null
          plan_id: string
          start_date?: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          activation_date?: string | null
          automatic_renewal?: boolean
          created_at?: string
          expiration_date?: string
          expiry_policy?: string
          grace_period_days?: number
          id?: string
          license_number?: string
          max_countries?: number | null
          max_stations?: number | null
          max_users?: number | null
          notes?: string | null
          plan_id?: string
          start_date?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "licenses_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "license_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "licenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_carriers: {
        Row: {
          address: string | null
          code: string | null
          country_id: string
          created_at: string
          email: string | null
          id: string
          is_internal: boolean
          name: string
          phone: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code?: string | null
          country_id: string
          created_at?: string
          email?: string | null
          id?: string
          is_internal?: boolean
          name: string
          phone?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          code?: string | null
          country_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_internal?: boolean
          name?: string
          phone?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_carriers_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_carriers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_cmr_signatures: {
        Row: {
          country_id: string
          decision: string
          id: string
          receipt_number: string
          reserves: string | null
          role: string
          signature_png: string
          signed_at: string
          signed_by: string
          signer_name: string
          site_key: string
          tenant_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          decision?: string
          id?: string
          receipt_number: string
          reserves?: string | null
          role: string
          signature_png: string
          signed_at?: string
          signed_by: string
          signer_name: string
          site_key?: string
          tenant_id: string
          trip_id: string
        }
        Update: {
          country_id?: string
          decision?: string
          id?: string
          receipt_number?: string
          reserves?: string | null
          role?: string
          signature_png?: string
          signed_at?: string
          signed_by?: string
          signer_name?: string
          site_key?: string
          tenant_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_cmr_signatures_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_cmr_signatures_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_cmr_signatures_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_compartments: {
        Row: {
          calibration_ref: string | null
          capacity_litres: number
          country_id: string
          created_at: string
          id: string
          position: number
          tenant_id: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          calibration_ref?: string | null
          capacity_litres: number
          country_id: string
          created_at?: string
          id?: string
          position: number
          tenant_id: string
          vehicle_id: string
        }
        Update: {
          calibration_ref?: string | null
          capacity_litres?: number
          country_id?: string
          created_at?: string
          id?: string
          position?: number
          tenant_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_compartments_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_compartments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_compartments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_delivery_note_events: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          note_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          note_id: string
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          note_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_delivery_note_events_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "logistics_delivery_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_delivery_note_signatures: {
        Row: {
          decision: string
          id: string
          note_id: string
          reserves: string | null
          role: string
          signature_png: string
          signed_at: string
          signed_by: string
          signer_name: string
        }
        ComputedFields: never
        Insert: {
          decision: string
          id?: string
          note_id: string
          reserves?: string | null
          role: string
          signature_png: string
          signed_at?: string
          signed_by: string
          signer_name: string
        }
        Update: {
          decision?: string
          id?: string
          note_id?: string
          reserves?: string | null
          role?: string
          signature_png?: string
          signed_at?: string
          signed_by?: string
          signer_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_delivery_note_signatures_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "logistics_delivery_notes"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_delivery_notes: {
        Row: {
          carrier_user: string | null
          client_id: string | null
          consignee_user: string | null
          correction_of: string | null
          correction_reason: string | null
          country_id: string
          created_at: string
          id: string
          lifting_id: string | null
          number: string
          shipper_user: string | null
          site_key: string
          snapshot: NonNullable<Json>
          station_id: string | null
          superseded_at: string | null
          superseded_received: Json | null
          tenant_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          carrier_user?: string | null
          client_id?: string | null
          consignee_user?: string | null
          correction_of?: string | null
          correction_reason?: string | null
          country_id: string
          created_at?: string
          id?: string
          lifting_id?: string | null
          number?: string
          shipper_user?: string | null
          site_key: string
          snapshot: NonNullable<Json>
          station_id?: string | null
          superseded_at?: string | null
          superseded_received?: Json | null
          tenant_id: string
          trip_id: string
        }
        Update: {
          carrier_user?: string | null
          client_id?: string | null
          consignee_user?: string | null
          correction_of?: string | null
          correction_reason?: string | null
          country_id?: string
          created_at?: string
          id?: string
          lifting_id?: string | null
          number?: string
          shipper_user?: string | null
          site_key?: string
          snapshot?: NonNullable<Json>
          station_id?: string | null
          superseded_at?: string | null
          superseded_received?: Json | null
          tenant_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_delivery_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_delivery_notes_correction_of_fkey"
            columns: ["correction_of"]
            isOneToOne: false
            referencedRelation: "logistics_delivery_notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_delivery_notes_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_delivery_notes_lifting_id_fkey"
            columns: ["lifting_id"]
            isOneToOne: false
            referencedRelation: "depot_lifting_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_delivery_notes_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_delivery_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_delivery_notes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_delivery_reversals: {
        Row: {
          author_id: string | null
          author_name: string | null
          client_id: string
          consumption: Json | null
          country_id: string
          created_at: string
          delivered_at: string
          delivery_id: string
          id: string
          load_id: string
          product_id: string | null
          qty_delivered: number
          qty_planned: number
          reason: string
          snapshot: NonNullable<Json>
          tenant_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          client_id: string
          consumption?: Json | null
          country_id: string
          created_at?: string
          delivered_at: string
          delivery_id: string
          id?: string
          load_id: string
          product_id?: string | null
          qty_delivered: number
          qty_planned: number
          reason: string
          snapshot: NonNullable<Json>
          tenant_id: string
          trip_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          client_id?: string
          consumption?: Json | null
          country_id?: string
          created_at?: string
          delivered_at?: string
          delivery_id?: string
          id?: string
          load_id?: string
          product_id?: string | null
          qty_delivered?: number
          qty_planned?: number
          reason?: string
          snapshot?: NonNullable<Json>
          tenant_id?: string
          trip_id?: string
        }
        Relationships: []
      }
      logistics_discharge_reversals: {
        Row: {
          author_id: string | null
          author_name: string | null
          country_id: string
          created_at: string
          discharge_date: string | null
          discharge_id: string
          gauge_after: number
          gauge_before: number
          id: string
          load_id: string
          product_id: string
          qty_bl: number
          reason: string
          reversal_movement_id: string | null
          snapshot: NonNullable<Json>
          station_id: string
          stock_movement_id: string | null
          tank_id: string
          tenant_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          country_id: string
          created_at?: string
          discharge_date?: string | null
          discharge_id: string
          gauge_after: number
          gauge_before: number
          id?: string
          load_id: string
          product_id: string
          qty_bl: number
          reason: string
          reversal_movement_id?: string | null
          snapshot: NonNullable<Json>
          station_id: string
          stock_movement_id?: string | null
          tank_id: string
          tenant_id: string
          trip_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          country_id?: string
          created_at?: string
          discharge_date?: string | null
          discharge_id?: string
          gauge_after?: number
          gauge_before?: number
          id?: string
          load_id?: string
          product_id?: string
          qty_bl?: number
          reason?: string
          reversal_movement_id?: string | null
          snapshot?: NonNullable<Json>
          station_id?: string
          stock_movement_id?: string | null
          tank_id?: string
          tenant_id?: string
          trip_id?: string
        }
        Relationships: []
      }
      logistics_discharges: {
        Row: {
          author_id: string | null
          country_id: string
          created_at: string
          discharge_date: string | null
          gauge_after: number
          gauge_before: number
          id: string
          load_id: string
          note: string | null
          product_id: string
          qty_bl: number
          qty_measured: number | null
          station_id: string
          stock_booked: boolean
          stock_movement_id: string | null
          tank_id: string
          tenant_id: string
          trip_id: string
          variance: number | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          country_id: string
          created_at?: string
          discharge_date?: string | null
          gauge_after: number
          gauge_before: number
          id?: string
          load_id: string
          note?: string | null
          product_id: string
          qty_bl: number
          qty_measured?: never
          station_id: string
          stock_booked?: boolean
          stock_movement_id?: string | null
          tank_id: string
          tenant_id: string
          trip_id: string
          variance?: never
        }
        Update: {
          author_id?: string | null
          country_id?: string
          created_at?: string
          discharge_date?: string | null
          gauge_after?: number
          gauge_before?: number
          id?: string
          load_id?: string
          note?: string | null
          product_id?: string
          qty_bl?: number
          qty_measured?: never
          station_id?: string
          stock_booked?: boolean
          stock_movement_id?: string | null
          tank_id?: string
          tenant_id?: string
          trip_id?: string
          variance?: never
        }
        Relationships: [
          {
            foreignKeyName: "logistics_discharges_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: true
            referencedRelation: "logistics_trip_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_discharges_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_discharges_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_discharges_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_documents: {
        Row: {
          country_id: string
          created_at: string
          doc_number: string | null
          doc_type: string
          driver_id: string | null
          entity_type: string
          expires_on: string | null
          id: string
          issued_on: string | null
          tenant_id: string
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          doc_number?: string | null
          doc_type: string
          driver_id?: string | null
          entity_type: string
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          tenant_id: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          country_id?: string
          created_at?: string
          doc_number?: string | null
          doc_type?: string
          driver_id?: string | null
          entity_type?: string
          expires_on?: string | null
          id?: string
          issued_on?: string | null
          tenant_id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "logistics_documents_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_documents_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "logistics_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_drivers: {
        Row: {
          carrier_id: string | null
          country_id: string
          created_at: string
          full_name: string
          id: string
          license_number: string | null
          phone: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_id?: string | null
          country_id: string
          created_at?: string
          full_name: string
          id?: string
          license_number?: string | null
          phone?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          carrier_id?: string | null
          country_id?: string
          created_at?: string
          full_name?: string
          id?: string
          license_number?: string | null
          phone?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_drivers_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "logistics_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_drivers_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_drivers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_gps_positions: {
        Row: {
          country_id: string
          created_at: string
          heading: number | null
          id: string
          latitude: number
          longitude: number
          odometer_km: number | null
          provider: string | null
          raw: Json | null
          recorded_at: string
          source: string
          speed_kmh: number | null
          tenant_id: string
          trip_id: string | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          heading?: number | null
          id?: string
          latitude: number
          longitude: number
          odometer_km?: number | null
          provider?: string | null
          raw?: Json | null
          recorded_at?: string
          source?: string
          speed_kmh?: number | null
          tenant_id: string
          trip_id?: string | null
          vehicle_id?: string | null
        }
        Update: {
          country_id?: string
          created_at?: string
          heading?: number | null
          id?: string
          latitude?: number
          longitude?: number
          odometer_km?: number | null
          provider?: string | null
          raw?: Json | null
          recorded_at?: string
          source?: string
          speed_kmh?: number | null
          tenant_id?: string
          trip_id?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "logistics_gps_positions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_gps_positions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_gps_positions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_gps_positions_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_load_deliveries: {
        Row: {
          author_id: string | null
          country_id: string
          delivered_at: string
          id: string
          load_id: string
          note: string | null
          qty_delivered: number
          tenant_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          country_id: string
          delivered_at?: string
          id?: string
          load_id: string
          note?: string | null
          qty_delivered: number
          tenant_id: string
          trip_id: string
        }
        Update: {
          author_id?: string | null
          country_id?: string
          delivered_at?: string
          id?: string
          load_id?: string
          note?: string | null
          qty_delivered?: number
          tenant_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_load_deliveries_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_load_deliveries_load_id_fkey"
            columns: ["load_id"]
            isOneToOne: true
            referencedRelation: "logistics_trip_loads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_load_deliveries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_load_deliveries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_seals: {
        Row: {
          country_id: string
          created_at: string
          id: string
          serial: string
          status: string
          tenant_id: string
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          id?: string
          serial: string
          status?: string
          tenant_id: string
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          country_id?: string
          created_at?: string
          id?: string
          serial?: string
          status?: string
          tenant_id?: string
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_seals_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_seals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_trip_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          country_id: string
          created_at: string
          data: Json | null
          from_status: string | null
          id: string
          reason: string | null
          tenant_id: string
          to_status: string | null
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          country_id: string
          created_at?: string
          data?: Json | null
          from_status?: string | null
          id?: string
          reason?: string | null
          tenant_id: string
          to_status?: string | null
          trip_id: string
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          country_id?: string
          created_at?: string
          data?: Json | null
          from_status?: string | null
          id?: string
          reason?: string | null
          tenant_id?: string
          to_status?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_trip_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_events_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_trip_loads: {
        Row: {
          client_id: string | null
          compartment_id: string | null
          country_id: string
          created_at: string
          customer_order_line_id: string | null
          destination_type: string
          id: string
          product_id: string
          provision_number: string | null
          qty_litres: number
          station_id: string | null
          stop_order: number
          tenant_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          compartment_id?: string | null
          country_id: string
          created_at?: string
          customer_order_line_id?: string | null
          destination_type: string
          id?: string
          product_id: string
          provision_number?: string | null
          qty_litres: number
          station_id?: string | null
          stop_order?: number
          tenant_id: string
          trip_id: string
        }
        Update: {
          client_id?: string | null
          compartment_id?: string | null
          country_id?: string
          created_at?: string
          customer_order_line_id?: string | null
          destination_type?: string
          id?: string
          product_id?: string
          provision_number?: string | null
          qty_litres?: number
          station_id?: string | null
          stop_order?: number
          tenant_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_trip_loads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_compartment_id_fkey"
            columns: ["compartment_id"]
            isOneToOne: false
            referencedRelation: "logistics_compartments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_customer_order_line_id_fkey"
            columns: ["customer_order_line_id"]
            isOneToOne: false
            referencedRelation: "b2b_customer_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trip_loads_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_trips: {
        Row: {
          arrived_at: string | null
          carrier_id: string | null
          country_id: string
          created_at: string
          created_by: string | null
          delivered_at: string | null
          departed_at: string | null
          driver_id: string | null
          eta: string | null
          id: string
          incident_note: string | null
          last_position: Json | null
          load_mode: string
          loaded_at: string | null
          loading_started_at: string | null
          planned_departure: string | null
          qty_delivered: number | null
          qty_loaded: number | null
          reference: string | null
          status: string
          supply_request_id: string | null
          tanker_id: string | null
          tenant_id: string
          tolerance_pct: number
          truck_id: string | null
          unloading_started_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arrived_at?: string | null
          carrier_id?: string | null
          country_id: string
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          departed_at?: string | null
          driver_id?: string | null
          eta?: string | null
          id?: string
          incident_note?: string | null
          last_position?: Json | null
          load_mode?: string
          loaded_at?: string | null
          loading_started_at?: string | null
          planned_departure?: string | null
          qty_delivered?: number | null
          qty_loaded?: number | null
          reference?: string | null
          status?: string
          supply_request_id?: string | null
          tanker_id?: string | null
          tenant_id: string
          tolerance_pct?: number
          truck_id?: string | null
          unloading_started_at?: string | null
          updated_at?: string
        }
        Update: {
          arrived_at?: string | null
          carrier_id?: string | null
          country_id?: string
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          departed_at?: string | null
          driver_id?: string | null
          eta?: string | null
          id?: string
          incident_note?: string | null
          last_position?: Json | null
          load_mode?: string
          loaded_at?: string | null
          loading_started_at?: string | null
          planned_departure?: string | null
          qty_delivered?: number | null
          qty_loaded?: number | null
          reference?: string | null
          status?: string
          supply_request_id?: string | null
          tanker_id?: string | null
          tenant_id?: string
          tolerance_pct?: number
          truck_id?: string | null
          unloading_started_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "logistics_trips_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "logistics_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trips_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "logistics_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trips_supply_request_id_fkey"
            columns: ["supply_request_id"]
            isOneToOne: false
            referencedRelation: "supply_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trips_tanker_id_fkey"
            columns: ["tanker_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trips_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_trips_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      logistics_vehicles: {
        Row: {
          brand: string | null
          capacity_litres: number | null
          carrier_id: string | null
          country_id: string
          created_at: string
          default_driver_id: string | null
          default_trailer_id: string | null
          gps_device_id: string | null
          id: string
          kind: string
          legacy_truck_id: string | null
          model: string | null
          notes: string | null
          registration: string
          status: string
          tenant_id: string
          updated_at: string
          vin: string | null
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          capacity_litres?: number | null
          carrier_id?: string | null
          country_id: string
          created_at?: string
          default_driver_id?: string | null
          default_trailer_id?: string | null
          gps_device_id?: string | null
          id?: string
          kind: string
          legacy_truck_id?: string | null
          model?: string | null
          notes?: string | null
          registration: string
          status?: string
          tenant_id: string
          updated_at?: string
          vin?: string | null
        }
        Update: {
          brand?: string | null
          capacity_litres?: number | null
          carrier_id?: string | null
          country_id?: string
          created_at?: string
          default_driver_id?: string | null
          default_trailer_id?: string | null
          gps_device_id?: string | null
          id?: string
          kind?: string
          legacy_truck_id?: string | null
          model?: string | null
          notes?: string | null
          registration?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "logistics_vehicles_carrier_id_fkey"
            columns: ["carrier_id"]
            isOneToOne: false
            referencedRelation: "logistics_carriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_vehicles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_vehicles_default_driver_id_fkey"
            columns: ["default_driver_id"]
            isOneToOne: false
            referencedRelation: "logistics_drivers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_vehicles_default_trailer_id_fkey"
            columns: ["default_trailer_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "logistics_vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_assets: {
        Row: {
          asset_number: string
          category: string
          country_id: string
          created_at: string
          created_by: string | null
          custom_category: string | null
          depot_id: string | null
          id: string
          installed_on: string | null
          location_detail: string | null
          location_type: string
          manufacturer: string | null
          model: string | null
          notes: string | null
          serial_number: string | null
          station_id: string | null
          status: string
          tenant_id: string
          updated_at: string
          warranty_until: string | null
        }
        ComputedFields: never
        Insert: {
          asset_number: string
          category: string
          country_id: string
          created_at?: string
          created_by?: string | null
          custom_category?: string | null
          depot_id?: string | null
          id?: string
          installed_on?: string | null
          location_detail?: string | null
          location_type?: string
          manufacturer?: string | null
          model?: string | null
          notes?: string | null
          serial_number?: string | null
          station_id?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          warranty_until?: string | null
        }
        Update: {
          asset_number?: string
          category?: string
          country_id?: string
          created_at?: string
          created_by?: string | null
          custom_category?: string | null
          depot_id?: string | null
          id?: string
          installed_on?: string | null
          location_detail?: string | null
          location_type?: string
          manufacturer?: string | null
          model?: string | null
          notes?: string | null
          serial_number?: string | null
          station_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          warranty_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_assets_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_assets_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_assets_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_assets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_contracts: {
        Row: {
          amount: number
          billing_frequency: string
          client_contact: string | null
          contract_number: string
          contract_type: string
          created_at: string
          document_url: string | null
          end_date: string
          id: string
          lumatek_manager: string | null
          notes: string | null
          previous_contract_id: string | null
          signature_date: string | null
          sla: string | null
          start_date: string
          status: string
          support_level: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          billing_frequency?: string
          client_contact?: string | null
          contract_number?: string
          contract_type?: string
          created_at?: string
          document_url?: string | null
          end_date: string
          id?: string
          lumatek_manager?: string | null
          notes?: string | null
          previous_contract_id?: string | null
          signature_date?: string | null
          sla?: string | null
          start_date: string
          status?: string
          support_level?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          billing_frequency?: string
          client_contact?: string | null
          contract_number?: string
          contract_type?: string
          created_at?: string
          document_url?: string | null
          end_date?: string
          id?: string
          lumatek_manager?: string | null
          notes?: string | null
          previous_contract_id?: string | null
          signature_date?: string | null
          sla?: string | null
          start_date?: string
          status?: string
          support_level?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_contracts_previous_contract_id_fkey"
            columns: ["previous_contract_id"]
            isOneToOne: false
            referencedRelation: "maintenance_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_contracts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_events: {
        Row: {
          actor_id: string | null
          asset_id: string
          country_id: string
          created_at: string
          details: Json | null
          event: string
          id: string
          tenant_id: string
          work_order_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          asset_id: string
          country_id: string
          created_at?: string
          details?: Json | null
          event: string
          id?: string
          tenant_id: string
          work_order_id?: string | null
        }
        Update: {
          actor_id?: string | null
          asset_id?: string
          country_id?: string
          created_at?: string
          details?: Json | null
          event?: string
          id?: string
          tenant_id?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_events_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "maintenance_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_parts: {
        Row: {
          country_id: string
          created_at: string
          id: string
          name: string
          quantity: number
          tenant_id: string
          unit_cost: number
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          id?: string
          name: string
          quantity: number
          tenant_id: string
          unit_cost?: number
          work_order_id: string
        }
        Update: {
          country_id?: string
          created_at?: string
          id?: string
          name?: string
          quantity?: number
          tenant_id?: string
          unit_cost?: number
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_parts_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_parts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_parts_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "maintenance_work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_plans: {
        Row: {
          asset_id: string
          country_id: string
          created_at: string
          frequency_days: number
          id: string
          is_active: boolean
          last_done_on: string | null
          next_due_on: string
          provider: string | null
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          country_id: string
          created_at?: string
          frequency_days: number
          id?: string
          is_active?: boolean
          last_done_on?: string | null
          next_due_on: string
          provider?: string | null
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          asset_id?: string
          country_id?: string
          created_at?: string
          frequency_days?: number
          id?: string
          is_active?: boolean
          last_done_on?: string | null
          next_due_on?: string
          provider?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_plans_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "maintenance_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_plans_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_work_orders: {
        Row: {
          asset_id: string
          completed_at: string | null
          country_id: string
          created_at: string
          created_by: string | null
          downtime_hours: number
          failure_description: string | null
          id: string
          kind: string
          labour_cost: number
          number: string | null
          opened_at: string
          parts_cost: number
          plan_id: string | null
          priority: string
          provider: string | null
          report: string | null
          started_at: string | null
          status: string
          technician: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          completed_at?: string | null
          country_id: string
          created_at?: string
          created_by?: string | null
          downtime_hours?: number
          failure_description?: string | null
          id?: string
          kind: string
          labour_cost?: number
          number?: string | null
          opened_at?: string
          parts_cost?: number
          plan_id?: string | null
          priority?: string
          provider?: string | null
          report?: string | null
          started_at?: string | null
          status?: string
          technician?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          asset_id?: string
          completed_at?: string | null
          country_id?: string
          created_at?: string
          created_by?: string | null
          downtime_hours?: number
          failure_description?: string | null
          id?: string
          kind?: string
          labour_cost?: number
          number?: string | null
          opened_at?: string
          parts_cost?: number
          plan_id?: string | null
          priority?: string
          provider?: string | null
          report?: string | null
          started_at?: string | null
          status?: string
          technician?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_work_orders_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "maintenance_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_work_orders_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_work_orders_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_work_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_core: boolean
          key: string
          label: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_core?: boolean
          key: string
          label: string
          position?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_core?: boolean
          key?: string
          label?: string
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      nozzles: {
        Row: {
          country_id: string | null
          created_at: string
          equipment_type_id: string | null
          id: string
          name: string
          notes: string | null
          number: number
          product_id: string | null
          pump_id: string
          station_id: string
          status: string
          tank_id: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          equipment_type_id?: string | null
          id?: string
          name: string
          notes?: string | null
          number?: number
          product_id?: string | null
          pump_id: string
          station_id: string
          status?: string
          tank_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          equipment_type_id?: string | null
          id?: string
          name?: string
          notes?: string | null
          number?: number
          product_id?: string | null
          pump_id?: string
          station_id?: string
          status?: string
          tank_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nozzles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nozzles_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nozzles_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nozzles_pump_id_fkey"
            columns: ["pump_id"]
            isOneToOne: false
            referencedRelation: "pumps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nozzles_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nozzles_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nozzles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          amount_ht: number
          amount_ttc: number
          country_id: string | null
          created_at: string
          id: string
          product_type: string
          proforma_number: string
          station_id: string
          status: string
          supplier: string
          tenant_id: string | null
          total_quantity: number
          unit_price: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_ht?: number
          amount_ttc?: number
          country_id?: string | null
          created_at?: string
          id?: string
          product_type?: string
          proforma_number: string
          station_id: string
          status?: string
          supplier: string
          tenant_id?: string | null
          total_quantity?: number
          unit_price?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_ht?: number
          amount_ttc?: number
          country_id?: string | null
          created_at?: string
          id?: string
          product_type?: string
          proforma_number?: string
          station_id?: string
          status?: string
          supplier?: string
          tenant_id?: string | null
          total_quantity?: number
          unit_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          code: string
          country_id: string
          created_at: string
          id: string
          is_active: boolean
          kind: string
          label: string
          position: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          country_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          label: string
          position?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          country_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          label?: string
          position?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_methods_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      perequation_claim_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          claim_id: string
          country_id: string
          created_at: string
          data: NonNullable<Json>
          from_status: string | null
          id: string
          reason: string | null
          tenant_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          claim_id: string
          country_id: string
          created_at?: string
          data?: NonNullable<Json>
          from_status?: string | null
          id?: string
          reason?: string | null
          tenant_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          claim_id?: string
          country_id?: string
          created_at?: string
          data?: NonNullable<Json>
          from_status?: string | null
          id?: string
          reason?: string | null
          tenant_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "perequation_claim_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "perequation_claims"
            referencedColumns: ["id"]
          },
        ]
      }
      perequation_claims: {
        Row: {
          collected_amount: number
          country_id: string
          created_at: string
          created_by: string | null
          differential_amount: number
          id: string
          lines_count: number
          note: string | null
          number: string
          period_from: string
          period_to: string
          provision_amount: number
          settled_amount: number | null
          settled_date: string | null
          settlement_reference: string | null
          status: string
          tenant_id: string
          updated_at: string
          volume_liters: number
        }
        ComputedFields: never
        Insert: {
          collected_amount?: number
          country_id: string
          created_at?: string
          created_by?: string | null
          differential_amount?: number
          id?: string
          lines_count?: number
          note?: string | null
          number: string
          period_from: string
          period_to: string
          provision_amount?: number
          settled_amount?: number | null
          settled_date?: string | null
          settlement_reference?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          volume_liters?: number
        }
        Update: {
          collected_amount?: number
          country_id?: string
          created_at?: string
          created_by?: string | null
          differential_amount?: number
          id?: string
          lines_count?: number
          note?: string | null
          number?: string
          period_from?: string
          period_to?: string
          provision_amount?: number
          settled_amount?: number | null
          settled_date?: string | null
          settlement_reference?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          volume_liters?: number
        }
        Relationships: []
      }
      perequation_collected_rates: {
        Row: {
          country_id: string
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          rate_per_liter: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          rate_per_liter: number
          tenant_id: string
        }
        Update: {
          country_id?: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          rate_per_liter?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perequation_collected_rates_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_collected_rates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      perequation_entries: {
        Row: {
          bl_number: string | null
          claim_id: string | null
          country_id: string | null
          created_at: string
          delivery_date: string
          discharge_id: string | null
          id: string
          notes: string | null
          product_type: string
          quantity_liters: number
          rate_per_liter: number
          received_date: string | null
          source: string
          station_id: string
          status: string
          supply_id: string | null
          tenant_id: string | null
          total_amount: number
          trip_id: string | null
          trip_reference: string | null
          updated_at: string
          user_id: string
          vehicle_registration: string | null
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          bl_number?: string | null
          claim_id?: string | null
          country_id?: string | null
          created_at?: string
          delivery_date?: string
          discharge_id?: string | null
          id?: string
          notes?: string | null
          product_type: string
          quantity_liters?: number
          rate_per_liter?: number
          received_date?: string | null
          source?: string
          station_id: string
          status?: string
          supply_id?: string | null
          tenant_id?: string | null
          total_amount?: number
          trip_id?: string | null
          trip_reference?: string | null
          updated_at?: string
          user_id: string
          vehicle_registration?: string | null
          zone_id?: string | null
        }
        Update: {
          bl_number?: string | null
          claim_id?: string | null
          country_id?: string | null
          created_at?: string
          delivery_date?: string
          discharge_id?: string | null
          id?: string
          notes?: string | null
          product_type?: string
          quantity_liters?: number
          rate_per_liter?: number
          received_date?: string | null
          source?: string
          station_id?: string
          status?: string
          supply_id?: string | null
          tenant_id?: string | null
          total_amount?: number
          trip_id?: string | null
          trip_reference?: string | null
          updated_at?: string
          user_id?: string
          vehicle_registration?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "perequation_entries_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "perequation_claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_entries_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_entries_discharge_id_fkey"
            columns: ["discharge_id"]
            isOneToOne: true
            referencedRelation: "logistics_discharges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_entries_supply_id_fkey"
            columns: ["supply_id"]
            isOneToOne: false
            referencedRelation: "supplies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_entries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "logistics_trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_entries_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "perequation_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      perequation_localities: {
        Row: {
          country_id: string
          created_at: string
          distance_km: number | null
          effective_from: string
          id: string
          imported_by: string | null
          name: string
          rate_per_liter: number
          tenant_id: string
          tier: string | null
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          distance_km?: number | null
          effective_from: string
          id?: string
          imported_by?: string | null
          name: string
          rate_per_liter: number
          tenant_id: string
          tier?: string | null
        }
        Update: {
          country_id?: string
          created_at?: string
          distance_km?: number | null
          effective_from?: string
          id?: string
          imported_by?: string | null
          name?: string
          rate_per_liter?: number
          tenant_id?: string
          tier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "perequation_localities_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_localities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      perequation_rates: {
        Row: {
          country_id: string | null
          created_at: string
          created_by: string
          effective_from: string
          id: string
          product_type: string
          rate_per_liter: number
          tenant_id: string | null
          updated_at: string
          zone_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          created_by: string
          effective_from?: string
          id?: string
          product_type: string
          rate_per_liter?: number
          tenant_id?: string | null
          updated_at?: string
          zone_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          created_by?: string
          effective_from?: string
          id?: string
          product_type?: string
          rate_per_liter?: number
          tenant_id?: string | null
          updated_at?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perequation_rates_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_rates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_rates_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "perequation_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      perequation_zones: {
        Row: {
          country_id: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          name: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          name: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "perequation_zones_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perequation_zones_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          action: string
          code: string
          created_at: string
          group_label: string
          help_text: string | null
          id: string
          label: string
          module: string
          prerequisites: string[]
          screen_label: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          code: string
          created_at?: string
          group_label?: string
          help_text?: string | null
          id?: string
          label: string
          module: string
          prerequisites?: string[]
          screen_label?: string | null
        }
        Update: {
          action?: string
          code?: string
          created_at?: string
          group_label?: string
          help_text?: string | null
          id?: string
          label?: string
          module?: string
          prerequisites?: string[]
          screen_label?: string | null
        }
        Relationships: []
      }
      petroleum_products: {
        Row: {
          category: string
          code: string
          color: string
          country_id: string | null
          created_at: string
          density: number | null
          id: string
          name: string
          position: number
          status: string
          tenant_id: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          code: string
          color?: string
          country_id?: string | null
          created_at?: string
          density?: number | null
          id?: string
          name: string
          position?: number
          status?: string
          tenant_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          code?: string
          color?: string
          country_id?: string | null
          created_at?: string
          density?: number | null
          id?: string
          name?: string
          position?: number
          status?: string
          tenant_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "petroleum_products_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "petroleum_products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "petroleum_products_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units_of_measure"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      price_structures: {
        Row: {
          country: string
          country_id: string | null
          created_at: string
          effective_date: string
          elements: NonNullable<Json>
          gasoil_price: number
          id: string
          is_active: boolean
          label: string | null
          super_price: number
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          country_id?: string | null
          created_at?: string
          effective_date: string
          elements?: NonNullable<Json>
          gasoil_price?: number
          id?: string
          is_active?: boolean
          label?: string | null
          super_price?: number
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          country?: string
          country_id?: string | null
          created_at?: string
          effective_date?: string
          elements?: NonNullable<Json>
          gasoil_price?: number
          id?: string
          is_active?: boolean
          label?: string | null
          super_price?: number
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_structures_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_structures_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          country_id: string | null
          created_at: string
          full_name: string | null
          id: string
          is_active: boolean
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          tenant_id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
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
      pump_index_entries: {
        Row: {
          country_id: string | null
          created_at: string
          entry_date: string
          entry_id: string
          id: string
          index_arrivee: number
          index_depart: number
          liters_net: number | null
          liters_sold: number | null
          product_type: string
          pump_id: string
          retour_cuve: number
          station_id: string
          tank_id: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          entry_date: string
          entry_id: string
          id?: string
          index_arrivee?: number
          index_depart?: number
          liters_net?: never
          liters_sold?: never
          product_type: string
          pump_id: string
          retour_cuve?: number
          station_id: string
          tank_id?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          entry_date?: string
          entry_id?: string
          id?: string
          index_arrivee?: number
          index_depart?: number
          liters_net?: never
          liters_sold?: never
          product_type?: string
          pump_id?: string
          retour_cuve?: number
          station_id?: string
          tank_id?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pump_index_entries_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pump_index_entries_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "index_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pump_index_entries_pump_id_fkey"
            columns: ["pump_id"]
            isOneToOne: false
            referencedRelation: "pumps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pump_index_entries_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pump_index_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      pumps: {
        Row: {
          country_id: string | null
          created_at: string
          equipment_type_id: string | null
          id: string
          name: string
          position: number
          product_id: string | null
          product_type: string
          station_id: string
          status: string
          tank_id: string | null
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          equipment_type_id?: string | null
          id?: string
          name: string
          position?: number
          product_id?: string | null
          product_type: string
          station_id: string
          status?: string
          tank_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          equipment_type_id?: string | null
          id?: string
          name?: string
          position?: number
          product_id?: string | null
          product_type?: string
          station_id?: string
          status?: string
          tank_id?: string | null
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pumps_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pumps_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pumps_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pumps_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pumps_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pumps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      push_devices: {
        Row: {
          created_at: string
          id: string
          lang: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lang?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lang?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_dispatch_config: {
        Row: {
          id: boolean
          secret: string
          url: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          secret: string
          url: string
        }
        Update: {
          id?: boolean
          secret?: string
          url?: string
        }
        Relationships: []
      }
      push_outbox: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          delivered_devices: string[]
          entity_id: string
          id: string
          kind: string
          last_error: string | null
          payload: NonNullable<Json>
          recipients: string[]
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          delivered_devices?: string[]
          entity_id: string
          id?: string
          kind: string
          last_error?: string | null
          payload: NonNullable<Json>
          recipients: string[]
          sent_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          delivered_devices?: string[]
          entity_id?: string
          id?: string
          kind?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          recipients?: string[]
          sent_at?: string | null
          status?: string
        }
        Relationships: []
      }
      push_tickets: {
        Row: {
          created_at: string
          ticket_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ticket_id: string
          token: string
        }
        Update: {
          created_at?: string
          ticket_id?: string
          token?: string
        }
        Relationships: []
      }
      reconciliation_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          comment: string | null
          country_id: string
          created_at: string
          data: Json | null
          from_workflow: string | null
          id: string
          reconciliation_id: string
          result: string | null
          tenant_id: string
          to_workflow: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          comment?: string | null
          country_id: string
          created_at?: string
          data?: Json | null
          from_workflow?: string | null
          id?: string
          reconciliation_id: string
          result?: string | null
          tenant_id: string
          to_workflow?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          comment?: string | null
          country_id?: string
          created_at?: string
          data?: Json | null
          from_workflow?: string | null
          id?: string
          reconciliation_id?: string
          result?: string | null
          tenant_id?: string
          to_workflow?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_events_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliation_tolerances: {
        Row: {
          amt_anomaly: number
          amt_critical: number
          amt_watch: number
          country_id: string
          created_at: string
          id: string
          product_id: string | null
          tenant_id: string
          updated_at: string
          vol_anomaly_pct: number
          vol_critical_pct: number
          vol_watch_pct: number
        }
        ComputedFields: never
        Insert: {
          amt_anomaly?: number
          amt_critical?: number
          amt_watch?: number
          country_id: string
          created_at?: string
          id?: string
          product_id?: string | null
          tenant_id: string
          updated_at?: string
          vol_anomaly_pct?: number
          vol_critical_pct?: number
          vol_watch_pct?: number
        }
        Update: {
          amt_anomaly?: number
          amt_critical?: number
          amt_watch?: number
          country_id?: string
          created_at?: string
          id?: string
          product_id?: string | null
          tenant_id?: string
          updated_at?: string
          vol_anomaly_pct?: number
          vol_critical_pct?: number
          vol_watch_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_tolerances_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_tolerances_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliation_tolerances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliations: {
        Row: {
          closure_id: string | null
          collected_amount: number
          computed_at: string
          computed_by: string | null
          country_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          last_comment: string | null
          recon_date: string
          result: string
          sales_amount: number
          sales_volume: number
          station_id: string
          tenant_id: string
          updated_at: string
          value_variance: number
          volume_variance: number
          workflow: string
        }
        ComputedFields: never
        Insert: {
          closure_id?: string | null
          collected_amount?: number
          computed_at?: string
          computed_by?: string | null
          country_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          last_comment?: string | null
          recon_date: string
          result?: string
          sales_amount?: number
          sales_volume?: number
          station_id: string
          tenant_id: string
          updated_at?: string
          value_variance?: number
          volume_variance?: number
          workflow?: string
        }
        Update: {
          closure_id?: string | null
          collected_amount?: number
          computed_at?: string
          computed_by?: string | null
          country_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          last_comment?: string | null
          recon_date?: string
          result?: string
          sales_amount?: number
          sales_volume?: number
          station_id?: string
          tenant_id?: string
          updated_at?: string
          value_variance?: number
          volume_variance?: number
          workflow?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconciliations_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: false
            referencedRelation: "daily_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliations_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliations_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reconciliations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          name: string
          position: number
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name: string
          position?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name?: string
          position?: number
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      station_assignments: {
        Row: {
          created_at: string
          id: string
          station_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          station_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          station_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "station_assignments_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
        ]
      }
      stations: {
        Row: {
          country_id: string | null
          created_at: string
          depot_id: string | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          location: string
          name: string
          perequation_locality: string | null
          status: string
          tenant_id: string | null
          updated_at: string
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          depot_id?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location: string
          name: string
          perequation_locality?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Update: {
          country_id?: string | null
          created_at?: string
          depot_id?: string | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location?: string
          name?: string
          perequation_locality?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stations_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stations_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stations_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "perequation_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          country_id: string | null
          created_at: string
          depot_id: string | null
          id: string
          location_type: string
          movement_date: string
          movement_type: string
          physical_level: number | null
          product_id: string
          quantity: number
          reason: string | null
          reference: string | null
          requested_by: string | null
          requested_by_name: string | null
          source_id: string | null
          source_kind: string | null
          station_id: string | null
          status: string
          tank_id: string | null
          tenant_id: string | null
          theoretical_at_count: number | null
          transfer_id: string | null
          validated_at: string | null
          validated_by: string | null
          validation_note: string | null
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          depot_id?: string | null
          id?: string
          location_type: string
          movement_date?: string
          movement_type: string
          physical_level?: number | null
          product_id: string
          quantity: number
          reason?: string | null
          reference?: string | null
          requested_by?: string | null
          requested_by_name?: string | null
          source_id?: string | null
          source_kind?: string | null
          station_id?: string | null
          status?: string
          tank_id?: string | null
          tenant_id?: string | null
          theoretical_at_count?: number | null
          transfer_id?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validation_note?: string | null
        }
        Update: {
          country_id?: string | null
          created_at?: string
          depot_id?: string | null
          id?: string
          location_type?: string
          movement_date?: string
          movement_type?: string
          physical_level?: number | null
          product_id?: string
          quantity?: number
          reason?: string | null
          reference?: string | null
          requested_by?: string | null
          requested_by_name?: string | null
          source_id?: string | null
          source_kind?: string | null
          station_id?: string | null
          status?: string
          tank_id?: string | null
          tenant_id?: string | null
          theoretical_at_count?: number | null
          transfer_id?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validation_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          contact_name: string | null
          country_id: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          product_type: string | null
          tax_id: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          country_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          product_type?: string | null
          tax_id?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          country_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          product_type?: string | null
          tax_id?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suppliers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      supplies: {
        Row: {
          country_id: string | null
          created_at: string
          id: string
          notes: string | null
          order_id: string
          product_type: string
          quantity_received: number
          reception_date: string
          station_id: string
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_id: string
          product_type?: string
          quantity_received?: number
          reception_date?: string
          station_id: string
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          order_id?: string
          product_type?: string
          quantity_received?: number
          reception_date?: string
          station_id?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplies_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplies_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplies_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_request_events: {
        Row: {
          action: string
          author_id: string | null
          author_name: string | null
          country_id: string
          created_at: string
          data: Json | null
          from_status: string | null
          id: string
          reason: string | null
          request_id: string
          tenant_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          author_id?: string | null
          author_name?: string | null
          country_id: string
          created_at?: string
          data?: Json | null
          from_status?: string | null
          id?: string
          reason?: string | null
          request_id: string
          tenant_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          author_id?: string | null
          author_name?: string | null
          country_id?: string
          created_at?: string
          data?: Json | null
          from_status?: string | null
          id?: string
          reason?: string | null
          request_id?: string
          tenant_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supply_request_events_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "supply_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_request_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      supply_requests: {
        Row: {
          bl_number: string | null
          country_id: string
          created_at: string
          created_by: string | null
          delivered_at: string | null
          delivery_variance: number | null
          departed_at: string | null
          depot_id: string | null
          driver_name: string | null
          gauge_after: number | null
          gauge_before: number | null
          id: string
          last_reason: string | null
          loaded_at: string | null
          need_reason: string | null
          needed_date: string | null
          observations: string | null
          order_number: string | null
          product_id: string
          qty_approved: number | null
          qty_delivered: number | null
          qty_loaded: number | null
          qty_received: number | null
          qty_requested: number
          received_at: string | null
          reference: string | null
          seals: string | null
          seals_intact: boolean | null
          station_id: string
          status: string
          stock_movement_id: string | null
          supplier_id: string | null
          tank_id: string | null
          tenant_id: string
          transport_variance: number | null
          truck_id: string | null
          updated_at: string
          vehicle_id: string | null
          vehicle_registration: string | null
        }
        ComputedFields: never
        Insert: {
          bl_number?: string | null
          country_id: string
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          delivery_variance?: number | null
          departed_at?: string | null
          depot_id?: string | null
          driver_name?: string | null
          gauge_after?: number | null
          gauge_before?: number | null
          id?: string
          last_reason?: string | null
          loaded_at?: string | null
          need_reason?: string | null
          needed_date?: string | null
          observations?: string | null
          order_number?: string | null
          product_id: string
          qty_approved?: number | null
          qty_delivered?: number | null
          qty_loaded?: number | null
          qty_received?: number | null
          qty_requested: number
          received_at?: string | null
          reference?: string | null
          seals?: string | null
          seals_intact?: boolean | null
          station_id: string
          status?: string
          stock_movement_id?: string | null
          supplier_id?: string | null
          tank_id?: string | null
          tenant_id: string
          transport_variance?: number | null
          truck_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
          vehicle_registration?: string | null
        }
        Update: {
          bl_number?: string | null
          country_id?: string
          created_at?: string
          created_by?: string | null
          delivered_at?: string | null
          delivery_variance?: number | null
          departed_at?: string | null
          depot_id?: string | null
          driver_name?: string | null
          gauge_after?: number | null
          gauge_before?: number | null
          id?: string
          last_reason?: string | null
          loaded_at?: string | null
          need_reason?: string | null
          needed_date?: string | null
          observations?: string | null
          order_number?: string | null
          product_id?: string
          qty_approved?: number | null
          qty_delivered?: number | null
          qty_loaded?: number | null
          qty_received?: number | null
          qty_requested?: number
          received_at?: string | null
          reference?: string | null
          seals?: string | null
          seals_intact?: boolean | null
          station_id?: string
          status?: string
          stock_movement_id?: string | null
          supplier_id?: string | null
          tank_id?: string | null
          tenant_id?: string
          transport_variance?: number | null
          truck_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
          vehicle_registration?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supply_requests_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_truck_id_fkey"
            columns: ["truck_id"]
            isOneToOne: false
            referencedRelation: "trucks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supply_requests_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "logistics_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_notifications: {
        Row: {
          audience: string
          created_at: string
          event: string
          id: string
          payload: NonNullable<Json>
          sent_at: string | null
          status: string
          tenant_id: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          audience: string
          created_at?: string
          event: string
          id?: string
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          tenant_id: string
          ticket_id: string
        }
        Update: {
          audience?: string
          created_at?: string
          event?: string
          id?: string
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          tenant_id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_notifications_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_events: {
        Row: {
          attachments: NonNullable<Json>
          author_id: string | null
          author_name: string | null
          created_at: string
          event_type: string
          from_status: string | null
          id: string
          is_lumatek: boolean
          message: string | null
          tenant_id: string
          ticket_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          author_id?: string | null
          author_name?: string | null
          created_at?: string
          event_type: string
          from_status?: string | null
          id?: string
          is_lumatek?: boolean
          message?: string | null
          tenant_id: string
          ticket_id: string
          to_status?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          author_id?: string | null
          author_name?: string | null
          created_at?: string
          event_type?: string
          from_status?: string | null
          id?: string
          is_lumatek?: boolean
          message?: string | null
          tenant_id?: string
          ticket_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_events_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          assigned_to_name: string | null
          attachments: NonNullable<Json>
          category: string
          closed_at: string | null
          country_id: string | null
          created_at: string
          created_by: string
          created_by_name: string | null
          description: string
          first_response_at: string | null
          id: string
          module_key: string | null
          priority: string
          resolved_at: string | null
          sla_due_at: string | null
          sla_hours: number
          station_id: string | null
          status: string
          subject: string
          tenant_id: string
          ticket_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          assigned_to_name?: string | null
          attachments?: NonNullable<Json>
          category: string
          closed_at?: string | null
          country_id?: string | null
          created_at?: string
          created_by?: string
          created_by_name?: string | null
          description?: string
          first_response_at?: string | null
          id?: string
          module_key?: string | null
          priority?: string
          resolved_at?: string | null
          sla_due_at?: string | null
          sla_hours?: number
          station_id?: string | null
          status?: string
          subject: string
          tenant_id: string
          ticket_number?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          assigned_to_name?: string | null
          attachments?: NonNullable<Json>
          category?: string
          closed_at?: string | null
          country_id?: string | null
          created_at?: string
          created_by?: string
          created_by_name?: string | null
          description?: string
          first_response_at?: string | null
          id?: string
          module_key?: string | null
          priority?: string
          resolved_at?: string | null
          sla_due_at?: string | null
          sla_hours?: number
          station_id?: string | null
          status?: string
          subject?: string
          tenant_id?: string
          ticket_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tanks: {
        Row: {
          capacity_liters: number
          country_id: string | null
          created_at: string
          critical_threshold: number | null
          equipment_type_id: string | null
          id: string
          min_threshold: number | null
          name: string
          notes: string | null
          product_id: string | null
          product_type: string
          station_id: string
          status: string
          tenant_id: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity_liters?: number
          country_id?: string | null
          created_at?: string
          critical_threshold?: number | null
          equipment_type_id?: string | null
          id?: string
          min_threshold?: number | null
          name: string
          notes?: string | null
          product_id?: string | null
          product_type: string
          station_id: string
          status?: string
          tenant_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          capacity_liters?: number
          country_id?: string | null
          created_at?: string
          critical_threshold?: number | null
          equipment_type_id?: string | null
          id?: string
          min_threshold?: number | null
          name?: string
          notes?: string | null
          product_id?: string | null
          product_type?: string
          station_id?: string
          status?: string
          tenant_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tanks_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanks_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanks_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanks_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units_of_measure"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_branding: {
        Row: {
          accent_color: string
          address: string | null
          app_description: string | null
          app_title: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          display_name: string
          favicon_url: string | null
          footer_note: string | null
          id: string
          legal_name: string | null
          logo_url: string | null
          primary_color: string
          tax_id: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          address?: string | null
          app_description?: string | null
          app_title?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          display_name: string
          favicon_url?: string | null
          footer_note?: string | null
          id?: string
          legal_name?: string | null
          logo_url?: string | null
          primary_color?: string
          tax_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          accent_color?: string
          address?: string | null
          app_description?: string | null
          app_title?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          display_name?: string
          favicon_url?: string | null
          footer_note?: string | null
          id?: string
          legal_name?: string | null
          logo_url?: string | null
          primary_color?: string
          tax_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_branding_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_countries: {
        Row: {
          address: string | null
          bank_details: string | null
          configuration: NonNullable<Json>
          country_id: string
          created_at: string
          currency: string | null
          email: string | null
          id: string
          is_active: boolean
          is_default: boolean
          language: string | null
          legal_name: string | null
          phone: string | null
          status: string
          tax_id: string | null
          tenant_id: string
          timezone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bank_details?: string | null
          configuration?: NonNullable<Json>
          country_id: string
          created_at?: string
          currency?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          language?: string | null
          legal_name?: string | null
          phone?: string | null
          status?: string
          tax_id?: string | null
          tenant_id: string
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          bank_details?: string | null
          configuration?: NonNullable<Json>
          country_id?: string
          created_at?: string
          currency?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          language?: string | null
          legal_name?: string | null
          phone?: string | null
          status?: string
          tax_id?: string | null
          tenant_id?: string
          timezone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_countries_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_countries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenant_modules: {
        Row: {
          allowed_roles: Database["public"]["Enums"]["app_role"][]
          created_at: string
          id: string
          is_enabled: boolean
          module_key: string
          position: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          created_at?: string
          id?: string
          is_enabled?: boolean
          module_key: string
          position?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          allowed_roles?: Database["public"]["Enums"]["app_role"][]
          created_at?: string
          id?: string
          is_enabled?: boolean
          module_key?: string
          position?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_modules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          address: string | null
          app_description: string | null
          app_title: string | null
          bank_details: string | null
          code: string
          created_at: string
          default_currency: string
          default_language: string
          email: string | null
          favicon_url: string | null
          footer_note: string | null
          id: string
          legal_name: string | null
          logo_url: string | null
          name: string
          phone: string | null
          plan: string
          powered_by_label: string
          primary_color: string
          secondary_color: string
          show_powered_by: boolean
          slug: string
          status: string
          tax_id: string | null
          trade_name: string
          trial_ends_at: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          app_description?: string | null
          app_title?: string | null
          bank_details?: string | null
          code: string
          created_at?: string
          default_currency?: string
          default_language?: string
          email?: string | null
          favicon_url?: string | null
          footer_note?: string | null
          id?: string
          legal_name?: string | null
          logo_url?: string | null
          name: string
          phone?: string | null
          plan?: string
          powered_by_label?: string
          primary_color?: string
          secondary_color?: string
          show_powered_by?: boolean
          slug: string
          status?: string
          tax_id?: string | null
          trade_name: string
          trial_ends_at?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          app_description?: string | null
          app_title?: string | null
          bank_details?: string | null
          code?: string
          created_at?: string
          default_currency?: string
          default_language?: string
          email?: string | null
          favicon_url?: string | null
          footer_note?: string | null
          id?: string
          legal_name?: string | null
          logo_url?: string | null
          name?: string
          phone?: string | null
          plan?: string
          powered_by_label?: string
          primary_color?: string
          secondary_color?: string
          show_powered_by?: boolean
          slug?: string
          status?: string
          tax_id?: string | null
          trade_name?: string
          trial_ends_at?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      trucks: {
        Row: {
          compartment_count: number
          compartments: NonNullable<Json>
          country_id: string | null
          created_at: string
          driver_name: string
          id: string
          nominal_capacity: number
          notes: string | null
          registration: string
          tenant_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          compartment_count?: number
          compartments?: NonNullable<Json>
          country_id?: string | null
          created_at?: string
          driver_name: string
          id?: string
          nominal_capacity?: number
          notes?: string | null
          registration: string
          tenant_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          compartment_count?: number
          compartments?: NonNullable<Json>
          country_id?: string | null
          created_at?: string
          driver_name?: string
          id?: string
          nominal_capacity?: number
          notes?: string | null
          registration?: string
          tenant_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trucks_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trucks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      units_of_measure: {
        Row: {
          code: string
          created_at: string
          factor_to_base: number
          id: string
          kind: string
          name: string
          status: string
          tenant_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          factor_to_base?: number
          id?: string
          kind?: string
          name: string
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          factor_to_base?: number
          id?: string
          kind?: string
          name?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "units_of_measure_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_country_access: {
        Row: {
          country_id: string
          created_at: string
          id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_id: string
          created_at?: string
          id?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          country_id?: string
          created_at?: string
          id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_country_access_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_country_access_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_role_assignments: {
        Row: {
          created_at: string
          id: string
          role_id: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_role_assignments_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_role_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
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
      user_tenant_memberships: {
        Row: {
          country_ids: string[]
          created_at: string
          created_by: string | null
          default_country_id: string | null
          id: string
          is_home: boolean
          role_id: string | null
          station_ids: string[]
          tenant_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_ids?: string[]
          created_at?: string
          created_by?: string | null
          default_country_id?: string | null
          id?: string
          is_home?: boolean
          role_id?: string | null
          station_ids?: string[]
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          country_ids?: string[]
          created_at?: string
          created_by?: string | null
          default_country_id?: string | null
          id?: string
          is_home?: boolean
          role_id?: string | null
          station_ids?: string[]
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_tenant_memberships_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_tenant_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_allowed_hosts: {
        Row: {
          created_at: string
          host: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          host: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          host?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_allowed_hosts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          attempts: number
          country_id: string | null
          created_at: string
          delivered_at: string | null
          endpoint_id: string
          event: string
          id: string
          last_error: string | null
          next_attempt_at: string
          payload: NonNullable<Json>
          response_code: number | null
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          country_id?: string | null
          created_at?: string
          delivered_at?: string | null
          endpoint_id: string
          event: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          payload: NonNullable<Json>
          response_code?: number | null
          status?: string
          tenant_id: string
        }
        Update: {
          attempts?: number
          country_id?: string | null
          created_at?: string
          delivered_at?: string | null
          endpoint_id?: string
          event?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          response_code?: number | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_endpoint_id_fkey"
            columns: ["endpoint_id"]
            isOneToOne: false
            referencedRelation: "webhook_endpoints"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_endpoints: {
        Row: {
          allowed_countries: string[]
          created_at: string
          created_by: string | null
          events: string[]
          id: string
          name: string
          secret: string
          status: string
          tenant_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          allowed_countries?: string[]
          created_at?: string
          created_by?: string | null
          events?: string[]
          id?: string
          name: string
          secret: string
          status?: string
          tenant_id: string
          url: string
        }
        Update: {
          allowed_countries?: string[]
          created_at?: string
          created_by?: string | null
          events?: string[]
          id?: string
          name?: string
          secret?: string
          status?: string
          tenant_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_endpoints_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_definitions: {
        Row: {
          country_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          max_amount: number | null
          max_volume: number | null
          min_amount: number | null
          min_volume: number | null
          module: string
          name: string
          operation_type: string
          requester_role_code: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          max_amount?: number | null
          max_volume?: number | null
          min_amount?: number | null
          min_volume?: number | null
          module: string
          name: string
          operation_type: string
          requester_role_code?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          max_amount?: number | null
          max_volume?: number | null
          min_amount?: number | null
          min_volume?: number | null
          module?: string
          name?: string
          operation_type?: string
          requester_role_code?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_definitions_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_definitions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_delegations: {
        Row: {
          country_id: string | null
          created_at: string
          delegate_id: string
          delegator_id: string
          ends_at: string
          id: string
          module: string | null
          reason: string
          revoked_at: string | null
          starts_at: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          country_id?: string | null
          created_at?: string
          delegate_id: string
          delegator_id: string
          ends_at: string
          id?: string
          module?: string | null
          reason: string
          revoked_at?: string | null
          starts_at: string
          tenant_id: string
        }
        Update: {
          country_id?: string | null
          created_at?: string
          delegate_id?: string
          delegator_id?: string
          ends_at?: string
          id?: string
          module?: string | null
          reason?: string
          revoked_at?: string | null
          starts_at?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_delegations_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_delegations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_events: {
        Row: {
          action: string
          actor_id: string
          comment: string | null
          country_id: string
          created_at: string
          from_status: string | null
          id: string
          on_behalf_of: string | null
          request_id: string
          step_order: number | null
          tenant_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          comment?: string | null
          country_id: string
          created_at?: string
          from_status?: string | null
          id?: string
          on_behalf_of?: string | null
          request_id: string
          step_order?: number | null
          tenant_id: string
          to_status?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          comment?: string | null
          country_id?: string
          created_at?: string
          from_status?: string | null
          id?: string
          on_behalf_of?: string | null
          request_id?: string
          step_order?: number | null
          tenant_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workflow_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "workflow_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_requests: {
        Row: {
          amount: number | null
          country_id: string
          created_at: string
          current_role_code: string | null
          current_step: number
          decided_at: string | null
          definition_id: string | null
          description: string | null
          entity_id: string | null
          entity_type: string | null
          executed_at: string | null
          execution_result: Json | null
          id: string
          module: string
          operation_type: string
          payload: NonNullable<Json>
          reference: string
          requested_by: string
          status: string
          step_due_at: string | null
          steps: NonNullable<Json>
          submitted_at: string | null
          tenant_id: string
          title: string
          updated_at: string
          volume: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          country_id: string
          created_at?: string
          current_role_code?: string | null
          current_step?: number
          decided_at?: string | null
          definition_id?: string | null
          description?: string | null
          entity_id?: string | null
          entity_type?: string | null
          executed_at?: string | null
          execution_result?: Json | null
          id?: string
          module: string
          operation_type: string
          payload?: NonNullable<Json>
          reference?: string
          requested_by?: string
          status?: string
          step_due_at?: string | null
          steps?: NonNullable<Json>
          submitted_at?: string | null
          tenant_id: string
          title: string
          updated_at?: string
          volume?: number | null
        }
        Update: {
          amount?: number | null
          country_id?: string
          created_at?: string
          current_role_code?: string | null
          current_step?: number
          decided_at?: string | null
          definition_id?: string | null
          description?: string | null
          entity_id?: string | null
          entity_type?: string | null
          executed_at?: string | null
          execution_result?: Json | null
          id?: string
          module?: string
          operation_type?: string
          payload?: NonNullable<Json>
          reference?: string
          requested_by?: string
          status?: string
          step_due_at?: string | null
          steps?: NonNullable<Json>
          submitted_at?: string | null
          tenant_id?: string
          title?: string
          updated_at?: string
          volume?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "workflow_requests_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_requests_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_steps: {
        Row: {
          definition_id: string
          escalation_role_code: string | null
          id: string
          label: string
          role_code: string
          sla_hours: number | null
          step_order: number
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          definition_id: string
          escalation_role_code?: string | null
          id?: string
          label: string
          role_code: string
          sla_hours?: number | null
          step_order: number
          tenant_id: string
        }
        Update: {
          definition_id?: string
          escalation_role_code?: string | null
          id?: string
          label?: string
          role_code?: string
          sla_hours?: number | null
          step_order?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_steps_definition_id_fkey"
            columns: ["definition_id"]
            isOneToOne: false
            referencedRelation: "workflow_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_steps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      logistics_alerts: {
        Row: {
          country_id: string | null
          due_at: string | null
          entity_id: string | null
          kind: string | null
          label: string | null
          severity: string | null
          tenant_id: string | null
          trip_id: string | null
          value: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      stock_inventory_variances: {
        Row: {
          country_id: string | null
          created_at: string | null
          depot_id: string | null
          id: string | null
          location_type: string | null
          movement_date: string | null
          movement_type: string | null
          physical_level: number | null
          product_id: string | null
          quantity: number | null
          reason: string | null
          reference: string | null
          requested_by: string | null
          requested_by_name: string | null
          station_id: string | null
          status: string | null
          tank_id: string | null
          tenant_id: string | null
          theoretical_at_count: number | null
          transfer_id: string | null
          validated_at: string | null
          validated_by: string | null
          validation_note: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_movements_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_levels: {
        Row: {
          alert_level: string | null
          capacity: number | null
          counted_at: string | null
          country_id: string | null
          critical_threshold: number | null
          depot_id: string | null
          entries: number | null
          exits: number | null
          initial_qty: number | null
          location_type: string | null
          min_threshold: number | null
          physical: number | null
          product_id: string | null
          sales: number | null
          station_id: string | null
          tank_id: string | null
          tenant_id: string | null
          theoretical: number | null
          variance: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_movements_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_depot_id_fkey"
            columns: ["depot_id"]
            isOneToOne: false
            referencedRelation: "depots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "petroleum_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_station_id_fkey"
            columns: ["station_id"]
            isOneToOne: false
            referencedRelation: "stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tank_destocking_daily: {
        Row: {
          entry_date: string | null
          product_type: string | null
          station_id: string | null
          tank_id: string | null
          total_liters: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pump_index_entries_tank_id_fkey"
            columns: ["tank_id"]
            isOneToOne: false
            referencedRelation: "tanks"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      account_closing_action: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      account_closing_compute: {
        Args: {
          _from: string
          _pending: boolean
          _pg: number
          _ps: number
          _station: string
          _to: string
        }
        Returns: Json
      }
      account_closing_prices: {
        Args: {
          _country: string
          _date: string
          _gasoil: number
          _super: number
          _tenant: string
        }
        Returns: Json
      }
      api_key_create: {
        Args: {
          _countries: string[]
          _expires: string
          _integration: string
          _name: string
          _rate: number
          _rotated_from?: string
          _scopes: string[]
          _tenant: string
        }
        Returns: Json
      }
      api_key_revoke: {
        Args: { _id: string; _reason: string }
        Returns: undefined
      }
      api_key_rotate: {
        Args: { _grace_hours?: number; _id: string }
        Returns: Json
      }
      audit_business_event: {
        Args: {
          _action: string
          _country_id: string
          _details: Json
          _device?: string
          _entity_id: string
          _entity_type: string
          _module: string
        }
        Returns: undefined
      }
      audit_request_meta: {
        Args: Record<PropertyKey, never>
        Returns: Record<string, unknown>
      }
      b2b_action: {
        Args: {
          _action: string
          _client: string
          _country: string
          _data?: Json
          _tenant: string
        }
        Returns: Json
      }
      b2b_check_credit: {
        Args: {
          _client: string
          _country: string
          _delta: number
          _tenant: string
        }
        Returns: undefined
      }
      b2b_customer_order_action: {
        Args: {
          _action: string
          _country: string
          _data: Json
          _tenant: string
        }
        Returns: string
      }
      b2b_customer_order_overview: {
        Args: { _country: string; _tenant: string }
        Returns: Json
      }
      b2b_portal_action: {
        Args: { _action: string; _data?: Json }
        Returns: Json
      }
      b2b_portal_client_active: { Args: { _client: string }; Returns: boolean }
      b2b_portal_delivery_notes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      b2b_portal_me: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          can_manage: boolean
          client_id: string
          country_id: string
          created_at: string
          created_by: string | null
          email: string
          full_name: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "b2b_portal_users"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      b2b_portal_overview: { Args: { _since?: string }; Returns: Json }
      b2b_portal_staff_action: {
        Args: { _action: string; _data: Json }
        Returns: Json
      }
      b2b_portal_staff_guard: {
        Args: { _client: string }
        Returns: {
          address: string | null
          contact_name: string | null
          country_id: string | null
          created_at: string
          email: string | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          parent_client_id: string | null
          perequation_locality: string | null
          phone: string | null
          tax_id: string | null
          tenant_id: string | null
          updated_at: string
          user_id: string
          zone_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "clients"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      b2b_site_deliveries: {
        Args: { _country: string; _tenant: string }
        Returns: Json
      }
      b2b_site_net_price: {
        Args: { _discount: number; _official: number }
        Returns: number
      }
      b2b_sync_site_deliveries: {
        Args: { _client: string; _country: string; _tenant: string }
        Returns: number
      }
      can_access_tenant: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_tenant_country: {
        Args: { _country_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_tenant_country_impl: {
        Args: { _country_id: string; _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_access_tenant_impl: {
        Args: { _tenant_id: string; _user_id: string }
        Returns: boolean
      }
      can_read_index_entries: { Args: { _uid: string }; Returns: boolean }
      can_write_module: {
        Args: { _module: string; _user_id: string }
        Returns: boolean
      }
      can_write_station: {
        Args: { _station_id: string; _user_id: string }
        Returns: boolean
      }
      closure_recompute: { Args: { _id: string }; Returns: undefined }
      closure_transition: {
        Args: { _action: string; _id: string; _reason?: string }
        Returns: string
      }
      create_stock_transfer: {
        Args: {
          _from_id: string
          _from_tank: string
          _from_type: string
          _product_id: string
          _quantity: number
          _reason: string
          _reference?: string
          _to_id: string
          _to_tank: string
          _to_type: string
        }
        Returns: string
      }
      customer_proforma_action: {
        Args: {
          _action: string
          _country: string
          _data: Json
          _tenant: string
        }
        Returns: string
      }
      customer_proforma_clients: {
        Args: { _country: string; _tenant: string }
        Returns: Json
      }
      customer_proforma_tax: {
        Args: { _elements: Json; _keywords: string[]; _product: string }
        Returns: number
      }
      delete_fiscal_year: {
        Args: { _id: string; _reason: string }
        Returns: undefined
      }
      depot_lifting_correct_compartments: {
        Args: { _id: string; _lines: Json; _manual_bl: string; _reason: string }
        Returns: string
      }
      depot_lifting_director_sign: {
        Args: { _id: string; _png: string }
        Returns: string
      }
      depot_po_edit: { Args: { _action: string; _data: Json }; Returns: string }
      depot_stock_sync_internal: {
        Args: { _id: string; _kind: string }
        Returns: undefined
      }
      depot_supply_action: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      edge_rate_limit_hit: {
        Args: { _bucket: string; _limit: number }
        Returns: boolean
      }
      fiscal_assert_writable_internal: {
        Args: {
          _country: string
          _date: string
          _decision?: boolean
          _tenant: string
        }
        Returns: undefined
      }
      fiscal_year_action: {
        Args: {
          _action: string
          _checklist?: Json
          _country: string
          _id: string
          _reason?: string
          _tenant: string
        }
        Returns: Json
      }
      fiscal_year_checklist: {
        Args: { _country: string; _id: string; _tenant: string }
        Returns: Json
      }
      fiscal_year_counts_internal: {
        Args: { _country: string; _tenant: string; _year: number }
        Returns: Json
      }
      fiscal_year_dossier: {
        Args: { _country: string; _id: string; _tenant: string }
        Returns: Json
      }
      fiscal_year_dossier_internal: {
        Args: { _country: string; _tenant: string; _year: number }
        Returns: Json
      }
      fiscal_year_ready_internal: {
        Args: { _checklist: Json; _summary: Json }
        Returns: undefined
      }
      fiscal_year_statuses: {
        Args: { _country: string; _tenant: string }
        Returns: {
          status: string
          year: number
        }[]
      }
      fraud_alert_action: {
        Args: { _action: string; _comment: string; _id: string }
        Returns: string
      }
      fraud_rule_defaults: {
        Args: Record<PropertyKey, never>
        Returns: {
          description: string
          is_enabled: boolean
          label: string
          rule_code: string
          severity: string
          threshold: number
          unit: string
          window_days: number
        }[]
      }
      fuel_card_action: {
        Args: {
          _account?: string
          _action: string
          _card?: string
          _country: string
          _data?: Json
          _tenant: string
        }
        Returns: Json
      }
      get_user_permissions: {
        Args: { _user_id: string }
        Returns: {
          code: string
        }[]
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_user_tenant: { Args: { _user_id: string }; Returns: string }
      get_user_tenant_impl: { Args: { _user_id: string }; Returns: string }
      has_permission: {
        Args: { _permission_code: string; _user_id: string }
        Returns: boolean
      }
      has_permission_impl: {
        Args: { _permission_code: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role_impl: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hse_action: {
        Args: {
          _action: string
          _comment?: string
          _data?: Json
          _entity: string
          _id: string
        }
        Returns: string
      }
      hse_nc_max_days: { Args: { _severity: string }; Returns: number }
      index_entry_sales_value: {
        Args: {
          _country: string
          _date: string
          _entry_id: string
          _tenant: string
        }
        Returns: number
      }
      initialize_tank_opening: {
        Args: { _entry_id: string; _tank_id: string }
        Returns: number
      }
      integration_action: {
        Args: { _action: string; _data: Json; _id: string }
        Returns: Json
      }
      integration_base_host: { Args: { _config: Json }; Returns: string }
      integration_can_manage: {
        Args: { _country: string; _tenant: string }
        Returns: boolean
      }
      integration_routes: { Args: { _config: Json }; Returns: Json }
      is_module_enabled: {
        Args: { _country_id: string; _module_key: string; _tenant_id: string }
        Returns: boolean
      }
      is_module_enabled_impl: {
        Args: { _country_id: string; _module_key: string; _tenant_id: string }
        Returns: boolean
      }
      is_platform_admin: { Args: { _user_id: string }; Returns: boolean }
      is_platform_admin_impl: { Args: { _user_id: string }; Returns: boolean }
      license_effective_status: {
        Args: { _expiration: string; _grace: number; _status: string }
        Returns: string
      }
      log_audit_event: {
        Args: {
          _action: string
          _country_id?: string
          _details?: Json
          _device?: string
          _entity_id?: string
          _entity_type?: string
          _module: string
        }
        Returns: undefined
      }
      login_branding: {
        Args: { _tenant_id: string }
        Returns: {
          logo_url: string
          name: string
        }[]
      }
      login_branding_by_slug: {
        Args: { _slug: string }
        Returns: {
          id: string
          logo_url: string
          name: string
        }[]
      }
      logistics_bl_action: {
        Args: { _action: string; _data?: Json; _id: string }
        Returns: Json
      }
      logistics_bl_generate_internal: {
        Args: { _trip: string }
        Returns: number
      }
      logistics_bl_overview: {
        Args: { _country?: string; _offset?: number; _tenant?: string }
        Returns: Json
      }
      logistics_bl_received: { Args: { _note: string }; Returns: Json }
      logistics_compartment_remove: {
        Args: { _id: string }
        Returns: undefined
      }
      logistics_confirm_site: {
        Args: { _lines: Json; _note?: string; _trip: string }
        Returns: number
      }
      logistics_discharge: {
        Args: {
          _after: number
          _before: number
          _date?: string
          _load: string
          _note?: string
          _tank: string
        }
        Returns: string
      }
      logistics_discharge_reverse: {
        Args: { _id: string; _reason: string }
        Returns: string
      }
      logistics_driver_availability: {
        Args: { _country: string; _tenant: string }
        Returns: {
          available: boolean
          driver_id: string
          full_name: string
          reasons: string[]
        }[]
      }
      logistics_set_loads: {
        Args: { _lines: Json; _mode: string; _trip: string }
        Returns: number
      }
      logistics_sign_cmr: {
        Args: {
          _decision: string
          _name: string
          _png: string
          _reserves: string
          _role: string
          _site_key: string
          _trip: string
        }
        Returns: Json
      }
      logistics_site_delivery_reverse: {
        Args: { _client: string; _reason: string; _trip: string }
        Returns: number
      }
      logistics_trip_action: {
        Args: { _action: string; _data?: Json; _id: string; _reason?: string }
        Returns: string
      }
      logistics_variance_action: {
        Args: { _action: string; _data?: Json; _reason: string; _trip: string }
        Returns: number
      }
      logistics_vehicle_availability: {
        Args: { _country: string; _tenant: string }
        Returns: {
          available: boolean
          capacity: number
          kind: string
          reasons: string[]
          registration: string
          vehicle_id: string
        }[]
      }
      my_workspaces: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          is_current: boolean
          is_home: boolean
          name: string
          tenant_id: string
          trade_name: string
        }[]
      }
      perequation_build_tier_zones: {
        Args: {
          _country: string
          _effective: string
          _tenant: string
          _user: string
        }
        Returns: number
      }
      perequation_claim_action: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      perequation_import_grid: {
        Args: {
          _country: string
          _effective: string
          _grid: Json
          _stations: Json
          _tenant: string
        }
        Returns: Json
      }
      perequation_resync: {
        Args: { _country: string; _tenant: string }
        Returns: number
      }
      perequation_set_station_zone: {
        Args: { _station: string; _zone: string }
        Returns: undefined
      }
      perequation_sync_discharge: {
        Args: { _discharge: string }
        Returns: undefined
      }
      perequation_togo_bordereau: {
        Args: { _country: string; _from: string; _tenant: string; _to: string }
        Returns: Json
      }
      push_claim: {
        Args: { _limit?: number }
        Returns: {
          attempts: number
          claimed_at: string | null
          created_at: string
          delivered_devices: string[]
          entity_id: string
          id: string
          kind: string
          last_error: string | null
          payload: NonNullable<Json>
          recipients: string[]
          sent_at: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "push_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      push_enqueue: {
        Args: {
          _entity: string
          _kind: string
          _payload: Json
          _recipients: string[]
        }
        Returns: undefined
      }
      rbac_assign_role: {
        Args: { _role?: string; _user: string }
        Returns: undefined
      }
      rbac_legacy_role: {
        Args: { _role: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      rbac_require_permission: { Args: { _code: string }; Returns: undefined }
      rbac_role_action: {
        Args: {
          _action: string
          _description?: string
          _name?: string
          _role?: string
          _tenant: string
        }
        Returns: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          name: string
          position: number
          tenant_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "roles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rbac_save_role_permissions: {
        Args: { _permission_ids: string[]; _role: string }
        Returns: undefined
      }
      rbac_save_user_access: {
        Args: {
          _countries: string[]
          _role: string
          _stations: string[]
          _user: string
        }
        Returns: undefined
      }
      recon_classify: {
        Args: {
          _amt: number
          _pct: number
          _t: Omit<
            Database["public"]["Tables"]["reconciliation_tolerances"]["Row"],
            Database["public"]["Tables"]["reconciliation_tolerances"]["ComputedFields"]
          >
        }
        Returns: string
      }
      reconcile_station_day: {
        Args: { _date: string; _station: string }
        Returns: string
      }
      reconciliation_action: {
        Args: { _action: string; _comment: string; _id: string }
        Returns: string
      }
      reconciliation_gauge_variance: {
        Args: { _date: string; _product: string; _station: string }
        Returns: number
      }
      refresh_pending_tank_readings: {
        Args: { _at: string; _tank: string }
        Returns: number
      }
      register_push_device: {
        Args: { _lang?: string; _platform: string; _token: string }
        Returns: undefined
      }
      reject_index_entry: {
        Args: { _id: string; _reason: string }
        Returns: string
      }
      reopen_index_day: {
        Args: { _id: string; _reason: string }
        Returns: Json
      }
      run_fraud_scan: {
        Args: { _country: string; _from: string; _tenant: string; _to: string }
        Returns: number
      }
      seed_payment_methods: {
        Args: { _country: string; _tenant: string }
        Returns: undefined
      }
      set_country_identity: {
        Args: { _country: string; _data: Json; _tenant: string }
        Returns: undefined
      }
      shares_tenant_with: {
        Args: { _other_user_id: string; _user_id: string }
        Returns: boolean
      }
      station_in_my_scope: { Args: { _station_id: string }; Returns: boolean }
      station_in_my_scope_impl: {
        Args: { _station_id: string }
        Returns: boolean
      }
      station_provision_prefix: { Args: { _station: string }; Returns: string }
      stock_balance_internal: {
        Args: {
          _location_id: string
          _location_type: string
          _product_id: string
          _tank_id: string
          _until?: string
        }
        Returns: number
      }
      stock_theoretical: {
        Args: {
          _location_id: string
          _location_type: string
          _product_id: string
          _tank_id: string
        }
        Returns: number
      }
      supply_reception_reverse: {
        Args: { _id: string; _reason: string }
        Returns: string
      }
      supply_transition: {
        Args: { _action: string; _data?: Json; _id: string; _reason?: string }
        Returns: string
      }
      tenant_license_limits: {
        Args: { _tenant_id: string }
        Returns: {
          license_id: string
          max_countries: number
          max_stations: number
          max_users: number
          plan_id: string
          status: string
        }[]
      }
      tenant_license_readable: {
        Args: { _tenant_id: string }
        Returns: boolean
      }
      tenant_license_state: { Args: { _tenant_id: string }; Returns: Json }
      tenant_member_names: {
        Args: { _tenant: string }
        Returns: {
          full_name: string
          is_active: boolean
          user_id: string
        }[]
      }
      tenant_write_allowed: { Args: { _tenant_id: string }; Returns: boolean }
      unregister_push_device: { Args: { _token: string }; Returns: undefined }
      user_workspaces: {
        Args: { _user: string }
        Returns: {
          country_ids: string[]
          country_names: string[]
          is_current: boolean
          is_home: boolean
          role_id: string
          role_name: string
          station_ids: string[]
          tenant_id: string
          tenant_name: string
        }[]
      }
      validate_index_entry: {
        Args: { _comment?: string; _id: string }
        Returns: Json
      }
      webhook_create: {
        Args: {
          _countries: string[]
          _events: string[]
          _name: string
          _tenant: string
          _url: string
        }
        Returns: Json
      }
      webhook_enqueue: {
        Args: {
          _country: string
          _event: string
          _payload: Json
          _tenant: string
        }
        Returns: number
      }
      webhook_set_status: {
        Args: { _id: string; _status: string }
        Returns: undefined
      }
      webhook_test: { Args: { _id: string }; Returns: undefined }
      workflow_acting_for: {
        Args: {
          _req: Omit<
            Database["public"]["Tables"]["workflow_requests"]["Row"],
            Database["public"]["Tables"]["workflow_requests"]["ComputedFields"]
          >
          _user: string
        }
        Returns: string
      }
      workflow_action: {
        Args: { _action: string; _comment: string; _id: string }
        Returns: string
      }
      workflow_auto_escalate: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      workflow_can_decide: { Args: { _id: string }; Returns: boolean }
      workflow_create_request: {
        Args: {
          _country: string
          _data: Json
          _module: string
          _operation: string
          _tenant: string
          _title: string
        }
        Returns: string
      }
      workflow_delegate: {
        Args: {
          _country: string
          _delegate: string
          _ends: string
          _module: string
          _reason: string
          _starts: string
          _tenant: string
        }
        Returns: string
      }
      workflow_guard_scope: {
        Args: { _country: string; _module: string; _tenant: string }
        Returns: undefined
      }
      workflow_license_module: { Args: { _module: string }; Returns: string }
      workflow_revoke_delegation: { Args: { _id: string }; Returns: undefined }
      workflow_save_definition: {
        Args: { _data: Json; _id: string; _steps: Json }
        Returns: string
      }
      workflow_user_has_role: {
        Args: {
          _country: string
          _role: string
          _tenant: string
          _user: string
        }
        Returns: boolean
      }
      workflow_validate_payload: {
        Args: {
          _amount: number
          _country: string
          _op: string
          _p: Json
          _tenant: string
          _volume: number
        }
        Returns: undefined
      }
      workspace_apply_internal: {
        Args: { _tenant: string; _user: string }
        Returns: undefined
      }
      workspace_attach_user: {
        Args: {
          _countries: string[]
          _role: string
          _stations?: string[]
          _tenant: string
          _user: string
        }
        Returns: undefined
      }
      workspace_detach_user: {
        Args: { _tenant: string; _user: string }
        Returns: undefined
      }
      workspace_snapshot_internal: {
        Args: { _user: string }
        Returns: undefined
      }
      workspace_switch: { Args: { _tenant: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "manager" | "operator"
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
      app_role: ["admin", "manager", "operator"],
    },
  },
} as const
