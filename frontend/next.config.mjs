/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // El sitio se publica como archivos estáticos (Static Site de Render): no hay servidor.
  output: 'export',
  images: {
    // Sin servidor no existe /_next/image. Los tamaños se generan antes de compilar en
    // scripts/optimizar-imagenes.mjs, que lee estas mismas listas.
    loader: 'custom',
    loaderFile: './src/lib/imageLoader.ts',
    deviceSizes: [640, 1080, 1920, 3840],
    imageSizes: [64, 200, 384],
  },
};

export default nextConfig;
