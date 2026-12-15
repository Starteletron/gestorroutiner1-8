-- Add soft delete column to client_request_messages
ALTER TABLE public.client_request_messages 
ADD COLUMN IF NOT EXISTS is_deleted boolean DEFAULT false;

-- Add index for better performance
CREATE INDEX IF NOT EXISTS idx_client_request_messages_is_deleted 
ON public.client_request_messages(is_deleted);