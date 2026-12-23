export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: number;
          metadata: NonNullable<Json>;
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          metadata?: NonNullable<Json>;
          restaurant_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          metadata?: NonNullable<Json>;
          restaurant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      counters: {
        Row: {
          kind: Database["public"]["Enums"]["counter_kind"];
          last_value: number;
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          kind: Database["public"]["Enums"]["counter_kind"];
          last_value?: number;
          restaurant_id: string;
        };
        Update: {
          kind?: Database["public"]["Enums"]["counter_kind"];
          last_value?: number;
          restaurant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "counters_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          notes: string | null;
          phone: string | null;
          restaurant_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          phone?: string | null;
          restaurant_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          phone?: string | null;
          restaurant_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      dining_tables: {
        Row: {
          area: string;
          capacity: number;
          created_at: string;
          id: string;
          is_active: boolean;
          label: string;
          restaurant_id: string;
          sort_order: number;
          status: Database["public"]["Enums"]["table_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          area?: string;
          capacity?: number;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          label: string;
          restaurant_id: string;
          sort_order?: number;
          status?: Database["public"]["Enums"]["table_status"];
          updated_at?: string;
        };
        Update: {
          area?: string;
          capacity?: number;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          label?: string;
          restaurant_id?: string;
          sort_order?: number;
          status?: Database["public"]["Enums"]["table_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dining_tables_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_items: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          quantity_on_hand: number;
          reorder_level: number;
          restaurant_id: string;
          unit: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          quantity_on_hand?: number;
          reorder_level?: number;
          restaurant_id: string;
          unit: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          quantity_on_hand?: number;
          reorder_level?: number;
          restaurant_id?: string;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_items_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          client_request_id: string | null;
          discount: number;
          id: string;
          invoice_number: string;
          issued_at: string;
          issued_by: string | null;
          order_id: string;
          restaurant_id: string;
          sequence: number;
          service_charge: number;
          service_charge_bps: number;
          snapshot: NonNullable<Json>;
          status: Database["public"]["Enums"]["invoice_status"];
          subtotal: number;
          tax: number;
          tax_rate_bps: number;
          total: number;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_request_id?: string | null;
          discount?: number;
          id?: string;
          invoice_number: string;
          issued_at?: string;
          issued_by?: string | null;
          order_id: string;
          restaurant_id: string;
          sequence: number;
          service_charge?: number;
          service_charge_bps: number;
          snapshot: NonNullable<Json>;
          status?: Database["public"]["Enums"]["invoice_status"];
          subtotal: number;
          tax?: number;
          tax_rate_bps: number;
          total: number;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          client_request_id?: string | null;
          discount?: number;
          id?: string;
          invoice_number?: string;
          issued_at?: string;
          issued_by?: string | null;
          order_id?: string;
          restaurant_id?: string;
          sequence?: number;
          service_charge?: number;
          service_charge_bps?: number;
          snapshot?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["invoice_status"];
          subtotal?: number;
          tax?: number;
          tax_rate_bps?: number;
          total?: number;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "invoices_order_id_restaurant_id_fkey";
            columns: ["order_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "invoices_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_categories: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          restaurant_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          restaurant_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          restaurant_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_categories_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      menu_items: {
        Row: {
          archived_at: string | null;
          category_id: string;
          created_at: string;
          description: string | null;
          id: string;
          image_url: string | null;
          is_available: boolean;
          is_veg: boolean;
          name: string;
          price: number;
          restaurant_id: string;
          sku: string | null;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          category_id: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          is_available?: boolean;
          is_veg?: boolean;
          name: string;
          price: number;
          restaurant_id: string;
          sku?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          category_id?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          is_available?: boolean;
          is_veg?: boolean;
          name?: string;
          price?: number;
          restaurant_id?: string;
          sku?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_restaurant_id_fkey";
            columns: ["category_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "menu_categories";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          item_name: string;
          kitchen_status: Database["public"]["Enums"]["kitchen_status"];
          kot_number: number | null;
          menu_item_id: string | null;
          notes: string | null;
          order_id: string;
          quantity: number;
          ready_at: string | null;
          restaurant_id: string;
          sent_at: string | null;
          served_at: string | null;
          unit_price: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_name: string;
          kitchen_status?: Database["public"]["Enums"]["kitchen_status"];
          kot_number?: number | null;
          menu_item_id?: string | null;
          notes?: string | null;
          order_id: string;
          quantity: number;
          ready_at?: string | null;
          restaurant_id: string;
          sent_at?: string | null;
          served_at?: string | null;
          unit_price: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_name?: string;
          kitchen_status?: Database["public"]["Enums"]["kitchen_status"];
          kot_number?: number | null;
          menu_item_id?: string | null;
          notes?: string | null;
          order_id?: string;
          quantity?: number;
          ready_at?: string | null;
          restaurant_id?: string;
          sent_at?: string | null;
          served_at?: string | null;
          unit_price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_restaurant_id_fkey";
            columns: ["menu_item_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "menu_items";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "order_items_order_id_restaurant_id_fkey";
            columns: ["order_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "order_items_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          cancel_reason: string | null;
          client_request_id: string | null;
          closed_at: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          delivery_address: string | null;
          guests: number | null;
          held_at: string | null;
          id: string;
          notes: string | null;
          order_number: number;
          restaurant_id: string;
          status: Database["public"]["Enums"]["order_status"];
          subtotal: number;
          table_id: string | null;
          type: Database["public"]["Enums"]["order_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cancel_reason?: string | null;
          client_request_id?: string | null;
          closed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          customer_phone?: string | null;
          delivery_address?: string | null;
          guests?: number | null;
          held_at?: string | null;
          id?: string;
          notes?: string | null;
          order_number: number;
          restaurant_id: string;
          status?: Database["public"]["Enums"]["order_status"];
          subtotal?: number;
          table_id?: string | null;
          type?: Database["public"]["Enums"]["order_type"];
          updated_at?: string;
        };
        Update: {
          cancel_reason?: string | null;
          client_request_id?: string | null;
          closed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          customer_phone?: string | null;
          delivery_address?: string | null;
          guests?: number | null;
          held_at?: string | null;
          id?: string;
          notes?: string | null;
          order_number?: number;
          restaurant_id?: string;
          status?: Database["public"]["Enums"]["order_status"];
          subtotal?: number;
          table_id?: string | null;
          type?: Database["public"]["Enums"]["order_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_restaurant_id_fkey";
            columns: ["customer_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_table_id_restaurant_id_fkey";
            columns: ["table_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "dining_tables";
            referencedColumns: ["id", "restaurant_id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          received_by: string | null;
          reference: string | null;
          restaurant_id: string;
          tendered: number | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          received_by?: string | null;
          reference?: string | null;
          restaurant_id: string;
          tendered?: number | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          invoice_id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          received_by?: string | null;
          reference?: string | null;
          restaurant_id?: string;
          tendered?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_restaurant_id_fkey";
            columns: ["invoice_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "payments_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      restaurant_invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          id: string;
          invited_by: string | null;
          restaurant_id: string;
          role: Database["public"]["Enums"]["member_role"];
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          invited_by?: string | null;
          restaurant_id: string;
          role: Database["public"]["Enums"]["member_role"];
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          invited_by?: string | null;
          restaurant_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_invitations_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurant_members: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          restaurant_id: string;
          role: Database["public"]["Enums"]["member_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          restaurant_id: string;
          role: Database["public"]["Enums"]["member_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          restaurant_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "restaurant_members_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "restaurant_members_user_profile_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      restaurants: {
        Row: {
          address: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          email: string | null;
          gstin: string | null;
          id: string;
          invoice_prefix: string;
          legal_name: string | null;
          name: string;
          phone: string | null;
          receipt_footer: string | null;
          service_charge_bps: number;
          tax_rate_bps: number;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          email?: string | null;
          gstin?: string | null;
          id?: string;
          invoice_prefix?: string;
          legal_name?: string | null;
          name: string;
          phone?: string | null;
          receipt_footer?: string | null;
          service_charge_bps?: number;
          tax_rate_bps?: number;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          email?: string | null;
          gstin?: string | null;
          id?: string;
          invoice_prefix?: string;
          legal_name?: string | null;
          name?: string;
          phone?: string | null;
          receipt_footer?: string | null;
          service_charge_bps?: number;
          tax_rate_bps?: number;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      stock_movements: {
        Row: {
          created_at: string;
          created_by: string | null;
          delta: number;
          id: string;
          inventory_item_id: string;
          note: string | null;
          reason: Database["public"]["Enums"]["stock_movement_reason"];
          restaurant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          delta: number;
          id?: string;
          inventory_item_id: string;
          note?: string | null;
          reason: Database["public"]["Enums"]["stock_movement_reason"];
          restaurant_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          delta?: number;
          id?: string;
          inventory_item_id?: string;
          note?: string | null;
          reason?: Database["public"]["Enums"]["stock_movement_reason"];
          restaurant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_inventory_item_id_restaurant_id_fkey";
            columns: ["inventory_item_id", "restaurant_id"];
            isOneToOne: false;
            referencedRelation: "inventory_items";
            referencedColumns: ["id", "restaurant_id"];
          },
          {
            foreignKeyName: "stock_movements_restaurant_id_fkey";
            columns: ["restaurant_id"];
            isOneToOne: false;
            referencedRelation: "restaurants";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_pending_invitations: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      cancel_order: {
        Args: { p_order_id: string; p_reason: string };
        Returns: Json;
      };
      cancel_order_item: {
        Args: { p_item_id: string; p_reason: string };
        Returns: Json;
      };
      create_restaurant: {
        Args: {
          p_address?: string;
          p_currency?: string;
          p_gstin?: string;
          p_name: string;
          p_phone?: string;
          p_tax_rate_bps?: number;
        };
        Returns: string;
      };
      dashboard_metrics: {
        Args: { p_range?: string; p_restaurant_id: string };
        Returns: Json;
      };
      order_line_prices: {
        Args: { p_order_ids: string[] };
        Returns: {
          order_id: string;
          order_item_id: string;
          unit_price: number;
        }[];
      };
      order_subtotals: {
        Args: { p_order_ids: string[] };
        Returns: {
          order_id: string;
          subtotal: number;
        }[];
      };
      sales_report: {
        Args: { p_from: string; p_restaurant_id: string; p_to: string };
        Returns: Json;
      };
      save_order: {
        Args: {
          p_action?: string;
          p_client_request_id?: string;
          p_customer_name?: string;
          p_customer_phone?: string;
          p_delivery_address?: string;
          p_guests?: number;
          p_lines?: Json;
          p_notes?: string;
          p_order_id?: string;
          p_restaurant_id: string;
          p_table_id?: string;
          p_type?: Database["public"]["Enums"]["order_type"];
        };
        Returns: Json;
      };
      send_order_to_kitchen: { Args: { p_order_id: string }; Returns: Json };
      set_ticket_status: {
        Args: {
          p_kot_number: number;
          p_order_id: string;
          p_status: Database["public"]["Enums"]["kitchen_status"];
        };
        Returns: Json;
      };
      settle_order: {
        Args: {
          p_client_request_id: string;
          p_discount?: Json;
          p_discount_reason?: string;
          p_order_id: string;
          p_payments?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      counter_kind: "order" | "invoice" | "kot";
      invoice_status: "issued" | "void";
      kitchen_status: "pending" | "preparing" | "ready" | "served" | "cancelled";
      member_role: "owner" | "manager" | "cashier" | "waiter" | "kitchen";
      order_status: "open" | "billed" | "paid" | "cancelled";
      order_type: "dine_in" | "takeaway" | "delivery";
      payment_method: "cash" | "card" | "upi" | "other";
      stock_movement_reason: "purchase" | "usage" | "wastage" | "adjustment";
      table_status: "available" | "occupied" | "reserved" | "cleaning";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      counter_kind: ["order", "invoice", "kot"],
      invoice_status: ["issued", "void"],
      kitchen_status: ["pending", "preparing", "ready", "served", "cancelled"],
      member_role: ["owner", "manager", "cashier", "waiter", "kitchen"],
      order_status: ["open", "billed", "paid", "cancelled"],
      order_type: ["dine_in", "takeaway", "delivery"],
      payment_method: ["cash", "card", "upi", "other"],
      stock_movement_reason: ["purchase", "usage", "wastage", "adjustment"],
      table_status: ["available", "occupied", "reserved", "cleaning"],
    },
  },
} as const;
