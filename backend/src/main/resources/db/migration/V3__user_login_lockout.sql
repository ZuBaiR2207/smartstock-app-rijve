-- Sign-in lockout: too many wrong passwords lock the account for a while instead of
-- letting a script keep guessing. Reset on a successful sign-in or a password change.

ALTER TABLE users
  ADD COLUMN failed_login_attempts INT NOT NULL DEFAULT 0
    CONSTRAINT chk_failed_login_attempts CHECK (failed_login_attempts >= 0),
  ADD COLUMN locked_until TIMESTAMPTZ;
