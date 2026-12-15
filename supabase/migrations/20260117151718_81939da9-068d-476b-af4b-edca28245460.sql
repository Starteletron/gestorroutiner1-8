-- Policy: Clients can delete their own notifications (acknowledge)
CREATE POLICY "Clients can delete their notifications"
  ON public.client_notifications
  FOR DELETE
  USING (
    public.is_company_member(auth.uid(), company_id)
  );