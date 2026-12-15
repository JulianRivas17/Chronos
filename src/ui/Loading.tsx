import { useI18n } from '../i18n/I18nProvider'

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />
}

/** Spinner plus "Loading…", announced to screen readers. */
export function Loading({ fullPage = false }: { fullPage?: boolean }) {
  const { t } = useI18n()

  return (
    <div className={fullPage ? 'loading full-page' : 'loading'} role="status">
      <Spinner />
      {t('common.loading')}
    </div>
  )
}
