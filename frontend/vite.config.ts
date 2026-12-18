import path from 'path';
import { defineConfig, type Plugin, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiTarget = process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:3000';
// `dev:prod` da brauzer Origin'i (localhost:5173) production CORS da yo'q —
// proxy uni olib tashlaydi (server→server so'rov). Lokal backendda kerak emas.
const remoteApi = !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(
  apiTarget,
);

function stripLocalOrigin(): ProxyOptions['configure'] {
  if (!remoteApi) return undefined;
  return (proxy) => {
    proxy.on('proxyReq', (proxyReq) => {
      proxyReq.removeHeader('origin');
      proxyReq.removeHeader('referer');
    });
  };
}

const apiProxy: ProxyOptions = {
  target: apiTarget,
  changeOrigin: true,
  // Backend `trust proxy` bilan ishlaydi va IP ni X-Forwarded-For dan
  // oladi. Prod'da uni nginx qo'yadi; lokal ishlashda esa proxy qo'ymasa
  // jurnalga IP tushmasdi. `xfwd` shu farqni yo'q qiladi.
  xfwd: true,
  configure: stripLocalOrigin(),
};

/**
 * Uslublar fayli `<head>` da bo'lsa, brauzer uni (va undagi shriftni) kutib hech
 * narsa chizmaydi — `index.html` dagi ochilish ekrani ham kechikardi. Havola
 * ekrandan KEYIN qo'yiladi: logo darhol chiqadi, dastur esa uslubni kutadi.
 */
function cssAfterSplash(): Plugin {
  return {
    name: 'css-after-splash',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const links = html.match(/<link rel="stylesheet"[^>]*>/g) ?? [];
        const anchor = '<div id="root"></div>';
        if (!links.length || !html.includes(anchor)) {
          throw new Error('css-after-splash: index.html tuzilishi o‘zgargan');
        }
        const rest = links.reduce((h, link) => h.replace(link, ''), html);
        return rest.replace(anchor, () => `${links.join('\n    ')}\n    ${anchor}`);
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cssAfterSplash()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        ...apiProxy,
        rewrite: (p) => p.replace(/^\/api/, ''),
      },
      '/uploads': apiProxy,
    },
  },
});
