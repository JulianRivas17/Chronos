import { useEffect, useState, type FormEvent } from 'react'
import { repository } from '../data'
import type { Company, NewUser, Profile, Project, ProjectMember, Role } from '../domain/types'
import { errorMessage } from '../lib/errors'
import { useI18n } from '../i18n/I18nProvider'
import { useToast } from '../ui/Toast'
import { Loading, Spinner } from '../ui/Loading'
import { Avatar } from '../ui/Avatar'

const emptyUser: NewUser = {
  email: '',
  password: '',
  fullName: '',
  role: 'user'
}

export function UsersPanel() {
  const { t } = useI18n()
  const toast = useToast()
  const [users, setUsers] = useState<Profile[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [form, setForm] = useState(emptyUser)
  const [creating, setCreating] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    reload().finally(() => setLoading(false))
  }, [])

  async function reload() {
    try {
      const [u, c, p, m] = await Promise.all([
        repository.listUsers(),
        repository.listCompanies(),
        repository.listProjects(),
        repository.listProjectMembers()
      ])
      setUsers(u)
      setCompanies(c)
      setProjects(p)
      setMembers(m)
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    setCreating(true)
    try {
      await repository.createUser(form)
      setForm(emptyUser)
      toast.success(t('users.created'))
      await reload()
    } catch (e) {
      toast.error(errorMessage(e, t))
    } finally {
      setCreating(false)
    }
  }

  /** 'Acme · Website' labels for the projects a user belongs to. */
  function projectsOf(userId: string): string[] {
    const companyName = (id: string) => companies.find((c) => c.id === id)?.name ?? ''
    return members
      .filter((m) => m.userId === userId)
      .map((m) => projects.find((p) => p.id === m.projectId))
      .filter((project) => project !== undefined)
      .map((project) => `${companyName(project.companyId)} · ${project.name}`)
      .sort((a, b) => a.localeCompare(b))
  }

  return (
    <>
      <section className="card">
        <h2>{t('users.newTitle')}</h2>
        <form className="grid-form" onSubmit={handleCreate}>
          <input
            type="email"
            placeholder={t('users.email')}
            value={form.email}
            onChange={(e) =>
              setForm({
                ...form,
                email: e.target.value
              })
            }
            required
          />
          <input
            placeholder={t('users.fullName')}
            value={form.fullName}
            onChange={(e) =>
              setForm({
                ...form,
                fullName: e.target.value
              })
            }
            required
          />
          <input
            type="password"
            placeholder={t('users.password')}
            minLength={8}
            value={form.password}
            onChange={(e) =>
              setForm({
                ...form,
                password: e.target.value
              })
            }
            required
          />
          <select
            value={form.role}
            onChange={(e) =>
              setForm({
                ...form,
                role: e.target.value as Role
              })
            }
          >
            <option value="user">{t('role.user')}</option>
            <option value="admin">{t('role.admin')}</option>
          </select>
          <button type="submit" disabled={creating}>
            {creating && <Spinner />}
            {creating ? t('users.creating') : t('users.create')}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>{t('users.listTitle')}</h2>
        {loading ? (
          <Loading />
        ) : (
          <>
            <ul className="user-list">
              {users.map((user) => (
                <li key={user.id}>
                  <div className="user-info">
                    <Avatar name={user.fullName || user.email} />
                    <div>
                      <strong>{user.fullName}</strong>
                      <span className="muted">{user.email}</span>
                    </div>
                    <span className={`badge ${user.role}`}>{t(`role.${user.role}`)}</span>
                  </div>
                  <div className="chips" aria-label={t('users.projects')}>
                    {projectsOf(user.id).length === 0 ? (
                      <span className="muted">{t('users.noProjects')}</span>
                    ) : (
                      projectsOf(user.id).map((label) => (
                        <span key={label} className="chip">
                          {label}
                        </span>
                      ))
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  )
}
