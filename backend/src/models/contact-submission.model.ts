export interface ContactSubmission {
  id: string;
  nombre: string;
  correo: string;
  telefono: string;
  interes: string;
  assignedTo: string | null;
  createdAt: Date;
  updatedAt: Date;
}
