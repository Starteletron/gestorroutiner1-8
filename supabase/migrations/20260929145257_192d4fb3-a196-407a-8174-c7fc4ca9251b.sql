UPDATE public.installment_documents
SET competence_id = '5c391e47-c378-498d-9976-30df4407e5db'::uuid,
    updated_at = now()
WHERE id = '0edba5ed-032c-40b6-93b7-52336cfb1b3f'
  AND installment_id = '629ee254-27e2-44d0-92a3-de8db47a2a45'
  AND competence_id = '084c3040-81bb-4778-a77b-7bc9409d41d7'::uuid
  AND updated_at >= '2026-09-29 14:47:00+00'::timestamptz;