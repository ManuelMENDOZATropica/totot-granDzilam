import { HttpError } from '../utils/errors';
import { isUniqueViolation, newId, query } from '../config/database';
import type { User, UserRole } from '../models/user.model';
import { hashPasswordAsync } from '../utils/password';

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

interface CreateUserInput {
  email: string;
  name: string;
  password: string;
  role: UserRole;
}

interface UpdateUserInput {
  email?: string;
  name?: string;
  password?: string;
  role?: UserRole;
}

const COLUMNS = `id, email, name, password_hash AS "passwordHash", role,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const normalizeEmail = (email: string) => email.toLowerCase().trim();

const toDto = (user: User): UserDTO => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  createdAt: user.createdAt.toISOString(),
  updatedAt: user.updatedAt.toISOString(),
});

export const findUserById = async (id: string): Promise<User | null> =>
  (await query<User>(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]))[0] ?? null;

export const findUserByEmail = async (email: string): Promise<User | null> =>
  (await query<User>(`SELECT ${COLUMNS} FROM users WHERE email = $1`, [normalizeEmail(email)]))[0] ?? null;

export const listUsers = async (): Promise<UserDTO[]> =>
  (await query<User>(`SELECT ${COLUMNS} FROM users ORDER BY created_at DESC, id`)).map(toDto);

const rethrowDuplicate = (error: unknown): never => {
  if (isUniqueViolation(error)) {
    throw new HttpError(409, 'Ya existe un usuario con ese correo');
  }
  throw error;
};

export const createUser = async ({ email, name, password, role }: CreateUserInput): Promise<UserDTO> => {
  if (await findUserByEmail(email)) {
    throw new HttpError(409, 'Ya existe un usuario con ese correo');
  }

  const passwordHash = await hashPasswordAsync(password);
  const [created] = await query<User>(
    `INSERT INTO users (id, email, name, password_hash, role)
     VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
    [newId(), normalizeEmail(email), name.trim(), passwordHash, role],
  ).catch(rethrowDuplicate);

  return toDto(created);
};

export const updateUser = async (id: string, payload: UpdateUserInput): Promise<UserDTO> => {
  const passwordHash = payload.password ? await hashPasswordAsync(payload.password) : null;

  const [updated] = await query<User>(
    `UPDATE users SET
       email = COALESCE($2, email),
       name = COALESCE($3, name),
       role = COALESCE($4, role),
       password_hash = COALESCE($5, password_hash),
       updated_at = now()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [
      id,
      payload.email ? normalizeEmail(payload.email) : null,
      payload.name ? payload.name.trim() : null,
      payload.role ?? null,
      passwordHash,
    ],
  ).catch(rethrowDuplicate);

  if (!updated) {
    throw new HttpError(404, 'Usuario no encontrado');
  }

  return toDto(updated);
};

export const deleteUser = async (id: string): Promise<void> => {
  const deleted = await query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
  if (!deleted.length) {
    throw new HttpError(404, 'Usuario no encontrado');
  }
};
