import { query } from '../config/database';

export interface FinanceSettingsDTO {
  minEnganche: number;
  maxEnganche: number;
  defaultEnganche: number;
  minMeses: number;
  maxMeses: number;
  defaultMeses: number;
  interes: number;
  tipoInteres: 'total' | 'anual';
  pasoMensualidad: number;
  mensualidadCerrada: number;
}

const DEFAULT_SETTINGS: FinanceSettingsDTO = {
  minEnganche: 10,
  maxEnganche: 80,
  defaultEnganche: 30,
  minMeses: 6,
  maxMeses: 60,
  defaultMeses: 36,
  interes: 0,
  tipoInteres: 'total',
  pasoMensualidad: 1000,
  mensualidadCerrada: 0,
};

const COLUMN: Record<keyof FinanceSettingsDTO, string> = {
  minEnganche: 'min_enganche',
  maxEnganche: 'max_enganche',
  defaultEnganche: 'default_enganche',
  minMeses: 'min_meses',
  maxMeses: 'max_meses',
  defaultMeses: 'default_meses',
  interes: 'interes',
  tipoInteres: 'tipo_interes',
  pasoMensualidad: 'paso_mensualidad',
  mensualidadCerrada: 'mensualidad_cerrada',
};

const FIELDS = Object.keys(COLUMN) as (keyof FinanceSettingsDTO)[];
const SELECT_COLUMNS = FIELDS.map((field) => `${COLUMN[field]} AS "${field}"`).join(', ');

export const getFinanceSettings = async (): Promise<FinanceSettingsDTO> => {
  const [settings] = await query<FinanceSettingsDTO>(`SELECT ${SELECT_COLUMNS} FROM finance_settings`);
  return settings ?? DEFAULT_SETTINGS;
};

export const updateFinanceSettings = async (
  payload: Partial<FinanceSettingsDTO>,
): Promise<FinanceSettingsDTO> => {
  await query('INSERT INTO finance_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');

  // Los nombres de columna salen de la lista fija de arriba, nunca de lo que manda el cliente.
  const fields = FIELDS.filter((field) => payload[field] !== undefined);
  if (fields.length) {
    await query(
      `UPDATE finance_settings
       SET ${fields.map((field, i) => `${COLUMN[field]} = $${i + 1}`).join(', ')}, updated_at = now()`,
      fields.map((field) => payload[field]),
    );
  }

  return getFinanceSettings();
};
