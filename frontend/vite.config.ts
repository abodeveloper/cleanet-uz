import path from 'path';
import { defineConfig, type ProxyOptions } from 'vite';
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

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
