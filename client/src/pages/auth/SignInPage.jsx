import { SignInCard } from '@/components/auth/SignInCard'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { BrandPanel } from '@/components/layout/BrandPanel'

export function SignInPage({ adminMode = false }) {
  return (
    <AuthLayout
      authPanelLabel={adminMode ? 'Admin sign in' : 'Sign in'}
      brandPanel={<BrandPanel />}
      authPanel={<SignInCard adminMode={adminMode} />}
    />
  )
}
