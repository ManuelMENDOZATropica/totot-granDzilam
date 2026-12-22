import { Request, Response } from 'express';
import { pingDatabase } from '../config/database';

/**
 * R3 — Consulta la base de verdad en cada llamada. Antes devolvía siempre {status:'ok'} y
 * el badge del frontend se pintaba verde con la base caída.
 */
export const getHealth = async (_req: Request, res: Response) => {
  const conectado = await pingDatabase();

  res.status(conectado ? 200 : 503).json({
    status: conectado ? 'ok' : 'degraded',
    database: conectado ? 'conectado' : 'desconectado',
    timestamp: new Date().toISOString(),
  });
};
