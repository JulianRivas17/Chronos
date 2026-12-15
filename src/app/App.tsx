import { useEffect, useState } from 'react'
import { repository } from '../data'
import type { Profile } from '../domain/types'
import { LoginPage } from '../auth/LoginPage'
import { AdminPage } from '../admin/AdminPage'
import { TimesheetPage } from '../timesheet/TimesheetPage'
import { Header } from './Header'
import { Loading } from '../ui/Loading'

export function App() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  // Restore the previous session, if any.
  useEffect(() => {
    repository
      .getCurrentProfile()
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setCheckingSession(false))
  }, [])

  async function handleLogout() {
    await repository.signOut()
    setProfile(null)
  }

  if (checkingSession) return <Loading fullPage />
  if (!profile) return <LoginPage onLogin={setProfile} />

  return (
    <>
      <Header profile={profile} onLogout={handleLogout} />
      <main className="container">
        {profile.role === 'admin' ? <AdminPage /> : <TimesheetPage profile={profile} />}
      </main>
    </>
  )
}
