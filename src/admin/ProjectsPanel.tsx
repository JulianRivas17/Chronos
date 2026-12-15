import { useEffect, useState, type FormEvent } from 'react'
import { repository } from '../data'
import type { Company, Profile, Project } from '../domain/types'
import { errorMessage } from '../lib/errors'
import { useI18n } from '../i18n/I18nProvider'
import { useToast } from '../ui/Toast'
import { Loading } from '../ui/Loading'
import { ProjectDetail } from './ProjectDetail'

/** Projects grouped by company on the left, the selected project's people and tasks on the right. */
export function ProjectsPanel() {
  const { t } = useI18n()
  const toast = useToast()
  const [companies, setCompanies] = useState<Company[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [newCompanyId, setNewCompanyId] = useState('')
  const [newName, setNewName] = useState('')

  useEffect(() => {
    Promise.all([repository.listCompanies(), repository.listProjects(), repository.listUsers()])
      .then(([companyList, projectList, userList]) => {
        setCompanies(companyList)
        setProjects(projectList)
        setUsers(userList)
        setNewCompanyId(companyList[0]?.id ?? '')
      })
      .catch((e) => toast.error(errorMessage(e, t)))
      .finally(() => setLoading(false))
  }, [])

  async function reloadProjects() {
    try {
      setProjects(await repository.listProjects())
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!newCompanyId || !newName.trim()) return
    try {
      await repository.createProject(newCompanyId, newName)
      setNewName('')
      toast.success(t('projects.created'))
      await reloadProjects()
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  if (!loading && companies.length === 0) {
    return (
      <section className="card">
        <h2>{t('projects.title')}</h2>
        <p className="muted">{t('projects.noCompanies')}</p>
      </section>
    )
  }

  const selected = projects.find((project) => project.id === selectedId)
  const companyName = (id: string) => companies.find((company) => company.id === id)?.name ?? ''
  const companiesWithProjects = companies.filter((company) =>
    projects.some((project) => project.companyId === company.id)
  )

  return (
    <div className="projects-layout">
      <section className="card">
        <h2>{t('projects.title')}</h2>

        <form className="new-project" onSubmit={handleCreate}>
          <select
            aria-label={t('projects.company')}
            value={newCompanyId}
            onChange={(e) => setNewCompanyId(e.target.value)}
          >
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
          <input
            placeholder={t('projects.newPlaceholder')}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit">{t('projects.add')}</button>
        </form>

        {loading ? (
          <Loading />
        ) : projects.length === 0 ? (
          <p className="muted">{t('projects.empty')}</p>
        ) : (
          companiesWithProjects.map((company) => (
            <div key={company.id} className="project-group">
              <h3>{company.name}</h3>
              <ul className="project-nav">
                {projects
                  .filter((project) => project.companyId === company.id)
                  .map((project) => (
                    <li key={project.id}>
                      <button
                        className={project.id === selectedId ? 'active' : ''}
                        aria-current={project.id === selectedId ? 'true' : undefined}
                        onClick={() => setSelectedId(project.id)}
                      >
                        {project.name}
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="card">
        {selected ? (
          <ProjectDetail
            // A new key per project resets the detail's state when switching projects.
            key={selected.id}
            project={selected}
            companyName={companyName(selected.companyId)}
            users={users}
            onRenamed={reloadProjects}
            onDeleted={() => {
              setSelectedId(null)
              reloadProjects()
            }}
          />
        ) : (
          <p className="muted">{t('projects.select')}</p>
        )}
      </section>
    </div>
  )
}
