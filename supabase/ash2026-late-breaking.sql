-- Additive support for official alphanumeric abstract labels.
-- Existing integer keys, foreign keys, RPCs, RLS and privileges are unchanged.
BEGIN;
ALTER TABLE public.ash2026_abstracts ADD COLUMN IF NOT EXISTS abstract_code text;
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.ash2026_abstracts'::regclass AND conname='ash2026_abstract_code_valid') THEN
    ALTER TABLE public.ash2026_abstracts ADD CONSTRAINT ash2026_abstract_code_valid
      CHECK (abstract_code IS NULL OR abstract_code ~ '^LBA-[1-9][0-9]*$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid='public.ash2026_abstracts'::regclass AND conname='ash2026_abstract_code_unique') THEN
    ALTER TABLE public.ash2026_abstracts ADD CONSTRAINT ash2026_abstract_code_unique UNIQUE (abstract_code);
  END IF;
END;
$migration$;
COMMENT ON COLUMN public.ash2026_abstracts.abstract_code IS
  'Official nonnumeric ASH identifier, e.g. LBA-1. Null for regular abstracts. Integer number remains an internal key for LBA records and is not their displayed abstract number.';
NOTIFY pgrst, 'reload schema';
COMMIT;
