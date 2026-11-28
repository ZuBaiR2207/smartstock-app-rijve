import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import ms from './ms.json';

export const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'ms', label: 'BM' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

const STORAGE_KEY = 'smartstock.language';

function readLanguage(): LanguageCode {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === 'ms' ? 'ms' : 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    ms: { translation: ms },
  },
  lng: readLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

document.documentElement.lang = readLanguage();

export function setLanguage(code: LanguageCode): void {
  void i18n.changeLanguage(code);
  localStorage.setItem(STORAGE_KEY, code);
  document.documentElement.lang = code;
}

export default i18n;
