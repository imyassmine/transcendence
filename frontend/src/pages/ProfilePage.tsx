import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'

import { Button } from '../components/ui/Button'
import { LanguageSelect } from '../components/ui/LanguageSelect'
import { PageHeader, SectionTitle } from '../components/ui/PageHeader'
import { TextField } from '../components/ui/TextField'
import { ThemeToggle } from '../components/ui/ThemeToggle'
import {
  deleteAccount,
  disableTwoFactor,
  downloadMyData,
  enableTwoFactor,
  setupTwoFactor,
  updateName,
  useUser,
} from '../utils/auth'

export function ProfilePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useUser()

  const [name, setName] = useState(user.name)
  const [nameError, setNameError] = useState<string | undefined>()
  const [saved, setSaved] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [actionError, setActionError] = useState(false)

  const confirmWord = t('profile.danger.word')

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setSaved(false)

    const clean = name.trim()
    if (!clean) return setNameError(t('auth.errors.required'))
    if (clean.length > 50) return setNameError(t('auth.errors.tooLong'))

    try {
      await updateName(clean)
      setNameError(undefined)
      setSaved(true)
    } catch {
      setNameError(t('common.error'))
    }
  }

  async function exportData() {
    setActionError(false)
    try {
      await downloadMyData()
    } catch {
      setActionError(true)
    }
  }

  async function removeAccount() {
    setActionError(false)
    try {
      await deleteAccount()
      navigate('/welcome')
    } catch {
      setActionError(true)
    }
  }

  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />

      <section className="mt-10">
        <SectionTitle>{t('profile.account.title')}</SectionTitle>
        <form onSubmit={(event) => void handleSave(event)} noValidate className="mt-4 flex flex-col gap-5">
          <TextField
            label={t('auth.fields.name')}
            autoComplete="name"
            maxLength={50}
            value={name}
            onChange={(event) => { setName(event.target.value); setSaved(false) }}
            error={nameError}
          />
          <TextField label={t('auth.fields.email')} type="email" value={user.email} readOnly disabled />
          <div className="flex items-center gap-3">
            <Button type="submit">{t('profile.account.save')}</Button>
            {saved && <span role="status" className="font-mono text-xs text-success">{t('profile.account.saved')}</span>}
          </div>
        </form>
      </section>

      <section className="mt-10">
        <SectionTitle>{t('profile.preferences.title')}</SectionTitle>
        <Row label={t('profile.preferences.language')}><LanguageSelect /></Row>
        <Row label={t('profile.preferences.theme')}><ThemeToggle /></Row>
      </section>

      <section className="mt-10">
        <SectionTitle>{t('profile.security.title')}</SectionTitle>
        <TwoFactor initiallyEnabled={user.totp_enabled} />
      </section>

      <section className="mt-10">
        <SectionTitle>{t('profile.data.title')}</SectionTitle>
        <p className="mt-4 text-sm text-muted">{t('profile.data.text')}</p>
        <Button variant="secondary" className="mt-4" onClick={() => void exportData()}>
          {t('profile.data.export')}
        </Button>
      </section>

      <section className="mt-10 rounded-box border border-accent p-4">
        <h2 className="font-mono text-xs tracking-widest text-accent uppercase">{t('profile.danger.title')}</h2>
        <p className="mt-2 text-sm text-muted">{t('profile.danger.text')}</p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <TextField
              label={t('profile.danger.confirmLabel', { word: confirmWord })}
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              autoComplete="off"
            />
          </div>
          <Button disabled={confirmText !== confirmWord} onClick={() => void removeAccount()}>
            {t('profile.danger.delete')}
          </Button>
        </div>
        {actionError && <p role="alert" className="mt-3 text-xs text-accent">{t('common.error')}</p>}
      </section>
    </>
  )
}

type Setup = { otpauth_uri: string; secret: string }

function TwoFactor({ initiallyEnabled }: { initiallyEnabled: boolean }) {
  const { t } = useTranslation()
  const [enabled, setEnabled] = useState(initiallyEnabled)
  const [setup, setSetup] = useState<Setup | null>(null)
  const [asking, setAsking] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function start() {
    setError(null)
    try {
      setSetup(await setupTwoFactor())
    } catch {
      setError('profile.security.errors.unavailable')
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!/^\d{6}$/.test(code)) return setError('profile.security.errors.code')

    try {
      if (enabled) await disableTwoFactor(code)
      else await enableTwoFactor(code)
      setEnabled(!enabled)
      setSetup(null)
      setAsking(false)
      setCode('')
    } catch {
      setError('profile.security.errors.code')
    }
  }

  const codeForm = (
    <form onSubmit={(event) => void submit(event)} noValidate className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="flex-1">
        <TextField
          label={t('profile.security.code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.trim())}
          error={error ? t(error) : undefined}
        />
      </div>
      <Button type="submit" className="sm:mt-[1.375rem]">
        {enabled ? t('profile.security.disable') : t('profile.security.enable')}
      </Button>
    </form>
  )

  return (
    <div className="border-b border-border py-3 text-sm">
      <div className="flex items-center justify-between">
        <span>{t('profile.security.twoFactor')}</span>
        {enabled ? (
          <span className="font-mono text-xs text-success uppercase">{t('profile.security.on')}</span>
        ) : (
          <span className="font-mono text-xs text-muted uppercase">{t('profile.security.off')}</span>
        )}
      </div>

      {!enabled && !setup && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => void start()}>
          {t('profile.security.setup')}
        </Button>
      )}
      {!enabled && !setup && error && <p role="alert" className="mt-2 text-xs text-accent">{t(error)}</p>}

      {!enabled && setup && (
        <div className="mt-4">
          <p className="text-muted">{t('profile.security.scan')}</p>
          <code className="mt-2 block rounded-box border border-border bg-bg px-3 py-2 font-mono break-all select-all">
            {setup.secret}
          </code>
          <a
            href={setup.otpauth_uri}
            className="mt-2 inline-block font-mono text-xs underline underline-offset-4 hover:text-accent"
          >
            {t('profile.security.openApp')}
          </a>
          {codeForm}
        </div>
      )}

      {enabled && !asking && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setAsking(true)}>
          {t('profile.security.disable')}
        </Button>
      )}
      {enabled && asking && codeForm}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-border py-3 text-sm">
      <span>{label}</span>
      {children}
    </div>
  )
}
