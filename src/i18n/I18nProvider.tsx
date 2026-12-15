import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { translations, type Language, type TranslationKey } from './translations'
import { desktop } from '../desktop'

const STORAGE_KEY = 'language'

export type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string

interface I18nContextValue {
  language: Language
  locale: string
  setLanguage: (language: Language) => void
  t: Translate
}

const I18nContext = createContext<I18nContextValue | null>(null)

/** Saved choice first, otherwise the system language. */
function initialLanguage(): Language {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'en' || saved === 'es') return saved
  return navigator.language.startsWith('es') ? 'es' : 'en'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage)

  useEffect(() => {
    document.documentElement.lang = language
    // On the desktop, the native menu and tray follow the same language.
    desktop?.setLanguage(language)
  }, [language])

  function setLanguage(next: Language) {
    localStorage.setItem(STORAGE_KEY, next)
    setLanguageState(next)
  }

  /** t('companies.confirmDelete', { name: 'Acme' }) -> 'Delete "Acme"?' */
  const t: Translate = (key, params = {}) => {
    let text: string = translations[language][key]
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
    return text
  }

  const locale = language === 'es' ? 'es-ES' : 'en-GB'

  return (
    <I18nContext.Provider value={{ language, locale, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used inside <I18nProvider>')
  return context
}
