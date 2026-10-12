-- 0005 WhatsApp: message templates + demo mode.
-- The number below is a DEMO placeholder chosen by the owner for client previews.
-- While demo = true the site shows a preview of the message instead of opening a
-- chat with a number that may belong to someone else. Set the real number and
-- demo = false in admin settings to go live (no code change needed).
update public.site_settings
set value = value || jsonb_build_object(
      'phone', '+91 90000 00000',
      'demo', true,
      'default_message', 'Hello Lunia Foods, I have a question.',
      'product_template', E'Hello Lunia Foods, I''d like to know more about {product} ({variant}).\n{url}',
      'cart_template', E'Hello Lunia Foods, I''m interested in these items:\n{items}\n\nThis is an enquiry, not a confirmed order; stock is not reserved.',
      'order_template', 'Hello Lunia Foods, I have a question about my order {ref} (status: {status}).',
      'availability_text', '',
      'floating_enabled', true
    ),
    description = 'WhatsApp click-to-chat. demo=true shows a message preview instead of opening WhatsApp (placeholder number).'
where key = 'whatsapp';
