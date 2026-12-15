import { useState, type FormEvent } from 'react'
import { repository } from '../data'
import type { Profile } from '../domain/types'
import { errorMessage } from '../lib/errors'
import { useI18n } from '../i18n/I18nProvider'
import { LanguageSelect } from '../i18n/LanguageSelect'
import { Brand } from '../app/Brand'
import { ThemeToggle } from '../ui/ThemeToggle'
import { Spinner } from '../ui/Loading'

export function LoginPage({ onLogin }: { onLogin: (profile: Profile) => void }) {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    try {
      onLogin(await repository.signIn(email, password))
    } catch (e) {
      setError(errorMessage(e, t))
      setLoading(false)
    }
  }

  return (
    <main className="login">
      <div className="corner-tools">
        <LanguageSelect />
        <ThemeToggle />
      </div>
      <form className="card" onSubmit={handleSubmit}>
        <Brand />
        <h1>{t('login.title')}</h1>
        <p className="muted subtitle">{t('login.subtitle')}</p>
        <label>
          {t('login.email')}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label>
          {t('login.password')}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading && <Spinner />}
          {loading ? t('login.signingIn') : t('login.signIn')}
        </button>
      </form>
    </main>
  )
}
