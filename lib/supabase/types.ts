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
      places: {
        Row: {
          address: string | null
          category: string | null
          cost: number | null
          created_at: string | null
          duration_min: number | null
          duration_source: string | null
          end_time: string | null
          google_place_id: string | null
          id: string
          lat: number | null
          lng: number | null
          next_mode: string | null
          notes: string | null
          photo_url: string | null
          sort_order: number | null
          start_time: string | null
          starred: boolean
          title: string
          trip_day_id: string | null
          trip_id: string
        }
        Insert: {
          address?: string | null
          category?: string | null
          cost?: number | null
          created_at?: string | null
          duration_min?: number | null
          duration_source?: string | null
          end_time?: string | null
          google_place_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          next_mode?: string | null
          notes?: string | null
          photo_url?: string | null
          sort_order?: number | null
          start_time?: string | null
          starred?: boolean
          title: string
          trip_day_id?: string | null
          trip_id: string
        }
        Update: {
          address?: string | null
          category?: string | null
          cost?: number | null
          created_at?: string | null
          duration_min?: number | null
          duration_source?: string | null
          end_time?: string | null
          google_place_id?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          next_mode?: string | null
          notes?: string | null
          photo_url?: string | null
          sort_order?: number | null
          start_time?: string | null
          starred?: boolean
          title?: string
          trip_day_id?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "places_trip_day_id_fkey"
            columns: ["trip_day_id"]
            isOneToOne: false
            referencedRelation: "trip_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_collaborators: {
        Row: {
          accepted_at: string | null
          email: string | null
          id: string
          invite_expires: string | null
          invite_token: string | null
          invited_at: string | null
          role: string | null
          status: string | null
          trip_id: string
          user_id: string | null
        }
        Insert: {
          accepted_at?: string | null
          email?: string | null
          id?: string
          invite_expires?: string | null
          invite_token?: string | null
          invited_at?: string | null
          role?: string | null
          status?: string | null
          trip_id: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          email?: string | null
          id?: string
          invite_expires?: string | null
          invite_token?: string | null
          invited_at?: string | null
          role?: string | null
          status?: string | null
          trip_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_collaborators_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_collaborators_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_days: {
        Row: {
          date: string | null
          day_end_min: number | null
          day_start_min: number | null
          day_number: number
          id: string
          notes: string | null
          title: string | null
          trip_id: string
        }
        Insert: {
          date?: string | null
          day_end_min?: number | null
          day_start_min?: number | null
          day_number: number
          id?: string
          notes?: string | null
          title?: string | null
          trip_id: string
        }
        Update: {
          date?: string | null
          day_end_min?: number | null
          day_start_min?: number | null
          day_number?: number
          id?: string
          notes?: string | null
          title?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_days_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_destinations: {
        Row: {
          arrival: string | null
          city: string
          country: string
          departure: string | null
          id: string
          lat: number | null
          lng: number | null
          sort_order: number | null
          timezone: string | null
          trip_id: string
        }
        Insert: {
          arrival?: string | null
          city: string
          country: string
          departure?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          sort_order?: number | null
          timezone?: string | null
          trip_id: string
        }
        Update: {
          arrival?: string | null
          city?: string
          country?: string
          departure?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          sort_order?: number | null
          timezone?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_destinations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          budget: number | null
          cover_attribution: string | null
          cover_url: string | null
          created_at: string | null
          currency: string | null
          day_end_min: number
          day_start_min: number
          end_date: string | null
          id: string
          is_public: boolean | null
          is_template: boolean | null
          notes: string | null
          opt_in_explore: boolean | null
          opt_in_explore_at: string | null
          template_published_at: string | null
          owner_id: string
          share_token: string | null
          start_date: string | null
          template_description: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          budget?: number | null
          cover_attribution?: string | null
          cover_url?: string | null
          created_at?: string | null
          currency?: string | null
          day_end_min?: number
          day_start_min?: number
          end_date?: string | null
          id?: string
          is_public?: boolean | null
          is_template?: boolean | null
          notes?: string | null
          opt_in_explore?: boolean | null
          opt_in_explore_at?: string | null
          template_published_at?: string | null
          owner_id: string
          share_token?: string | null
          start_date?: string | null
          template_description?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          budget?: number | null
          cover_attribution?: string | null
          cover_url?: string | null
          created_at?: string | null
          currency?: string | null
          day_end_min?: number
          day_start_min?: number
          end_date?: string | null
          id?: string
          is_public?: boolean | null
          is_template?: boolean | null
          notes?: string | null
          opt_in_explore?: boolean | null
          opt_in_explore_at?: string | null
          template_published_at?: string | null
          owner_id?: string
          share_token?: string | null
          start_date?: string | null
          template_description?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge: string
          earned_at: string | null
          id: string
          user_id: string
        }
        Insert: {
          badge: string
          earned_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          badge?: string
          earned_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          user_id: string
          tier: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          current_period_end: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          tier?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          current_period_end?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          tier?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          current_period_end?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_spots: {
        Row: {
          id: string
          author_id: string
          lat: number
          lng: number
          photo_url: string
          photo_path: string
          caption: string | null
          best_time_of_day: string | null
          tags: string[]
          is_hidden: boolean
          visit_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          author_id: string
          lat: number
          lng: number
          photo_url: string
          photo_path: string
          caption?: string | null
          best_time_of_day?: string | null
          tags?: string[]
          is_hidden?: boolean
          visit_count?: number
          created_at?: string
          updated_at?: string
        }
        Update: Partial<{
          id: string
          author_id: string
          lat: number
          lng: number
          photo_url: string
          photo_path: string
          caption: string | null
          best_time_of_day: string | null
          tags: string[]
          is_hidden: boolean
          visit_count: number
          created_at: string
          updated_at: string
        }>
        Relationships: [
          {
            foreignKeyName: "photo_spots_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      photo_spot_visits: {
        Row: {
          id: string
          spot_id: string
          user_id: string
          proof_photo_url: string | null
          proof_photo_path: string | null
          created_at: string
        }
        Insert: {
          id?: string
          spot_id: string
          user_id: string
          proof_photo_url?: string | null
          proof_photo_path?: string | null
          created_at?: string
        }
        Update: Partial<{
          id: string
          spot_id: string
          user_id: string
          proof_photo_url: string | null
          proof_photo_path: string | null
          created_at: string
        }>
        Relationships: []
      }
      photo_spot_reports: {
        Row: {
          id: string
          spot_id: string
          reporter_id: string
          reason: string
          notes: string | null
          resolved_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          spot_id: string
          reporter_id: string
          reason: string
          notes?: string | null
          resolved_at?: string | null
          created_at?: string
        }
        Update: Partial<{
          id: string
          spot_id: string
          reporter_id: string
          reason: string
          notes: string | null
          resolved_at: string | null
          created_at: string
        }>
        Relationships: []
      }
      user_quota: {
        Row: {
          user_id: string
          maps_calls: number
          ai_calls: number
          period_start: string
          updated_at: string
        }
        Insert: {
          user_id: string
          maps_calls?: number
          ai_calls?: number
          period_start?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          maps_calls?: number
          ai_calls?: number
          period_start?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_quota_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_progress: {
        Row: {
          user_id: string
          xp: number
          level: number
          pro_unlock_until: string | null
          updated_at: string | null
        }
        Insert: {
          user_id: string
          xp?: number
          level?: number
          pro_unlock_until?: string | null
          updated_at?: string | null
        }
        Update: {
          user_id?: string
          xp?: number
          level?: number
          pro_unlock_until?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string
          google_id: string | null
          id: string
          name: string | null
          plan: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email: string
          google_id?: string | null
          id: string
          name?: string | null
          plan?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string
          google_id?: string | null
          id?: string
          name?: string | null
          plan?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_trip_admin: { Args: { p_trip_id: string }; Returns: boolean }
      is_trip_collaborator: { Args: { p_trip_id: string }; Returns: boolean }
      is_trip_editor: { Args: { p_trip_id: string }; Returns: boolean }
      is_trip_owner: { Args: { p_trip_id: string }; Returns: boolean }
      is_trip_public: { Args: { p_trip_id: string }; Returns: boolean }
      user_progress_stats: {
        Args: { p_user: string }
        Returns: {
          place_count: number
          food_count: number
          nature_count: number
          attraction_count: number
          trip_count: number
          completed_trip_count: number
          template_count: number
          country_count: number
          city_count: number
          longest_trip_days: number
          collaborator_count: number
          photo_spots_created: number
          photo_spots_visited: number
        }[]
      }
      consume_quota: {
        Args: { p_user: string; p_kind: string; p_delta?: number }
        Returns: number
      }
      photo_spots_nearby: {
        Args: { p_lat: number; p_lng: number; p_radius_km?: number; p_limit?: number }
        Returns: {
          id: string
          lat: number
          lng: number
          photo_url: string
          caption: string | null
          best_time_of_day: string | null
          tags: string[]
          visit_count: number
          author_id: string
          distance_km: number
        }[]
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
