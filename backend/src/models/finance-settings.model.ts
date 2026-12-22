export interface FinanceSettings {
  minEnganche: number;
  maxEnganche: number;
  defaultEnganche: number;
  minMeses: number;
  maxMeses: number;
  defaultMeses: number;
  interes: number;
  /** Cómo se lee `interes`: 'total' (recargo único, comportamiento histórico) o 'anual'. */
  tipoInteres: 'total' | 'anual';
  pasoMensualidad: number;
  mensualidadCerrada: number;
  createdAt: Date;
  updatedAt: Date;
}
