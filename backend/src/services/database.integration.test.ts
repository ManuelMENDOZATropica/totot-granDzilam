/**
 * Pruebas contra un Postgres real. Solo corren si TEST_DATABASE_URL apunta a una base
 * desechable: borran todas las tablas al empezar.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://localhost:5432/test';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:3000';
process.env.DEFAULT_ADMIN_PASSWORD = 'clave-de-prueba';
process.env.USE_MOCK_OPENAI = 'true';

import type { AddressInfo } from 'net';
import type { Server } from 'http';

const opts = { skip: url ? false : 'define TEST_DATABASE_URL para correrlas' };
let server: Server;
let base = '';
let cookie = '';

const api = async (method: string, path: string, body?: unknown, auth = true) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
};

before(async () => {
  if (!url) return;
  const db = await import('../config/database');
  await db.query('DROP TABLE IF EXISTS contact_submissions, imagine_images, finance_settings, lots, users');
  await db.connectDatabase();
  const { createApp } = await import('../app');
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

after(async () => {
  if (!url) return;
  server.close();
  await (await import('../config/database')).closeDatabase();
});

test('salud, lotes y ajustes públicos', opts, async () => {
  assert.equal((await api('GET', '/health')).status, 200);
  const lots = await api('GET', '/lots', undefined, false);
  assert.equal(lots.body.total, 13);
  assert.equal(lots.body.items[0].id, 'Lote 13');
  assert.equal(lots.body.items[0].precio, 13040767.5);
  assert.equal((await api('GET', '/finance-settings')).body.defaultMeses, 36);
  const sim = await api('POST', '/finance/simulate', { lotIds: ['Lote 12'], porcentajeEnganche: 30, meses: 36 });
  assert.equal(sim.status, 200);
});

test('login y permisos', opts, async () => {
  assert.equal((await api('GET', '/admin/lots', undefined, false)).status, 401);
  assert.equal((await api('POST', '/auth/login', { email: 'manu@totot.mx', password: 'mala' })).status, 401);
  const ok = await api('POST', '/auth/login', { email: 'MANU@totot.mx', password: 'clave-de-prueba' });
  assert.equal(ok.status, 200);
  cookie = (ok.headers.get('set-cookie') ?? '').split(';')[0];
  assert.equal((await api('GET', '/auth/me')).body.role, 'admin');
});

test('alta, edición, duplicado y baja de lotes', opts, async () => {
  const lote = { identifier: ' Lote X ', superficieM2: 10.5, precio: 100, estado: 'disponible' };
  const creado = await api('POST', '/admin/lots', lote);
  assert.equal(creado.status, 201);
  assert.equal(creado.body.identifier, 'Lote X');
  assert.equal((await api('POST', '/admin/lots', lote)).status, 409);
  const ruta = `/admin/lots/${creado.body.id}`;
  assert.equal((await api('PATCH', ruta, { identifier: 'Lote 1' })).status, 409);
  const editado = await api('PATCH', ruta, { precio: 0, estado: 'apartado' });
  assert.equal(editado.body.precio, 0);
  assert.equal(editado.body.estado, 'apartado');
  assert.equal(editado.body.superficieM2, 10.5);
  assert.equal((await api('DELETE', ruta)).status, 204);
  assert.equal((await api('DELETE', ruta)).status, 404);
});

test('contactos y usuarios: asignar, ver los propios y borrar', opts, async () => {
  const contacto = { nombre: "O'Brien", correo: 'Ana@Ejemplo.com', telefono: '555', interes: 'Lote 12' };
  const c = await api('POST', '/contact-submissions', contacto, false);
  assert.equal(c.status, 201);
  assert.equal(c.body.correo, 'ana@ejemplo.com');
  const nuevo = { email: 'v@ejemplo.com', name: 'Vendedor', password: '12345678', role: 'viewer' };
  const u = await api('POST', '/admin/users', nuevo);
  assert.equal(u.status, 201);
  assert.equal(u.body.passwordHash, undefined);
  assert.equal((await api('POST', '/admin/users', nuevo)).status, 409);

  const ruta = `/admin/contact-submissions/${c.body.id}`;
  const service = await import('./contact-submissions.service');
  assert.equal((await service.assignContactSubmission(c.body.id, u.body.id)).assignedTo?.name, 'Vendedor');
  assert.equal((await service.listContactSubmissionsForUser(u.body.id)).length, 1);
  await assert.rejects(service.assignContactSubmission(c.body.id, 'no-existe'), /no existe/);

  assert.equal((await api('DELETE', `/admin/users/${u.body.id}`)).status, 204);
  const lista = await api('GET', '/admin/contact-submissions');
  assert.equal(lista.body.items[0].assignedTo, null);
  assert.equal((await api('DELETE', ruta)).status, 204);
});

test('los ajustes se guardan y la semilla no los pisa', opts, async () => {
  const settings = await import('./settings.service');
  await settings.updateFinanceSettings({ interes: 12.5, tipoInteres: 'anual' });
  const { connectDatabase } = await import('../config/database');
  await connectDatabase();
  const s = await settings.getFinanceSettings();
  assert.equal(s.interes, 12.5);
  assert.equal(s.tipoInteres, 'anual');
  assert.equal(s.maxMeses, 60);
});
