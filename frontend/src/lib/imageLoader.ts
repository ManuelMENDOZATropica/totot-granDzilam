import type { ImageLoaderProps } from 'next/image';

/** Apunta a las versiones que genera scripts/optimizar-imagenes.mjs. */
export default function imageLoader({ src, width }: ImageLoaderProps): string {
  // Las imágenes de «Imagina tu proyecto» llegan de la API o en base64: van tal cual.
  if (!src.startsWith('/assets/') || !/\.(webp|png|jpe?g)$/i.test(src)) return src;
  return `/_opt${encodeURI(decodeURI(src))}.${width}.webp`;
}
