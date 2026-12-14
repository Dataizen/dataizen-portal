/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // mapshaper (normalisation géo côté serveur) utilise des modules Node natifs et ne doit pas
  // être bundlé par webpack : il est requis au runtime depuis node_modules.
  serverExternalPackages: ['mapshaper'],
};

export default nextConfig;
