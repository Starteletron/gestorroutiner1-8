-- Remove the overly permissive policy that allows ALL internal users to see ALL companies
-- This leaves only the restrictive policy that limits access to assigned companies
DROP POLICY IF EXISTS "Internal users can view companies" ON public.companies;