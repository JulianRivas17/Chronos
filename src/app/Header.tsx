import type { Profile } from '../domain/types'
import { useI18n } from '../i18n/I18nProvider'
import { LanguageSelect } from '../i18n/LanguageSelect'
import { Brand } from './Brand'
import { ThemeToggle } from '../ui/ThemeToggle'
import { Avatar } from '../ui/Avatar'

interface Props {
  profile: Profile
  onLogout: () => void
}

export function Header({ profile, onLogout }: Props) {
  const { t } = useI18n()
  const name = profile.fullName || profile.email

  return (
    <header className="header">
      <Brand />
      <div className="user">
        <Avatar name={name} />
        <span className="user-name">
          <strong>{name}</strong>
          <small>{t(`role.${profile.role}`)}</small>
        </span>
      </div>
      <LanguageSelect />
      <ThemeToggle />
      <button className="secondary" onClick={onLogout}>
        {t('header.logout')}
      </button>
    </header>
  )
}
