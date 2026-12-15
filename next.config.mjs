/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // mapshaper (normalisation géo côté serveur) utilise des modules Node natifs et ne doit pas
  // être bundlé par webpack : il est requis au runtime depuis node_modules.
  serverExternalPackages: ['mapshaper'],
  // /app sert l'application territoriale (ProtoApp) via la route /ici2050, sans creer
  // de dossier app/app/ : un segment de route litteral "app" entre en collision avec
  // la racine app/page.js sous Next (la racine se mettait a rendre l'app). La reecriture
  // evite cette collision : la racine reste le site, /app et /ici2050 servent l'appli.
  async rewrites() {
    return [{ source: '/app', destination: '/ici2050' }];
  },
};

export default nextConfig;
