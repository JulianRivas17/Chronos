import { useI18n } from '../i18n/I18nProvider'

/** App logo mark plus name. Purely presentational. */
export function Brand() {
  const { t } = useI18n()
  const title = t('app.title')

  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">
        {title[0]}
      </span>
      {title}
    </span>
  )
}
