import { SignInFooter } from '@/components/auth/SignInFooter'
import { SignInForm } from '@/components/auth/SignInForm'
import { SocialLogin } from '@/components/auth/SocialLogin'
import { AuthCard } from '@/components/ui/AuthCard'

export function SignInCard({ adminMode = false }) {
  return (
    <AuthCard
      title={adminMode ? 'Admin Sign In' : 'Sign In'}
      subtitle={
        adminMode
          ? 'Enter your administrator credentials to access the admin panel'
          : 'Enter your credentials to access your account'
      }
    >
      <SignInForm />
      <SocialLogin />
      <SignInFooter />
    </AuthCard>
  )
}
