import { useEffect, useState } from 'react'
import { SlotCapacityPage } from './capacity/SlotCapacityPage'
import { DashboardPage } from './dashboard/DashboardPage'
import { ChangeResultsPage } from './results/ChangeResultsPage'
import { ResultsDashboardPage } from './results/ResultsDashboardPage'
import { SlotGamePage } from './slot/SlotGamePage'
import { TechnicianProfilePage } from './technicians/TechnicianProfilePage'
import { TechniciansPage } from './technicians/TechniciansPage'
import { TechniciansShell } from './technicians/TechniciansShell'

const ADD_READING = '#/readings/new'
const BOOK_APPOINTMENT = '#/appointments/new'
const SLOT_GAME = '#/slot'
const TECHNICIANS = '#/technicians'
const SLOT_CAPACITY = '#/settings/slot-capacity'
const RESULTS_DASHBOARD = '#/dashboard'
const ITEMS = '#/items'

// Hash navigation is a stand-in until the shell, router and form stories land.
function useRoute() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

const landings: Record<string, string> = {
  [ADD_READING]: 'Add reading',
  [BOOK_APPOINTMENT]: 'Book appointment',
}

export default function App() {
  const route = useRoute()
  if (route === SLOT_GAME) return <SlotGamePage />
  if (route === TECHNICIANS) return <TechniciansPage />
  if (route.startsWith(`${TECHNICIANS}/`)) {
    const id = decodeURIComponent(route.slice(TECHNICIANS.length + 1))
    return <TechnicianProfilePage key={id} id={id} />
  }
  if (route === SLOT_CAPACITY) return <SlotCapacityPage />
  if (route === RESULTS_DASHBOARD) {
    return (
      <TechniciansShell current="dashboard">
        <ResultsDashboardPage />
      </TechniciansShell>
    )
  }
  if (route.startsWith(`${ITEMS}/`)) {
    const id = decodeURIComponent(route.slice(ITEMS.length + 1))
    return (
      <TechniciansShell current="items">
        <ChangeResultsPage key={id} changeId={id} />
      </TechniciansShell>
    )
  }
  const landing = landings[route]
  if (landing) {
    return (
      <main aria-label={landing} className="p-[var(--space-3)] text-[var(--color-fg)]">
        <h1 className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">{landing}</h1>
      </main>
    )
  }
  return (
    <main>
      <DashboardPage
        onAddReading={() => (window.location.hash = ADD_READING)}
        onBookAppointment={() => (window.location.hash = BOOK_APPOINTMENT)}
      />
    </main>
  )
}
