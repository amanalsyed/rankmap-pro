-- Already in production, where it was created by hand. Added here so a fresh install matches.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_unique_idx ON public.profiles (email) WHERE email IS NOT NULL;
