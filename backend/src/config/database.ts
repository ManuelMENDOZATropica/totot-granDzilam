import { randomUUID } from 'crypto';
import { Pool, type QueryResultRow } from 'pg';
import { logger } from '../utils/logger';
import { loadEnv } from './env';
import { SCHEMA_SQL } from './schema';
import { initializeSeedData } from '../seed';

const RETRY_MS = 5000;

let pool: Pool | null = null;
let lista = false;

const getPool = (): Pool => {
  if (!pool) {
    pool = new Pool({
      connectionString: loadEnv().DATABASE_URL,
      max: 5,
      // Falla rápido si la base no responde, en vez de dejar colgada la petición.
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
    });
    // Sin este listener, una conexión ociosa que se corta tumba el proceso completo.
    pool.on('error', (error) => logger.warn('Conexión a Postgres interrumpida', error.message));
  }
  return pool;
};

export const query = async <T extends QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> =>
  (await getPool().query<T>(sql, params)).rows;

export const newId = () => randomUUID();

/** Violación de un índice único: dos peticiones simultáneas crearon el mismo registro. */
export const isUniqueViolation = (error: unknown) => (error as { code?: string } | null)?.code === '23505';

/** true cuando el esquema ya está aplicado y se puede escribir. */
export const isDatabaseReady = () => lista;

export const pingDatabase = async (): Promise<boolean> => {
  if (!lista) return false;
  try {
    await query('SELECT 1');
    return true;
  } catch {
    return false;
  }
};

/** Reintenta hasta lograrlo: si la base arranca después que la API, se recupera sola. */
export const connectDatabase = async (): Promise<void> => {
  while (!lista) {
    try {
      await query(SCHEMA_SQL);
      lista = true;
      logger.info('Connected to Postgres');
    } catch (error) {
      logger.warn('Failed to connect to Postgres. Retrying.', (error as Error).message);
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
  await initializeSeedData();
};

export const closeDatabase = async () => {
  await pool?.end();
  pool = null;
  lista = false;
};
