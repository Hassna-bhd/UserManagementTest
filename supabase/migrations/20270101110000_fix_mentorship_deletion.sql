
BEGIN;

CREATE OR REPLACE FUNCTION public.preserve_mentorship_history()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN

    -- Cohort and assignment start date remain immutable.
    IF NEW.cohort_id IS DISTINCT FROM OLD.cohort_id
       OR NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
      RAISE EXCEPTION
        'mentorship identity is immutable; end it and create a new assignment'
        USING ERRCODE = '23514';
    END IF;

    -- Mentor may become NULL only when their profile
    -- has already been deleted.
    IF NEW.mentor_id IS DISTINCT FROM OLD.mentor_id THEN
      IF NOT (
        NEW.mentor_id IS NULL
        AND NOT EXISTS (
          SELECT 1
          FROM public."Profiles"
          WHERE id = OLD.mentor_id
        )
      ) THEN
        RAISE EXCEPTION
          'mentorship identity is immutable; end it and create a new assignment'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    -- Intern may become NULL only when their profile
    -- has already been deleted.
    IF NEW.intern_id IS DISTINCT FROM OLD.intern_id THEN
      IF NOT (
        NEW.intern_id IS NULL
        AND NOT EXISTS (
          SELECT 1
          FROM public."Profiles"
          WHERE id = OLD.intern_id
        )
      ) THEN
        RAISE EXCEPTION
          'mentorship identity is immutable; end it and create a new assignment'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    IF OLD.status = 'ENDED'
       AND (
         NEW.status IS DISTINCT FROM OLD.status
         OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
       ) THEN
      RAISE EXCEPTION
        'ended mentorship history is immutable'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF NEW.status = 'ENDED' AND NEW.ends_at IS NULL THEN
    NEW.ends_at := CURRENT_DATE;
  END IF;

  IF NEW.ends_at IS NOT NULL AND NEW.ends_at < NEW.starts_at THEN
    RAISE EXCEPTION
      'mentorship end date precedes start date'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;
