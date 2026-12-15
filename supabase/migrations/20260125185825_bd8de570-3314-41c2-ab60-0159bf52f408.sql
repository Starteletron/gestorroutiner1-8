-- Create policy to allow client users to update their own messages (for edit and soft delete)
CREATE POLICY "Client users can update own messages" 
ON public.client_request_messages 
FOR UPDATE 
USING (
  user_id = auth.uid() 
  AND is_internal = false
  AND request_id IN (
    SELECT client_requests.id 
    FROM client_requests 
    WHERE client_requests.company_id IN (
      SELECT profiles.company_id 
      FROM profiles 
      WHERE profiles.id = auth.uid()
    )
  )
)
WITH CHECK (
  user_id = auth.uid() 
  AND is_internal = false
);