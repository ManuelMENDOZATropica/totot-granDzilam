import { newId, query } from '../config/database';
import { loadEnv } from '../config/env';
import { lotsMock } from '../data/lots.mock';
import { findUserByEmail } from '../services/users.service';
import { logger } from '../utils/logger';
import { hashPassword } from '../utils/password';

const ADMIN_EMAIL = 'manu@totot.mx';
const ADMIN_NAME = 'Manu';

const ensureFinanceSettings = async () => {
  await query('INSERT INTO finance_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
};

const ensureLots = async () => {
  const [{ total }] = await query<{ total: number }>('SELECT count(*)::int AS total FROM lots');
  if (total > 0) {
    return;
  }

  logger.info('Seeding default lots');
  for (const [index, lot] of lotsMock.entries()) {
    await query(
      `INSERT INTO lots (id, identifier, superficie_m2, precio, estado, orden)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (identifier) DO NOTHING`,
      [newId(), lot.id, lot.superficieM2, lot.precio, lot.estado, index],
    );
  }
};

const ensureAdminUser = async () => {
  const existing = await findUserByEmail(ADMIN_EMAIL);

  if (!existing) {
    // Este repositorio es público: aquí no puede haber una contraseña por defecto.
    const password = loadEnv().DEFAULT_ADMIN_PASSWORD;
    if (!password) {
      logger.warn('Falta DEFAULT_ADMIN_PASSWORD: no se creó el usuario administrador');
      return;
    }
    await query(
      `INSERT INTO users (id, email, name, password_hash, role)
       VALUES ($1, $2, $3, $4, 'admin') ON CONFLICT (email) DO NOTHING`,
      [newId(), ADMIN_EMAIL, ADMIN_NAME, hashPassword(password)],
    );
    logger.info(`Default admin user created (${ADMIN_EMAIL})`);
    return;
  }

  if (existing.role !== 'admin') {
    await query(`UPDATE users SET role = 'admin', updated_at = now() WHERE id = $1`, [existing.id]);
    logger.info(`Existing user ${ADMIN_EMAIL} promoted to admin`);
  }
};

export const initializeSeedData = async () => {
  try {
    await ensureFinanceSettings();
  } catch (error) {
    logger.warn('Failed to ensure finance settings', error);
  }

  try {
    await ensureLots();
  } catch (error) {
    logger.warn('Failed to seed default lots', error);
  }

  try {
    await ensureAdminUser();
  } catch (error) {
    logger.warn('Failed to ensure default admin user', error);
  }
};
