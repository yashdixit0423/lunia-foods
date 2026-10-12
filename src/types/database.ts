
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"image_alt": string | null,"image_path": string | null,"is_active": boolean,"name": string,"parent_id": string | null,"seo_description": string | null,"seo_title": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"image_alt"?: string | null,"image_path"?: string | null,"is_active"?: boolean,"name": string,"parent_id"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"image_alt"?: string | null,"image_path"?: string | null,"is_active"?: boolean,"name"?: string,"parent_id"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"enquiries": {
                  Row: {
                    "admin_notes": string | null,"created_at": string,"email": string | null,"id": string,"message": string,"name": string,"phone": string | null,"product_id": string | null,"status": Database["public"]['Enums']["enquiry_status"],"type": Database["public"]['Enums']["enquiry_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_notes"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"message": string,"name": string,"phone"?: string | null,"product_id"?: string | null,"status"?: Database["public"]['Enums']["enquiry_status"],"type"?: Database["public"]['Enums']["enquiry_type"],"updated_at"?: string
                  }
                  Update: {
                    "admin_notes"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"message"?: string,"name"?: string,"phone"?: string | null,"product_id"?: string | null,"status"?: Database["public"]['Enums']["enquiry_status"],"type"?: Database["public"]['Enums']["enquiry_type"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory": {
                  Row: {
                    "created_at": string,"id": string,"low_stock_threshold": number,"on_hand": number,"reserved": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"low_stock_threshold"?: number,"on_hand"?: number,"reserved"?: number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"low_stock_threshold"?: number,"on_hand"?: number,"reserved"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: true
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: true
      referencedRelation: "variant_availability"
      referencedColumns: ["variant_id"]
    }
                  ]
                },"newsletter_subscriptions": {
                  Row: {
                    "consent_text": string,"consented_at": string,"created_at": string,"email": string,"id": string,"name": string | null,"status": Database["public"]['Enums']["subscription_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_text": string,"consented_at"?: string,"created_at"?: string,"email": string,"id"?: string,"name"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"updated_at"?: string
                  }
                  Update: {
                    "consent_text"?: string,"consented_at"?: string,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"policy_pages": {
                  Row: {
                    "body_md": string,"created_at": string,"id": string,"slug": string,"sort_order": number,"status": Database["public"]['Enums']["page_status"],"summary": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body_md"?: string,"created_at"?: string,"id"?: string,"slug": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["page_status"],"summary"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body_md"?: string,"created_at"?: string,"id"?: string,"slug"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["page_status"],"summary"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_brands": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"logo_path": string | null,"name": string,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"logo_path"?: string | null,"name": string,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"logo_path"?: string | null,"name"?: string,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_images": {
                  Row: {
                    "alt": string,"created_at": string,"height": number | null,"id": string,"path": string,"product_id": string,"sort_order": number,"updated_at": string,"variant_id": string | null,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"created_at"?: string,"height"?: number | null,"id"?: string,"path": string,"product_id": string,"sort_order"?: number,"updated_at"?: string,"variant_id"?: string | null,"width"?: number | null
                  }
                  Update: {
                    "alt"?: string,"created_at"?: string,"height"?: number | null,"id"?: string,"path"?: string,"product_id"?: string,"sort_order"?: number,"updated_at"?: string,"variant_id"?: string | null,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variant_availability"
      referencedColumns: ["variant_id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "barcode": string | null,"created_at": string,"gst_rate_bp": number,"hsn_code": string | null,"id": string,"is_active": boolean,"label": string,"max_qty": number,"min_qty": number,"mrp_paise": number | null,"pack_size": number | null,"price_paise": number,"product_id": string,"sku": string,"sort_order": number,"unit": string | null,"updated_at": string,"weight_grams": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"created_at"?: string,"gst_rate_bp"?: number,"hsn_code"?: string | null,"id"?: string,"is_active"?: boolean,"label": string,"max_qty"?: number,"min_qty"?: number,"mrp_paise"?: number | null,"pack_size"?: number | null,"price_paise": number,"product_id": string,"sku": string,"sort_order"?: number,"unit"?: string | null,"updated_at"?: string,"weight_grams"?: number | null
                  }
                  Update: {
                    "barcode"?: string | null,"created_at"?: string,"gst_rate_bp"?: number,"hsn_code"?: string | null,"id"?: string,"is_active"?: boolean,"label"?: string,"max_qty"?: number,"min_qty"?: number,"mrp_paise"?: number | null,"pack_size"?: number | null,"price_paise"?: number,"product_id"?: string,"sku"?: string,"sort_order"?: number,"unit"?: string | null,"updated_at"?: string,"weight_grams"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "attributes": NonNullable<Json>,"brand_id": string | null,"category_id": string | null,"created_at": string,"data_verified": boolean,"description": string | null,"id": string,"ingredients": string | null,"is_featured": boolean,"name": string,"name_hi": string | null,"parent_brand": string,"published_at": string | null,"seo_description": string | null,"seo_title": string | null,"short_description": string | null,"slug": string,"status": Database["public"]['Enums']["product_status"],"storage_info": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attributes"?: NonNullable<Json>,"brand_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"data_verified"?: boolean,"description"?: string | null,"id"?: string,"ingredients"?: string | null,"is_featured"?: boolean,"name": string,"name_hi"?: string | null,"parent_brand"?: string,"published_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"short_description"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["product_status"],"storage_info"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "attributes"?: NonNullable<Json>,"brand_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"data_verified"?: boolean,"description"?: string | null,"id"?: string,"ingredients"?: string | null,"is_featured"?: boolean,"name"?: string,"name_hi"?: string | null,"parent_brand"?: string,"published_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"short_description"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["product_status"],"storage_info"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_brand_id_fkey"
      columns: ["brand_id"]
isOneToOne: false
      referencedRelation: "product_brands"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "cook_minutes": number | null,"created_at": string,"id": string,"image_alt": string | null,"image_path": string | null,"ingredients": NonNullable<Json>,"prep_minutes": number | null,"published_at": string | null,"related_product_ids": (string)[],"servings": number | null,"slug": string,"status": Database["public"]['Enums']["page_status"],"steps": NonNullable<Json>,"summary": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cook_minutes"?: number | null,"created_at"?: string,"id"?: string,"image_alt"?: string | null,"image_path"?: string | null,"ingredients"?: NonNullable<Json>,"prep_minutes"?: number | null,"published_at"?: string | null,"related_product_ids"?: (string)[],"servings"?: number | null,"slug": string,"status"?: Database["public"]['Enums']["page_status"],"steps"?: NonNullable<Json>,"summary"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "cook_minutes"?: number | null,"created_at"?: string,"id"?: string,"image_alt"?: string | null,"image_path"?: string | null,"ingredients"?: NonNullable<Json>,"prep_minutes"?: number | null,"published_at"?: string | null,"related_product_ids"?: (string)[],"servings"?: number | null,"slug"?: string,"status"?: Database["public"]['Enums']["page_status"],"steps"?: NonNullable<Json>,"summary"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reviews": {
                  Row: {
                    "author_name": string,"body": string,"created_at": string,"id": string,"is_verified_purchase": boolean,"order_id": string | null,"product_id": string,"rating": number,"status": Database["public"]['Enums']["review_status"],"title": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_name": string,"body": string,"created_at"?: string,"id"?: string,"is_verified_purchase"?: boolean,"order_id"?: string | null,"product_id": string,"rating": number,"status"?: Database["public"]['Enums']["review_status"],"title"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "author_name"?: string,"body"?: string,"created_at"?: string,"id"?: string,"is_verified_purchase"?: boolean,"order_id"?: string | null,"product_id"?: string,"rating"?: number,"status"?: Database["public"]['Enums']["review_status"],"title"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_public": boolean,"key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_public"?: boolean,"key": string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_public"?: boolean,"key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "variant_availability": {
                  Row: {
                    "in_stock": boolean | null,"low_stock": boolean | null,"max_orderable": number | null,"product_id": string | null,"variant_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "can_preview_catalog":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"category_cards":
{ Args: { "p_include_unpublished"?: boolean }; Returns: {
              "description": string,"id": string,"image_alt": string,"image_path": string,"is_active": boolean,"name": string,"product_count": number,"slug": string,"sort_order": number
            }[]
                           },
"has_role":
{ Args: { "required": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"request_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"search_catalog":
{ Args: { "p_category"?: string,"p_in_stock"?: boolean,"p_include_unpublished"?: boolean,"p_limit"?: number,"p_max_paise"?: number,"p_min_paise"?: number,"p_offset"?: number,"p_q"?: string,"p_sort"?: string }; Returns: {
              "brand_name": string,"category_name": string,"category_slug": string,"created_at": string,"data_verified": boolean,"id": string,"image_alt": string,"image_path": string,"in_stock": boolean,"is_featured": boolean,"max_price_paise": number,"min_price_paise": number,"mrp_paise_at_min": number,"name": string,"name_hi": string,"short_description": string,"slug": string,"status": Database["public"]['Enums']["product_status"],"total_count": number,"variant_count": number
            }[]
                           },
"submit_enquiry":
{ Args: { "p_email"?: string,"p_message": string,"p_name": string,"p_phone"?: string,"p_product_id"?: string,"p_type"?: Database["public"]['Enums']["enquiry_type"] }; Returns: string
                           },
"subscribe_newsletter":
{ Args: { "p_consent_text": string,"p_email": string,"p_name"?: string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "admin"|"staff","enquiry_status": "new"|"replied"|"closed","enquiry_type": "contact"|"product"|"whatsapp","page_status": "draft"|"published"|"archived","product_status": "draft"|"published"|"archived","review_status": "pending"|"approved"|"rejected","subscription_status": "subscribed"|"unsubscribed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["admin", "staff"],"enquiry_status": ["new", "replied", "closed"],"enquiry_type": ["contact", "product", "whatsapp"],"page_status": ["draft", "published", "archived"],"product_status": ["draft", "published", "archived"],"review_status": ["pending", "approved", "rejected"],"subscription_status": ["subscribed", "unsubscribed"]
          }
        }
} as const
