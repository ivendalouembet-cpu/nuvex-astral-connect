// Fichier généré automatiquement depuis le schéma Supabase (projet kgpyjvhhroeslehldwrf).
// Ne pas éditer à la main — régénérer via l'outil Supabase (generate_typescript_types).
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          meta: Json | null
          organization_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          meta?: Json | null
          organization_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          meta?: Json | null
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          created_at: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          organization_id: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          created_at: string
          currency: string
          data_mb: number | null
          description: string | null
          download_kbps: number | null
          duration_minutes: number | null
          id: string
          kind: Database["public"]["Enums"]["plan_kind"]
          max_concurrent_sessions: number
          max_devices: number
          name: string
          organization_id: string
          price_minor: number
          status: Database["public"]["Enums"]["plan_status"]
          updated_at: string
          upload_kbps: number | null
        }
        Insert: {
          created_at?: string
          currency?: string
          data_mb?: number | null
          description?: string | null
          download_kbps?: number | null
          duration_minutes?: number | null
          id?: string
          kind: Database["public"]["Enums"]["plan_kind"]
          max_concurrent_sessions?: number
          max_devices?: number
          name: string
          organization_id: string
          price_minor?: number
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
          upload_kbps?: number | null
        }
        Update: {
          created_at?: string
          currency?: string
          data_mb?: number | null
          description?: string | null
          download_kbps?: number | null
          duration_minutes?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["plan_kind"]
          max_concurrent_sessions?: number
          max_devices?: number
          name?: string
          organization_id?: string
          price_minor?: number
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
          upload_kbps?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "plans_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      voucher_batches: {
        Row: {
          code_length: number
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          organization_id: string
          plan_id: string
          prefix: string
          quantity: number
        }
        Insert: {
          code_length?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          organization_id: string
          plan_id: string
          prefix?: string
          quantity: number
        }
        Update: {
          code_length?: number
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          organization_id?: string
          plan_id?: string
          prefix?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "voucher_batches_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_batches_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      voucher_redemptions: {
        Row: {
          device_identifier: string | null
          id: string
          ip_address: unknown
          redeemed_at: string
          user_agent: string | null
          voucher_id: string
        }
        Insert: {
          device_identifier?: string | null
          id?: string
          ip_address?: unknown
          redeemed_at?: string
          user_agent?: string | null
          voucher_id: string
        }
        Update: {
          device_identifier?: string | null
          id?: string
          ip_address?: unknown
          redeemed_at?: string
          user_agent?: string | null
          voucher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voucher_redemptions_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      vouchers: {
        Row: {
          activated_at: string | null
          activation_deadline: string | null
          batch_id: string | null
          code: string
          created_at: string
          data_limit_mb: number | null
          data_used_mb: number
          device_limit: number
          expires_at: string | null
          first_connected_at: string | null
          id: string
          organization_id: string
          plan_id: string
          secret_hash: string
          session_limit: number
          sold_at: string | null
          status: Database["public"]["Enums"]["voucher_status"]
          time_limit_minutes: number | null
          time_used_minutes: number
        }
        Insert: {
          activated_at?: string | null
          activation_deadline?: string | null
          batch_id?: string | null
          code: string
          created_at?: string
          data_limit_mb?: number | null
          data_used_mb?: number
          device_limit?: number
          expires_at?: string | null
          first_connected_at?: string | null
          id?: string
          organization_id: string
          plan_id: string
          secret_hash: string
          session_limit?: number
          sold_at?: string | null
          status?: Database["public"]["Enums"]["voucher_status"]
          time_limit_minutes?: number | null
          time_used_minutes?: number
        }
        Update: {
          activated_at?: string | null
          activation_deadline?: string | null
          batch_id?: string | null
          code?: string
          created_at?: string
          data_limit_mb?: number | null
          data_used_mb?: number
          device_limit?: number
          expires_at?: string | null
          first_connected_at?: string | null
          id?: string
          organization_id?: string
          plan_id?: string
          secret_hash?: string
          session_limit?: number
          sold_at?: string | null
          status?: Database["public"]["Enums"]["voucher_status"]
          time_limit_minutes?: number | null
          time_used_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "vouchers_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "voucher_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vouchers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vouchers_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_org_role: {
        Args: {
          org_id: string
          roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      is_org_member: { Args: { org_id: string }; Returns: boolean }
    }
    Enums: {
      app_role:
        | "owner"
        | "admin"
        | "finance"
        | "sales_manager"
        | "reseller"
        | "agent"
        | "cashier"
        | "support"
        | "auditor"
      plan_kind: "time" | "data" | "combo" | "unlimited" | "promo"
      plan_status: "draft" | "active" | "archived"
      voucher_status:
        | "draft"
        | "available"
        | "reserved"
        | "sold"
        | "activated"
        | "in_use"
        | "suspended"
        | "expired"
        | "consumed"
        | "cancelled"
        | "refunded"
        | "blocked"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DefaultSchema = Database["public"]

export type Tables<T extends keyof DefaultSchema["Tables"]> = DefaultSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof DefaultSchema["Tables"]> = DefaultSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof DefaultSchema["Tables"]> = DefaultSchema["Tables"][T]["Update"]
export type Enums<T extends keyof DefaultSchema["Enums"]> = DefaultSchema["Enums"][T]
