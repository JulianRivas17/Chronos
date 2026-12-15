import { useEffect, useState, type FormEvent } from 'react'
import { repository } from '../data'
import type { Company } from '../domain/types'
import { errorMessage } from '../lib/errors'
import { useI18n } from '../i18n/I18nProvider'
import { useToast } from '../ui/Toast'
import { useConfirm } from '../ui/ConfirmDialog'
import { Loading } from '../ui/Loading'

export function CompaniesPanel() {
  const { t } = useI18n()
  const toast = useToast()
  const confirm = useConfirm()
  const [companies, setCompanies] = useState<Company[]>([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')

  useEffect(() => {
    reload().finally(() => setLoading(false))
  }, [])

  async function reload() {
    try {
      setCompanies(await repository.listCompanies())
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  /** Runs an action, shows its error if it fails, then reloads the list. */
  async function run(action: () => Promise<void>) {
    try {
      await action()
      await reload()
    } catch (e) {
      toast.error(errorMessage(e, t))
    }
  }

  function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!newName.trim()) return
    run(async () => {
      await repository.createCompany(newName)
      setNewName('')
      toast.success(t('companies.created'))
    })
  }

  function handleRename(event: FormEvent) {
    event.preventDefault()
    if (!editingId || !editingName.trim()) return
    run(async () => {
      await repository.renameCompany(editingId, editingName)
      setEditingId(null)
      toast.success(t('companies.renamed'))
    })
  }

  function handleDelete(company: Company) {
    run(async () => {
      const hasHours = await repository.companyHasHours(company.id)
      const message = hasHours
        ? t('companies.confirmDeleteWithHours', { name: company.name })
        : t('companies.confirmDelete', { name: company.name })
      const confirmed = await confirm({
        message,
        confirmLabel: t('companies.delete'),
        danger: true
      })
      if (!confirmed) return
      await repository.deleteCompany(company.id)
      toast.success(t('companies.deleted'))
    })
  }

  return (
    <section className="card">
      <h2>{t('companies.title')}</h2>

      <form className="row" onSubmit={handleCreate}>
        <input
          placeholder={t('companies.newPlaceholder')}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit">{t('companies.add')}</button>
      </form>

      {loading ? (
        <Loading />
      ) : companies.length === 0 ? (
        <p className="muted">{t('companies.empty')}</p>
      ) : (
        <ul className="list">
          {companies.map((company) =>
            company.id === editingId ? (
              <li key={company.id}>
                <form className="row" onSubmit={handleRename}>
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditingId(null)}
                    autoFocus
                  />
                  <button type="submit">{t('common.save')}</button>
                  <button type="button" className="secondary" onClick={() => setEditingId(null)}>
                    {t('common.cancel')}
                  </button>
                </form>
              </li>
            ) : (
              <li key={company.id}>
                <span>{company.name}</span>
                <span className="row">
                  <button
                    className="secondary"
                    onClick={() => {
                      setEditingId(company.id)
                      setEditingName(company.name)
                    }}
                  >
                    {t('companies.rename')}
                  </button>
                  <button className="danger" onClick={() => handleDelete(company)}>
                    {t('companies.delete')}
                  </button>
                </span>
              </li>
            )
          )}
        </ul>
      )}
    </section>
  )
}
