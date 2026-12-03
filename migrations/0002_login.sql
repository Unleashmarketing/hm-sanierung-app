-- Fehlversuche beim Login (Schutz vor Durchprobieren des Passworts)
CREATE TABLE IF NOT EXISTS login_attempts (
  ip  TEXT NOT NULL,
  at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_ip ON login_attempts (ip, at);
