import { useI18n } from './I18nProvider'
import { SpainFlag, UkFlag } from './flags'
import type { Language } from './translations'

const LANGUAGES: { code: Language; name: string; Flag: () => React.JSX.Element }[] = [
  { code: 'es', name: 'Español', Flag: SpainFlag },
  { code: 'en', name: 'English', Flag: UkFlag }
]

export function LanguageSelect() {
  const { language, setLanguage, t } = useI18n()

  return (
    <div className="lang-switch" role="group" aria-label={t('language.label')}>
      {LANGUAGES.map(({ code, name, Flag }) => (
        <button
          key={code}
          type="button"
          className={language === code ? 'flag-button active' : 'flag-button'}
          aria-pressed={language === code}
          aria-label={name}
          title={name}
          onClick={() => setLanguage(code)}
        >
          <Flag />
        </button>
      ))}
    </div>
  )
}
