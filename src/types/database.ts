
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "addresses": {
                  Row: {
                    "city": string,"created_at": string,"full_name": string,"id": string,"is_default": boolean,"line1": string,"line2": string | null,"phone": string,"pincode": string,"state_code": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"full_name": string,"id"?: string,"is_default"?: boolean,"line1": string,"line2"?: string | null,"phone": string,"pincode": string,"state_code": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"full_name"?: string,"id"?: string,"is_default"?: boolean,"line1"?: string,"line2"?: string | null,"phone"?: string,"pincode"?: string,"state_code"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_email": string | null,"actor_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"entity": string,"entity_id": string | null,"id": number,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_email"?: string | null,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: never,"note"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_email"?: string | null,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: never,"note"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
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
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"discount_paise": number,"email": string,"id": string,"order_id": string,"status": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"discount_paise": number,"email": string,"id"?: string,"order_id": string,"status"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"discount_paise"?: number,"email"?: string,"id"?: string,"order_id"?: string,"status"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"eligible_category_ids": (string)[],"eligible_product_ids": (string)[],"ends_at": string | null,"id": string,"is_active": boolean,"max_discount_paise": number | null,"min_order_paise": number,"per_customer_limit": number | null,"starts_at": string | null,"type": Database["public"]['Enums']["coupon_type"],"updated_at": string,"usage_limit": number | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"eligible_category_ids"?: (string)[],"eligible_product_ids"?: (string)[],"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_discount_paise"?: number | null,"min_order_paise"?: number,"per_customer_limit"?: number | null,"starts_at"?: string | null,"type": Database["public"]['Enums']["coupon_type"],"updated_at"?: string,"usage_limit"?: number | null,"value": number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"eligible_category_ids"?: (string)[],"eligible_product_ids"?: (string)[],"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_discount_paise"?: number | null,"min_order_paise"?: number,"per_customer_limit"?: number | null,"starts_at"?: string | null,"type"?: Database["public"]['Enums']["coupon_type"],"updated_at"?: string,"usage_limit"?: number | null,"value"?: number
                  }
                  Relationships: [
                    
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
                },"order_events": {
                  Row: {
                    "actor": string,"created_at": string,"data": NonNullable<Json>,"from_status": string | null,"id": string,"note": string | null,"order_id": string,"to_status": string | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"from_status"?: string | null,"id"?: string,"note"?: string | null,"order_id": string,"to_status"?: string | null,"type": string
                  }
                  Update: {
                    "actor"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"from_status"?: string | null,"id"?: string,"note"?: string | null,"order_id"?: string,"to_status"?: string | null,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "created_at": string,"gst_rate_bp": number,"hsn_code": string | null,"id": string,"line_discount_paise": number,"line_subtotal_paise": number,"line_tax_paise": number,"line_total_paise": number,"order_id": string,"product_id": string | null,"product_name": string,"qty": number,"sku": string,"unit_price_paise": number,"variant_id": string | null,"variant_label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"gst_rate_bp"?: number,"hsn_code"?: string | null,"id"?: string,"line_discount_paise"?: number,"line_subtotal_paise": number,"line_tax_paise"?: number,"line_total_paise": number,"order_id": string,"product_id"?: string | null,"product_name": string,"qty": number,"sku": string,"unit_price_paise": number,"variant_id"?: string | null,"variant_label": string
                  }
                  Update: {
                    "created_at"?: string,"gst_rate_bp"?: number,"hsn_code"?: string | null,"id"?: string,"line_discount_paise"?: number,"line_subtotal_paise"?: number,"line_tax_paise"?: number,"line_total_paise"?: number,"order_id"?: string,"product_id"?: string | null,"product_name"?: string,"qty"?: number,"sku"?: string,"unit_price_paise"?: number,"variant_id"?: string | null,"variant_label"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variant_availability"
      referencedColumns: ["variant_id"]
    }
                  ]
                },"order_lookup_attempts": {
                  Row: {
                    "created_at": string,"id": number,"ip": string | null,"reference": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"ip"?: string | null,"reference"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"ip"?: string | null,"reference"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"orders": {
                  Row: {
                    "access_token_hash": string,"billing_address": Json | null,"coupon_code": string | null,"created_at": string,"discount_paise": number,"email": string,"expires_at": string | null,"fulfilment_status": Database["public"]['Enums']["fulfilment_status"],"id": string,"idempotency_key": string,"notes": string | null,"paid_at": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status": Database["public"]['Enums']["payment_status"],"phone": string,"placed_ip": string | null,"reference": string,"shipping_address": NonNullable<Json>,"shipping_paise": number,"status": Database["public"]['Enums']["order_status"],"stock_state": Database["public"]['Enums']["stock_state"],"subtotal_paise": number,"tax_breakdown": NonNullable<Json>,"tax_paise": number,"total_paise": number,"tracking_ref": string | null,"updated_at": string,"user_id": string | null,"is_open": boolean | null
                  }
                  ComputedFields: "is_open"
                  Insert: {
                    "access_token_hash": string,"billing_address"?: Json | null,"coupon_code"?: string | null,"created_at"?: string,"discount_paise"?: number,"email": string,"expires_at"?: string | null,"fulfilment_status"?: Database["public"]['Enums']["fulfilment_status"],"id"?: string,"idempotency_key": string,"notes"?: string | null,"paid_at"?: string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"phone": string,"placed_ip"?: string | null,"reference": string,"shipping_address": NonNullable<Json>,"shipping_paise"?: number,"status"?: Database["public"]['Enums']["order_status"],"stock_state": Database["public"]['Enums']["stock_state"],"subtotal_paise": number,"tax_breakdown"?: NonNullable<Json>,"tax_paise"?: number,"total_paise": number,"tracking_ref"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "access_token_hash"?: string,"billing_address"?: Json | null,"coupon_code"?: string | null,"created_at"?: string,"discount_paise"?: number,"email"?: string,"expires_at"?: string | null,"fulfilment_status"?: Database["public"]['Enums']["fulfilment_status"],"id"?: string,"idempotency_key"?: string,"notes"?: string | null,"paid_at"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"phone"?: string,"placed_ip"?: string | null,"reference"?: string,"shipping_address"?: NonNullable<Json>,"shipping_paise"?: number,"status"?: Database["public"]['Enums']["order_status"],"stock_state"?: Database["public"]['Enums']["stock_state"],"subtotal_paise"?: number,"tax_breakdown"?: NonNullable<Json>,"tax_paise"?: number,"total_paise"?: number,"tracking_ref"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"created_at": string,"id": string,"order_id": string,"provider": string,"raw_event": Json | null,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"status": string,"updated_at": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"id"?: string,"order_id": string,"provider": string,"raw_event"?: Json | null,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"status": string,"updated_at"?: string,"verified_at"?: string | null
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"id"?: string,"order_id"?: string,"provider"?: string,"raw_event"?: Json | null,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"status"?: string,"updated_at"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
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
                    "attributes": NonNullable<Json>,"brand_id": string | null,"category_id": string | null,"created_at": string,"data_verified": boolean,"description": string | null,"description_blocks": NonNullable<Json>,"id": string,"ingredients": string | null,"is_featured": boolean,"name": string,"name_hi": string | null,"parent_brand": string,"published_at": string | null,"seo_description": string | null,"seo_title": string | null,"short_description": string | null,"slug": string,"status": Database["public"]['Enums']["product_status"],"storage_info": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attributes"?: NonNullable<Json>,"brand_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"data_verified"?: boolean,"description"?: string | null,"description_blocks"?: NonNullable<Json>,"id"?: string,"ingredients"?: string | null,"is_featured"?: boolean,"name": string,"name_hi"?: string | null,"parent_brand"?: string,"published_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"short_description"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["product_status"],"storage_info"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "attributes"?: NonNullable<Json>,"brand_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"data_verified"?: boolean,"description"?: string | null,"description_blocks"?: NonNullable<Json>,"id"?: string,"ingredients"?: string | null,"is_featured"?: boolean,"name"?: string,"name_hi"?: string | null,"parent_brand"?: string,"published_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"short_description"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["product_status"],"storage_info"?: string | null,"updated_at"?: string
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
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"phone": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"phone"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"phone"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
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
                },"shipping_zones": {
                  Row: {
                    "cod_allowed": boolean,"created_at": string,"flat_fee_paise": number,"free_above_paise": number | null,"id": string,"is_active": boolean,"name": string,"pincode_prefixes": (string)[],"sort_order": number,"state_codes": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cod_allowed"?: boolean,"created_at"?: string,"flat_fee_paise"?: number,"free_above_paise"?: number | null,"id"?: string,"is_active"?: boolean,"name": string,"pincode_prefixes"?: (string)[],"sort_order"?: number,"state_codes"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "cod_allowed"?: boolean,"created_at"?: string,"flat_fee_paise"?: number,"free_above_paise"?: number | null,"id"?: string,"is_active"?: boolean,"name"?: string,"pincode_prefixes"?: (string)[],"sort_order"?: number,"state_codes"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    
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
                },"webhook_events": {
                  Row: {
                    "id": string,"outcome": string | null,"payload": NonNullable<Json>,"processed_at": string | null,"provider": string,"provider_event_id": string,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"outcome"?: string | null,"payload": NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"provider_event_id": string,"received_at"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"outcome"?: string | null,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"provider_event_id"?: string,"received_at"?: string,"type"?: string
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
            "admin_cancel_order":
{ Args: { "p_order": string,"p_reason": string }; Returns: Json
                           },
"admin_dashboard":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"admin_mark_paid_offline":
{ Args: { "p_order": string,"p_reason": string }; Returns: Json
                           },
"admin_order_counts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_record_refund":
{ Args: { "p_amount_paise": number,"p_note": string,"p_order": string }; Returns: Json
                           },
"admin_report":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"admin_save_product":
{ Args: { "p": Json }; Returns: string
                           },
"admin_update_fulfilment":
{ Args: { "p_note"?: string,"p_order": string,"p_to": Database["public"]['Enums']["fulfilment_status"],"p_tracking"?: string }; Returns: Json
                           },
"admin_update_order_notes":
{ Args: { "p_note": string,"p_order": string }; Returns: Json
                           },
"attach_razorpay_order":
{ Args: { "p_amount": number,"p_order": string,"p_razorpay_order_id": string }; Returns: undefined
                           },
"can_preview_catalog":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"category_cards":
{ Args: { "p_include_unpublished"?: boolean }; Returns: {
              "description": string,"id": string,"image_alt": string,"image_path": string,"is_active": boolean,"name": string,"product_count": number,"slug": string,"sort_order": number
            }[]
                           },
"claim_razorpay_slot":
{ Args: { "p_amount": number,"p_order": string }; Returns: Json
                           },
"create_order":
{ Args: { "p_input": Json,"p_token_hash": string }; Returns: Json
                           },
"description_to_blocks":
{ Args: { "p_text": string }; Returns: Json
                           },
"div_round":
{ Args: { "d": number,"n": number }; Returns: number
                           },
"expire_stale_orders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"fail_order_creation":
{ Args: { "p_order": string,"p_reason": string }; Returns: undefined
                           },
"get_order_by_token":
{ Args: { "p_reference": string,"p_token": string }; Returns: Json
                           },
"has_role":
{ Args: { "required": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"inclusive_tax":
{ Args: { "amount": number,"rate_bp": number }; Returns: number
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_open":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"log_order_event":
{ Args: { "p_actor": string,"p_data"?: Json,"p_from": string,"p_note"?: string,"p_order": string,"p_to": string,"p_type": string }; Returns: undefined
                           },
"lookup_order":
{ Args: { "p_contact": string,"p_ip"?: string,"p_reference": string }; Returns: Json
                           },
"mark_order_paid":
{ Args: { "p_amount": number,"p_order": string,"p_raw": Json,"p_razorpay_payment_id": string }; Returns: string
                           },
"my_order_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"new_order_reference":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"order_public_view":
{ Args: { "p_full": boolean,"p_order": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: Json
                           },
"process_razorpay_webhook":
{ Args: { "p_event_id": string,"p_payload": Json,"p_type": string }; Returns: string
                           },
"quote_cart":
{ Args: { "p_coupon"?: string,"p_email"?: string,"p_items": Json,"p_pincode"?: string,"p_state"?: string }; Returns: Json
                           },
"record_payment_authorized":
{ Args: { "p_razorpay_order_id": string,"p_razorpay_payment_id": string,"p_reference": string }; Returns: Json
                           },
"release_order_stock":
{ Args: { "p_order": string,"p_reason": string }; Returns: boolean
                           },
"request_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"require_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"require_staff":
{ Args: Record<PropertyKey, never>; Returns: undefined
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
                           },
"valid_description_blocks":
{ Args: { "b": Json,"p_product_id": string }; Returns: boolean
                           },
"write_audit":
{ Args: { "p_action": string,"p_after": Json,"p_before": Json,"p_entity": string,"p_entity_id": string,"p_note"?: string }; Returns: undefined
                           }
          }
          Enums: {
            "app_role": "admin"|"staff","coupon_type": "percent"|"fixed","enquiry_status": "new"|"replied"|"closed","enquiry_type": "contact"|"product"|"whatsapp","fulfilment_status": "unfulfilled"|"processing"|"packed"|"shipped"|"delivered"|"returned","order_status": "pending_payment"|"confirmed"|"cancelled"|"expired","page_status": "draft"|"published"|"archived","payment_method": "razorpay"|"cod","payment_status": "unpaid"|"authorized"|"paid"|"failed"|"refunded"|"partially_refunded","product_status": "draft"|"published"|"archived","review_status": "pending"|"approved"|"rejected","stock_state": "reserved"|"deducted"|"released","subscription_status": "subscribed"|"unsubscribed"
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
            "app_role": ["admin", "staff"],"coupon_type": ["percent", "fixed"],"enquiry_status": ["new", "replied", "closed"],"enquiry_type": ["contact", "product", "whatsapp"],"fulfilment_status": ["unfulfilled", "processing", "packed", "shipped", "delivered", "returned"],"order_status": ["pending_payment", "confirmed", "cancelled", "expired"],"page_status": ["draft", "published", "archived"],"payment_method": ["razorpay", "cod"],"payment_status": ["unpaid", "authorized", "paid", "failed", "refunded", "partially_refunded"],"product_status": ["draft", "published", "archived"],"review_status": ["pending", "approved", "rejected"],"stock_state": ["reserved", "deducted", "released"],"subscription_status": ["subscribed", "unsubscribed"]
          }
        }
} as const
