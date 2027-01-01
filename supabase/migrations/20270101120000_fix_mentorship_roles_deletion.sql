
BEGIN;

CREATE OR REPLACE FUNCTION public.check_mentorship_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN

  IF TG_OP = 'UPDATE' THEN

    -- A mentor reference can become NULL only after
    -- the referenced profile has been deleted.
    IF NEW.mentor_id IS NULL THEN
      IF OLD.mentor_id IS NOT NULL
         AND EXISTS (
           SELECT 1
           FROM public."Profiles"
           WHERE id = OLD.mentor_id
         ) THEN
        RAISE EXCEPTION 'invalid mentorship roles';
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1
      FROM public."Profiles"
      WHERE id = NEW.mentor_id
        AND role = 'MENTOR'
    ) THEN
      RAISE EXCEPTION 'invalid mentorship roles';
    END IF;

    -- Same rule for the intern reference.
    IF NEW.intern_id IS NULL THEN
      IF OLD.intern_id IS NOT NULL
         AND EXISTS (
           SELECT 1
           FROM public."Profiles"
           WHERE id = OLD.intern_id
         ) THEN
        RAISE EXCEPTION 'invalid mentorship roles';
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1
      FROM public."Profiles"
      WHERE id = NEW.intern_id
        AND role = 'INTERN'
    ) THEN
      RAISE EXCEPTION 'invalid mentorship roles';
    END IF;

  ELSE

    -- New mentorship assignments must always have
    -- valid mentor and intern profiles.
    IF NOT EXISTS (
      SELECT 1
      FROM public."Profiles"
      WHERE id = NEW.mentor_id
        AND role = 'MENTOR'
    )
    OR NOT EXISTS (
      SELECT 1
      FROM public."Profiles"
      WHERE id = NEW.intern_id
        AND role = 'INTERN'
    ) THEN
      RAISE EXCEPTION 'invalid mentorship roles';
    END IF;

  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;
