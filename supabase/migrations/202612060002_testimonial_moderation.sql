-- This flag is provisioned by an operator, never by registration or profile updates.
ALTER TABLE fitlife.users ADD COLUMN is_admin boolean NOT NULL DEFAULT false;
