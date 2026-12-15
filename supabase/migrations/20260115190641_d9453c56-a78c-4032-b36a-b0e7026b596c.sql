-- Allow authenticated users (including clients) to view competences
-- Competences are reference data and should be readable by all authenticated users
CREATE POLICY "Authenticated users can view competences"
ON public.competences
FOR SELECT
USING (auth.uid() IS NOT NULL);