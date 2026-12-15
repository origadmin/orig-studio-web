import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import HttpBackend from 'i18next-http-backend';
import LanguageDetector from 'i18next-browser-languagedetector';

// __I18N_LOCALE_VERSION__ is injected by rsbuild from a hash of the locale
// files (see rsbuild.config.ts). It used to be a hand-maintained "?v=37", which
// silently shipped stale translations whenever someone edited a bundle without
// bumping it (BUG-350).
declare const __I18N_LOCALE_VERSION__: string;

i18n
    .use(HttpBackend)
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
        // 2026-12-08 用户裁定：zh 为显示标准，en 为回退标准，ja 后期补。
        // ja 缺 key 时回退到 en（可读英文），不再回退中文或暴露裸 key。
        fallbackLng: 'en',
        supportedLngs: ['zh', 'en', 'ja'],
        debug: false,
        interpolation: {
            escapeValue: false,
        },
        backend: {
            loadPath: `/locales/{{lng}}.json?v=${__I18N_LOCALE_VERSION__}`,
        },
        detection: {
            order: ['localStorage', 'navigator'],
            lookupLocalStorage: 'language',
            caches: ['localStorage'],
        },
    });

export default i18n;
