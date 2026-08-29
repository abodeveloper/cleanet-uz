const path = require('node:path');
const fs = require('node:fs');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

const mobileRoot = __dirname;
const mobileSrc = path.resolve(__dirname, 'src');
const mobileModules = path.resolve(__dirname, 'node_modules');
const frontendSrc = path.resolve(__dirname, '../frontend/src');

/**
 * Web bilan ULASHILADIGAN qatlam.
 *
 * `frontend/src/modules/*` — domen qatlami: axios chaqiruvlari, zod sxemalari,
 * TypeScript tiplari va react-query hooklari. Unda DOM ham, react-router ham
 * yo'q, ya'ni React Native'da o'zgarishsiz ishlaydi. Nusxa ko'chirilmaydi:
 * backend shartnomasi o'zgarsa web va mobil BIR VAQTDA yangilanadi
 * (loyihaning «yagona haqiqat manbasi» qoidasi).
 *
 * Platformaga bog'liq qismlar (`@/api`, `@/lib`, `@/stores`, `@/i18n`,
 * `@/components`) esa mobil `src/` dan olinadi — u yerda axios mijozi
 * SecureStore bilan, toast esa RN bilan ishlaydi.
 *
 * Ikki istisno faylni mobilda IMPORT QILMANG (web'ga bog'langan):
 *   modules/auth/hooks/useAuthMutations.ts   — react-router-dom
 *   modules/notifications/hooks/useRealtimeStream.ts — import.meta + sonner
 * Shuning uchun ularni chiqaradigan barellar (`@/modules/auth`,
 * `@/modules/notifications`) o'rniga chuqur import qiling.
 */
const ALIASES = [
  ['@/modules', path.join(frontendSrc, 'modules')],
  ['@/schemas', path.join(frontendSrc, 'schemas')],
  ['@/api/types', path.join(frontendSrc, 'api', 'types')],
  ['@/api', path.join(mobileSrc, 'api')],
  ['@/i18n', path.join(mobileSrc, 'i18n')],
  ['@/lib', path.join(mobileSrc, 'lib')],
  ['@/stores', path.join(mobileSrc, 'stores')],
  ['@/components', path.join(mobileSrc, 'components')],
  ['~', mobileSrc],
  ['shared-locales', path.join(frontendSrc, 'i18n', 'locales')],
];

const EXTENSIONS = [
  '',
  '.native.ts',
  '.native.tsx',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.json',
];

function resolveAliased(target) {
  for (const extension of EXTENSIONS) {
    const candidate = `${target}${extension}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  for (const extension of EXTENSIONS.slice(1)) {
    const candidate = path.join(target, `index${extension}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

config.watchFolders = [...(config.watchFolders ?? []), frontendSrc];
config.resolver.nodeModulesPaths = [mobileModules];

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Web ikonkalari RN variantiga — ulashilgan modullar `lucide-react` yozadi.
  if (moduleName === 'lucide-react') {
    return context.resolveRequest(context, 'lucide-react-native', platform);
  }

  const alias = ALIASES.find(
    ([prefix]) => moduleName === prefix || moduleName.startsWith(`${prefix}/`),
  );

  if (alias) {
    const [prefix, root] = alias;
    const rest = moduleName.slice(prefix.length).replace(/^\//, '');
    const resolved = resolveAliased(rest ? path.join(root, rest) : root);
    if (resolved) return { type: 'sourceFile', filePath: resolved };
  }

  /**
   * Ulashilgan fayl `react` yoki `zod` kabi paketni so'rasa, Metro odatda
   * o'sha faylning yonidagi `frontend/node_modules` dan topadi — natijada
   * ilovada IKKI xil React bo'lib qoladi va hooklar ishlamaydi.
   * Shuning uchun bunday so'rovlar majburan mobil `node_modules` dan
   * hal qilinadi.
   */
  const origin = context.originModulePath ?? '';
  const isBareImport = !moduleName.startsWith('.') && !path.isAbsolute(moduleName);

  if (isBareImport && origin.startsWith(frontendSrc)) {
    return (defaultResolveRequest ?? context.resolveRequest)(
      { ...context, originModulePath: path.join(mobileRoot, 'index.js') },
      moduleName,
      platform,
    );
  }

  return (defaultResolveRequest ?? context.resolveRequest)(
    context,
    moduleName,
    platform,
  );
};

module.exports = withNativeWind(config, { input: './global.css' });
