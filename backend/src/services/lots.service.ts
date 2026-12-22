import { isUniqueViolation, newId, query } from '../config/database';
import type { Lot, LotEstado } from '../models/lot.model';
import { HttpError } from '../utils/errors';

export interface PublicLot {
  id: string;
  superficieM2: number;
  precio: number;
  estado: LotEstado;
  order: number;
}

export interface AdminLot {
  id: string; // database identifier
  identifier: string; // public-facing identifier
  superficieM2: number;
  precio: number;
  estado: LotEstado;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type LotRecord = Lot;

const COLUMNS = `id, identifier, superficie_m2 AS "superficieM2", precio, estado, orden AS "order",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

const toPublicLot = (lot: LotRecord): PublicLot => ({
  id: lot.identifier,
  superficieM2: lot.superficieM2,
  precio: lot.precio,
  estado: lot.estado,
  order: lot.order ?? 0,
});

const toAdminLot = (lot: LotRecord): AdminLot => ({
  id: lot.id,
  identifier: lot.identifier,
  superficieM2: lot.superficieM2,
  precio: lot.precio,
  estado: lot.estado,
  order: lot.order ?? 0,
  createdAt: lot.createdAt.toISOString(),
  updatedAt: lot.updatedAt.toISOString(),
});

export const fetchLots = async (): Promise<PublicLot[]> => {
  const lots = await query<LotRecord>(`SELECT ${COLUMNS} FROM lots ORDER BY orden, created_at, id`);
  return lots.map(toPublicLot);
};

export const fetchAdminLots = async (): Promise<AdminLot[]> => {
  const lots = await query<LotRecord>(`SELECT ${COLUMNS} FROM lots ORDER BY orden, created_at, id`);
  return lots.map(toAdminLot);
};

interface LotPayload {
  identifier: string;
  superficieM2: number;
  precio: number;
  estado: LotEstado;
  order?: number;
}

const normalizeIdentifier = (identifier: string) => identifier.trim();

export const createLot = async (payload: LotPayload): Promise<AdminLot> => {
  try {
    const [created] = await query<LotRecord>(
      `INSERT INTO lots (id, identifier, superficie_m2, precio, estado, orden)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
      [
        newId(),
        normalizeIdentifier(payload.identifier),
        payload.superficieM2,
        payload.precio,
        payload.estado,
        payload.order ?? 0,
      ],
    );
    return toAdminLot(created);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'Ya existe un lote con ese identificador');
    }
    throw error;
  }
};

export const updateLot = async (id: string, payload: Partial<LotPayload>): Promise<AdminLot> => {
  try {
    const [updated] = await query<LotRecord>(
      `UPDATE lots SET
         identifier = COALESCE($2, identifier),
         superficie_m2 = COALESCE($3, superficie_m2),
         precio = COALESCE($4, precio),
         estado = COALESCE($5, estado),
         orden = COALESCE($6, orden),
         updated_at = now()
       WHERE id = $1 RETURNING ${COLUMNS}`,
      [
        id,
        payload.identifier ? normalizeIdentifier(payload.identifier) : null,
        payload.superficieM2 ?? null,
        payload.precio ?? null,
        payload.estado ?? null,
        payload.order ?? null,
      ],
    );

    if (!updated) {
      throw new HttpError(404, 'Lote no encontrado');
    }
    return toAdminLot(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, 'Ya existe otro lote con ese identificador');
    }
    throw error;
  }
};

export const deleteLot = async (id: string): Promise<void> => {
  const deleted = await query('DELETE FROM lots WHERE id = $1 RETURNING id', [id]);
  if (!deleted.length) {
    throw new HttpError(404, 'Lote no encontrado');
  }
};

export const findLotsByIdentifiers = async (identifiers: string[]): Promise<LotRecord[]> => {
  if (!identifiers.length) {
    return [];
  }

  return query<LotRecord>(`SELECT ${COLUMNS} FROM lots WHERE identifier = ANY($1::text[])`, [
    identifiers.map((value) => value.trim()),
  ]);
};
