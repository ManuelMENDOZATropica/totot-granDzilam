// Genera en public/_opt cada imagen de public/assets en los anchos que pide next/image.
import { mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import config from '../next.config.mjs';

const publico = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const destino = path.join(publico, '_opt');
const anchos = [...config.images.imageSizes, ...config.images.deviceSizes];

await rm(destino, { recursive: true, force: true });
const archivos = (await readdir(path.join(publico, 'assets'), { recursive: true })).filter((f) =>
  /\.(webp|png|jpe?g)$/i.test(f),
);

for (const archivo of archivos) {
  const salida = path.join(destino, 'assets', archivo);
  await mkdir(path.dirname(salida), { recursive: true });
  for (const ancho of anchos) {
    await sharp(path.join(publico, 'assets', archivo))
      .rotate()
      .resize({ width: ancho, withoutEnlargement: true })
      .webp({ quality: 75 })
      .toFile(`${salida}.${ancho}.webp`);
  }
}
console.log(`${archivos.length} imágenes × ${anchos.length} anchos`);
