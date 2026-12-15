import { useState } from 'react'
import { CompaniesPanel } from './CompaniesPanel'
import { ProjectsPanel } from './ProjectsPanel'
import { UsersPanel } from './UsersPanel'
import { useI18n } from '../i18n/I18nProvider'

type Tab = 'companies' | 'projects' | 'users'

const tabs: Tab[] = ['companies', 'projects', 'users']

export function AdminPage() {
  const { t } = useI18n()
  const [tab, setTab] = useState<Tab>('companies')

  return (
    <>
      <nav className="tabs">
        {tabs.map((name) => (
          <button key={name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>
            {t(`admin.${name}`)}
          </button>
        ))}
      </nav>
      {tab === 'companies' && <CompaniesPanel />}
      {tab === 'projects' && <ProjectsPanel />}
      {tab === 'users' && <UsersPanel />}
    </>
  )
}
