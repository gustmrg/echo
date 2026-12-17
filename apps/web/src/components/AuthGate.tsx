import { useQuery } from '@tanstack/react-query'
import { getMe, meQueryKey } from '../api/auth'
import LoginPage from '../routes/login'
import Layout from './Layout'
import { Spinner } from './ui'

export default function AuthGate() {
  const me = useQuery({ queryKey: meQueryKey, queryFn: getMe, staleTime: Infinity, retry: false })

  if (me.isPending) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}>
        <Spinner label="Loading" />
      </div>
    )
  }

  // A network error (offline PWA) keeps the app usable; only a confirmed 401 asks for sign-in.
  if (me.data === null) return <LoginPage />
  return <Layout />
}
