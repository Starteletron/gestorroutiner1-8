Keep the revenue classification for Lava-Jato payments on each sale and order, not only in mutable payment settings, so past reports remain stable when methods change.
Keep monthly opening bank balance and physical cash opening balance separate; only paid transactions explicitly marked as cash contribute to physical cash, so legacy entries without a payment method are not guessed.
Store references to private Supabase files as bucket-prefixed object paths and generate signed URLs only when viewing, so saved attachments do not expire.
The Lava-Jato client area owns its internal navigation shell; hide the generic Meu Site header and tabs there to avoid duplicated navigation.
Persist every split Lava-Jato payment as an immutable snapshot on its order and sale, and record each split separately in receivables and finance.
- WhatsApp: all provider-specific code lives only in supabase/functions/_shared/whatsapp/uazapi.provider.ts behind the WhatsAppProvider interface; the backend resolves the connection (TENANT/COMPANY) server-side and only Edge Functions (service role) write WhatsApp tables — so providers are swappable and the browser never sees tokens.
