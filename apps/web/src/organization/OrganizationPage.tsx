import type { ReactNode } from 'react'
import { fetchOrganization, type Organization } from './organizationApi'
import { useOrganization } from './useOrganization'

const WRAP = '[overflow-wrap:anywhere] min-w-0'
const LABEL = 'text-[length:var(--font-size-md)] text-[var(--color-fg-muted)]'
const GROUP = 'flex min-w-0 flex-col gap-[var(--space-1)]'
const ROW = 'flex flex-wrap items-baseline gap-x-[var(--space-3)] gap-y-[var(--space-1)]'

// A bare 10-digit number is a US number, as in the sketch's "(555) 218-4400".
function telHref(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return `tel:+${digits.length === 10 ? '1' : ''}${digits}`
}

function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={GROUP}>
      <span className={LABEL}>{label}</span>
      {children}
    </div>
  )
}

function Missing({ what }: { what: string }) {
  return (
    <span role="img" aria-label={`No finance contact ${what}`}>
      —
    </span>
  )
}

function ContactBlock({ contact }: { contact: Organization['financeContact'] }) {
  const link = 'text-[var(--color-info)] [overflow-wrap:anywhere]'
  return (
    <div className="rounded-[var(--radius-md)] border-[length:var(--border-width)] border-[var(--color-border)] bg-[var(--color-info-bg)] p-[var(--space-3)] text-[var(--color-info)]">
      <span>{contact.role}</span>
      <h3 className="my-[var(--space-1)] text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)] [overflow-wrap:anywhere]">
        {contact.name}
      </h3>
      <div className={ROW}>
        {contact.email ? (
          <a className={link} href={`mailto:${contact.email}`}>
            {contact.email}
          </a>
        ) : (
          <Missing what="email" />
        )}
        <span aria-hidden="true">·</span>
        {contact.phone ? (
          <a className={link} href={telHref(contact.phone)}>
            {contact.phone}
          </a>
        ) : (
          <Missing what="phone" />
        )}
      </div>
    </div>
  )
}

function Details({ organization: o }: { organization: Organization }) {
  const btn =
    'btn gap-[var(--space-2)] min-h-[var(--control-height-lg)] min-w-[44px] px-[var(--space-4)] text-[length:var(--font-size-lg)]'
  return (
    <div className="flex flex-col gap-[var(--space-3)]">
      <FieldGroup label="Organization">
        <h2 className={`m-0 text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)] ${WRAP}`}>{o.name}</h2>
      </FieldGroup>
      <FieldGroup label="Address">
        <span className={WRAP}>{o.address}</span>
      </FieldGroup>
      <FieldGroup label="Admin">
        <div className={ROW}>
          <span className={`text-[var(--color-primary)] ${WRAP}`}>{o.admin.name}</span>
          <span className={WRAP}>{o.admin.email}</span>
        </div>
      </FieldGroup>
      <FieldGroup label="Created by">
        <span className={`text-[var(--color-primary)] ${WRAP}`}>{o.createdBy}</span>
      </FieldGroup>
      <ContactBlock contact={o.financeContact} />
      <div className="flex flex-wrap gap-[var(--space-3)]">
        <button
          type="button"
          className={`${btn} btn-primary bg-[var(--button-edit-background)] hover:bg-[var(--button-edit-background-hover)] border-[var(--button-edit-border)] text-[var(--button-edit-foreground)]`}
        >
          <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
          Edit
        </button>
        <button
          type="button"
          className={`${btn} btn-secondary bg-[var(--button-delete-background)] hover:bg-[var(--button-delete-background-hover)] border-[var(--button-delete-border)] text-[var(--button-delete-foreground)]`}
        >
          <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
          </svg>
          Delete
        </button>
      </div>
    </div>
  )
}

function Loading() {
  const bar = (width: string, tall = false) => (
    <span className="skeleton" style={{ width, minHeight: tall ? 'var(--space-4)' : undefined }} />
  )
  return (
    <div role="status" aria-label="Loading organization details" className="flex flex-col gap-[var(--space-3)]">
      {[
        ['20%', '70%'],
        ['15%', '55%'],
        ['12%', '45%'],
        ['18%', '40%'],
      ].map(([label, value], i) => (
        <div key={label} className={GROUP}>
          {bar(label)}
          {bar(value, i === 0)}
        </div>
      ))}
      <span className="skeleton" style={{ minHeight: 'var(--space-6)' }} />
    </div>
  )
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <div className="flex flex-col gap-[var(--space-3)]">
      <div className="alert alert-danger" role="alert">
        <strong>We couldn’t load this organization.</strong>
        <div>The details didn’t come back from the server. Check your connection and try again.</div>
      </div>
      <div>
        <button type="button" className="btn btn-secondary" onClick={retry}>
          Try again
        </button>
      </div>
    </div>
  )
}

export function OrganizationPage({
  organizationId,
  fetcher,
}: {
  organizationId: string
  fetcher?: typeof fetchOrganization
}) {
  const { state, retry } = useOrganization(organizationId, fetcher)
  return (
    <main aria-label="Organization" className="p-[var(--space-3)] text-[var(--color-fg)]">
      <h1 className="m-0 mb-[var(--space-2)] text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">Organization</h1>
      <p className="m-0 mb-[var(--space-2)] text-[length:var(--font-size-md)] text-[var(--color-fg-muted)]">
        UI REFERENCE — VIEW PANEL WITH FC SECTION
      </p>
      <div className="rounded-[var(--radius-md)] border-[length:var(--border-width)] border-[var(--color-border)] bg-[var(--color-panel-bg)] p-[var(--space-4)]">
        <div className="card rounded-[var(--radius-lg)] p-[var(--space-4)] text-[length:var(--font-size-lg)]">
          {state.status === 'loading' && <Loading />}
          {state.status === 'error' && <LoadError retry={retry} />}
          {state.status === 'loaded' && <Details organization={state.organization} />}
        </div>
      </div>
    </main>
  )
}
