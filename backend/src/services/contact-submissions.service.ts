import { newId, query } from '../config/database';
import type { ContactSubmission } from '../models/contact-submission.model';
import { findUserById } from './users.service';
import { HttpError } from '../utils/errors';

export interface ContactSubmissionDTO {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  interes: string;
  assignedTo: { id: string; name: string; email: string } | null;
  createdAt: string;
}

type ContactSubmissionRecord = Omit<ContactSubmission, 'updatedAt'> & {
  userId: string | null;
  userName: string | null;
  userEmail: string | null;
};

const SELECT = `SELECT c.id, c.nombre, c.correo, c.telefono, c.interes, c.assigned_to AS "assignedTo",
    c.created_at AS "createdAt", u.id AS "userId", u.name AS "userName", u.email AS "userEmail"
  FROM contact_submissions c LEFT JOIN users u ON u.id = c.assigned_to`;

const toDto = (submission: ContactSubmissionRecord): ContactSubmissionDTO => ({
  id: submission.id,
  nombre: submission.nombre,
  correo: submission.correo,
  telefono: submission.telefono,
  interes: submission.interes,
  assignedTo: submission.userId
    ? { id: submission.userId, name: submission.userName ?? '', email: submission.userEmail ?? '' }
    : null,
  createdAt: submission.createdAt.toISOString(),
});

const findById = async (id: string): Promise<ContactSubmissionDTO | null> => {
  const [found] = await query<ContactSubmissionRecord>(`${SELECT} WHERE c.id = $1`, [id]);
  return found ? toDto(found) : null;
};

export const createContactSubmission = async (input: {
  nombre: string;
  correo: string;
  telefono: string;
  interes: string;
}): Promise<ContactSubmissionDTO> => {
  const id = newId();
  await query(
    `INSERT INTO contact_submissions (id, nombre, correo, telefono, interes) VALUES ($1, $2, $3, $4, $5)`,
    [id, input.nombre.trim(), input.correo.toLowerCase().trim(), input.telefono.trim(), input.interes.trim()],
  );
  return (await findById(id)) as ContactSubmissionDTO;
};

export const listContactSubmissionsForAdmin = async (): Promise<ContactSubmissionDTO[]> =>
  (await query<ContactSubmissionRecord>(`${SELECT} ORDER BY c.created_at DESC, c.id`)).map(toDto);

export const listContactSubmissionsForUser = async (userId: string): Promise<ContactSubmissionDTO[]> => {
  const submissions = await query<ContactSubmissionRecord>(
    `${SELECT} WHERE c.assigned_to = $1 ORDER BY c.created_at DESC, c.id`,
    [userId],
  );
  return submissions.map((submission) => ({ ...toDto(submission), assignedTo: null }));
};

export const assignContactSubmission = async (
  submissionId: string,
  assignedTo: string | null,
): Promise<ContactSubmissionDTO> => {
  if (assignedTo && !(await findUserById(assignedTo))) {
    throw new HttpError(404, 'El usuario asignado no existe');
  }

  await query('UPDATE contact_submissions SET assigned_to = $2, updated_at = now() WHERE id = $1', [
    submissionId,
    assignedTo,
  ]);

  const updated = await findById(submissionId);
  if (!updated) {
    throw new HttpError(404, 'Registro de contacto no encontrado');
  }
  return updated;
};

/**
 * C6 — Faltaba por completo. Lotes y usuarios tenían CRUD entero; los contactos solo se
 * podían listar y asignar, así que el spam que entrara por el formulario público se
 * quedaba en el CRM para siempre sin forma de quitarlo desde la interfaz.
 */
export const deleteContactSubmission = async (submissionId: string): Promise<void> => {
  const deleted = await query('DELETE FROM contact_submissions WHERE id = $1 RETURNING id', [submissionId]);
  if (!deleted.length) {
    throw new HttpError(404, 'Registro de contacto no encontrado');
  }
};
