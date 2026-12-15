import type { Translate } from '../i18n/I18nProvider'
import type { TranslationKey } from '../i18n/translations'

/** An error the UI knows how to translate. */
export class AppError extends Error {
  constructor(readonly key: TranslationKey) {
    super(key)
  }
}

export function errorMessage(error: unknown, t: Translate): string {
  if (error instanceof AppError) return t(error.key)
  if (error instanceof Error) return error.message
  return t('common.unknownError')
}
