import { signInWithGoogle } from '../api/auth'
import Brand from '../components/Brand'
import { Button, IconAlert } from '../components/ui'

const errors: Record<string, string> = {
  not_allowed: 'This Google account is not allowed to use Echo.',
  failed: 'Sign-in was cancelled or failed. Try again.',
  unavailable: 'Google sign-in is not configured on the server.',
}

export default function LoginPage() {
  const params = new URLSearchParams(window.location.search)
  const error = errors[params.get('authError') ?? '']
  params.delete('authError')
  const query = params.toString()
  const returnUrl = `${window.location.pathname}${query ? `?${query}` : ''}`

  return (
    <main
      style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16 }}
    >
      <section
        className="glass-card glass-card-featured"
        style={{ width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 16, padding: 24 }}
      >
        <Brand />
        <div>
          <h1 className="page-title" style={{ fontSize: 26 }}>Sign in.</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: 13.5 }}>
            Your recordings, transcripts and AI keys are private to your account.
          </p>
        </div>
        {error && (
          <p
            role="alert"
            style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center', color: 'var(--danger)', fontSize: 13 }}
          >
            <IconAlert size={16} />
            {error}
          </p>
        )}
        <Button onClick={() => signInWithGoogle(returnUrl)}>Continue with Google</Button>
      </section>
    </main>
  )
}
