-- Add optional biography field to users for public player profiles
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';
