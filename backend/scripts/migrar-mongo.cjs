/**
 * Trae los datos de la base MongoDB anterior a Postgres. Uso único.
 *
 *   MONGO_URI=... node scripts/migrar-mongo.cjs respaldar <carpeta>
 *   DATABASE_URL=... node scripts/migrar-mongo.cjs importar <carpeta>
 *
 * `respaldar` solo lee de Mongo y guarda cada colección en JSON. `importar` corre en una
 * transacción y se puede repetir: conserva los id originales y no borra nada, así que los
 * contactos que ya hayan entrado por el sitio nuevo se quedan.
 * `importar <carpeta> --sin-archivos` deja fuera el base64 de las imágenes generadas.
 * El respaldo trae datos personales: guardarlo fuera del repositorio.
 */
const fs = require('fs');
const path = require('path');
const { EJSON } = require('bson');

const COLECCIONES = ['users', 'lots', 'financesettings', 'contactsubmissions', 'imagineimages'];
const [accion, carpeta, opcion] = process.argv.slice(2);

const exigir = (nombre) => {
  if (!process.env[nombre]) throw new Error(`Falta la variable ${nombre}`);
  return process.env[nombre];
};

const respaldar = async () => {
  const { MongoClient } = require('mongodb');
  const cliente = new MongoClient(exigir('MONGO_URI'), { serverSelectionTimeoutMS: 15000 });
  try {
    await cliente.connect();
    const db = cliente.db();
    fs.mkdirSync(carpeta, { recursive: true, mode: 0o700 });
    const existentes = (await db.listCollections().toArray()).map((c) => c.name);
    console.log('Base:', db.databaseName, '| colecciones:', existentes.join(', ') || '(ninguna)');
    for (const nombre of COLECCIONES) {
      const docs = await db.collection(nombre).find().toArray();
      fs.writeFileSync(path.join(carpeta, `${nombre}.json`), EJSON.stringify(docs, { relaxed: true }), { mode: 0o600 });
      console.log(`  ${nombre}: ${docs.length}`);
    }
  } finally {
    await cliente.close();
  }
};

const importar = async () => {
  const { Client } = require('pg');
  const { SCHEMA_SQL } = require('../dist/config/schema');
  const leer = (n) => EJSON.parse(fs.readFileSync(path.join(carpeta, `${n}.json`), 'utf8'), { relaxed: true });
  const d = Object.fromEntries(COLECCIONES.map((n) => [n, leer(n)]));
  if (!d.users.length && !d.lots.length) throw new Error('El respaldo está vacío: no se importa nada');

  const pg = new Client({ connectionString: exigir('DATABASE_URL') });
  await pg.connect();
  const fechas = (x) => [x.createdAt ?? new Date(), x.updatedAt ?? x.createdAt ?? new Date()];
  try {
    await pg.query('BEGIN');
    await pg.query(SCHEMA_SQL);

    // El conflicto por correo o identificador es con la semilla: gana el registro original.
    for (const u of d.users)
      await pg.query(
        `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (email) DO UPDATE SET id = excluded.id, name = excluded.name, password_hash = excluded.password_hash,
           role = excluded.role, created_at = excluded.created_at, updated_at = excluded.updated_at`,
        [String(u._id), u.email, u.name, u.passwordHash, u.role ?? 'viewer', ...fechas(u)],
      );
    for (const l of d.lots)
      await pg.query(
        `INSERT INTO lots (id, identifier, superficie_m2, precio, estado, orden, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (identifier) DO UPDATE SET id = excluded.id, superficie_m2 = excluded.superficie_m2, precio = excluded.precio,
           estado = excluded.estado, orden = excluded.orden, created_at = excluded.created_at, updated_at = excluded.updated_at`,
        [String(l._id), l.identifier, l.superficieM2, l.precio, l.estado ?? 'disponible', l.order ?? 0, ...fechas(l)],
      );

    const f = d.financesettings[0];
    if (f) {
      await pg.query('INSERT INTO finance_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
      await pg.query(
        `UPDATE finance_settings SET min_enganche = COALESCE($1, min_enganche), max_enganche = COALESCE($2, max_enganche),
           default_enganche = COALESCE($3, default_enganche), min_meses = COALESCE($4, min_meses), max_meses = COALESCE($5, max_meses),
           default_meses = COALESCE($6, default_meses), interes = COALESCE($7, interes), tipo_interes = COALESCE($8, tipo_interes),
           paso_mensualidad = COALESCE($9, paso_mensualidad), mensualidad_cerrada = COALESCE($10, mensualidad_cerrada)`,
        [f.minEnganche, f.maxEnganche, f.defaultEnganche, f.minMeses, f.maxMeses, f.defaultMeses, f.interes,
          f.tipoInteres, f.pasoMensualidad, f.mensualidadCerrada].map((v) => v ?? null),
      );
    }

    const usuarios = new Set(d.users.map((u) => String(u._id)));
    for (const c of d.contactsubmissions) {
      // En Mongo podía quedar asignado a un usuario ya borrado; aquí pasa a «sin asignar».
      const asignado = c.assignedTo && usuarios.has(String(c.assignedTo)) ? String(c.assignedTo) : null;
      await pg.query(
        `INSERT INTO contact_submissions (id, nombre, correo, telefono, interes, assigned_to, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
        [String(c._id), c.nombre, c.correo, c.telefono, c.interes, asignado, ...fechas(c)],
      );
    }
    for (const i of d.imagineimages)
      await pg.query(
        `INSERT INTO imagine_images (id, prompt, prompt_visual, texto_inspirador, image_url, image_base64, size, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
        [String(i._id), i.prompt, i.promptVisual, i.textoInspirador, i.imageUrl ?? null, opcion === '--sin-archivos' ? null : i.imageBase64 ?? null, i.size, ...fechas(i)],
      );

    for (const [tabla, col] of [['users', 'users'], ['lots', 'lots'], ['contact_submissions', 'contactsubmissions'], ['imagine_images', 'imagineimages']]) {
      const ids = d[col].map((x) => String(x._id));
      const { rows: [r] } = await pg.query(
        `SELECT count(*)::int AS total, count(*) FILTER (WHERE id = ANY($1::text[]))::int AS importados FROM ${tabla}`, [ids]);
      console.log(`  ${tabla}: ${r.importados}/${ids.length} importados, ${r.total} en total`);
      if (r.importados !== ids.length) throw new Error(`Faltan registros en ${tabla}`);
    }
    await pg.query('COMMIT');
    console.log('Importación completa');
  } catch (error) {
    await pg.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await pg.end();
  }
};

const acciones = { respaldar, importar };
if (!acciones[accion] || !carpeta) {
  console.error('Uso: node scripts/migrar-mongo.cjs respaldar|importar <carpeta>');
  process.exit(1);
}
acciones[accion]().catch((error) => {
  console.error('Error:', error.message);
  process.exit(1);
});
