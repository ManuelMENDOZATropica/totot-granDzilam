import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { User } from '../models/user.model';
import { findUserByEmail, findUserById } from '../services/users.service';
import { signAuthToken } from '../utils/jwt';
import { HttpError } from '../utils/errors';
import { verifyPasswordAsync } from '../utils/password';
import { clearAuthCookie, setAuthCookie } from '../utils/cookies';

const loginSchema = z.object({
  email: z.string().email('Correo electrónico inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

const mapUser = (user: User) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
});

export const loginController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await findUserByEmail(email);
    if (!user) {
      throw new HttpError(401, 'Credenciales inválidas');
    }

    const isValid = await verifyPasswordAsync(password, user.passwordHash);
    if (!isValid) {
      throw new HttpError(401, 'Credenciales inválidas');
    }

    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    // R2 — La sesión viaja en una cookie httpOnly. El token ya NO se devuelve en el
    // cuerpo: si lo hiciera, el frontend podría volver a guardarlo en localStorage y
    // estaríamos igual que antes.
    setAuthCookie(res, token);
    res.json({ user: mapUser(user) });
  } catch (error) {
    next(error);
  }
};

export const meController = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new HttpError(401, 'No autorizado');
    }

    const user = await findUserById(req.user.sub);
    if (!user) {
      throw new HttpError(401, 'No autorizado');
    }

    res.json(mapUser(user));
  } catch (error) {
    next(error);
  }
};

export const logoutController = (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.status(204).send();
};
