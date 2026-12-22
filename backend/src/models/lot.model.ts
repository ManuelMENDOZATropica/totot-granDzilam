export type LotEstado = 'disponible' | 'vendido' | 'apartado';

export interface Lot {
  id: string;
  identifier: string;
  superficieM2: number;
  precio: number;
  estado: LotEstado;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}
