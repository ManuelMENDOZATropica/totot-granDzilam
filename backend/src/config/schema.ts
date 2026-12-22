/**
 * Esquema de Postgres. Se aplica en cada arranque y es idempotente.
 *
 * Los id son TEXT a propósito: los registros que vienen de la base anterior conservan su
 * identificador, y con él las asignaciones de contactos a usuarios.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'editor', 'viewer')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lots (
  id            TEXT PRIMARY KEY,
  identifier    TEXT NOT NULL UNIQUE,
  superficie_m2 DOUBLE PRECISION NOT NULL CHECK (superficie_m2 >= 0),
  precio        DOUBLE PRECISION NOT NULL CHECK (precio >= 0),
  estado        TEXT NOT NULL DEFAULT 'disponible' CHECK (estado IN ('disponible', 'vendido', 'apartado')),
  orden         INTEGER NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Una sola fila: la configuración del cotizador es global.
CREATE TABLE IF NOT EXISTS finance_settings (
  id                  INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  min_enganche        DOUBLE PRECISION NOT NULL DEFAULT 10,
  max_enganche        DOUBLE PRECISION NOT NULL DEFAULT 80,
  default_enganche    DOUBLE PRECISION NOT NULL DEFAULT 30,
  min_meses           DOUBLE PRECISION NOT NULL DEFAULT 6,
  max_meses           DOUBLE PRECISION NOT NULL DEFAULT 60,
  default_meses       DOUBLE PRECISION NOT NULL DEFAULT 36,
  interes             DOUBLE PRECISION NOT NULL DEFAULT 0,
  tipo_interes        TEXT NOT NULL DEFAULT 'total' CHECK (tipo_interes IN ('total', 'anual')),
  paso_mensualidad    DOUBLE PRECISION NOT NULL DEFAULT 1000,
  mensualidad_cerrada DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contact_submissions (
  id          TEXT PRIMARY KEY,
  nombre      TEXT NOT NULL,
  correo      TEXT NOT NULL,
  telefono    TEXT NOT NULL,
  interes     TEXT NOT NULL,
  assigned_to TEXT REFERENCES users (id) ON UPDATE CASCADE ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contact_submissions_created_at_idx ON contact_submissions (created_at DESC);
CREATE INDEX IF NOT EXISTS contact_submissions_assigned_to_idx ON contact_submissions (assigned_to);

CREATE TABLE IF NOT EXISTS imagine_images (
  id               TEXT PRIMARY KEY,
  prompt           TEXT NOT NULL,
  prompt_visual    TEXT NOT NULL,
  texto_inspirador TEXT NOT NULL,
  image_url        TEXT,
  image_base64     TEXT,
  size             TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS imagine_images_created_at_idx ON imagine_images (created_at DESC);
`;
