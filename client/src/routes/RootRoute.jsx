import { Navigate } from 'react-router-dom'
import { MainLayout } from '@/components/layout/MainLayout'
import { SignInPage } from '@/pages/auth/SignInPage'
import { ADMIN_ROUTES } from '@/constants/adminRoutes'
import { USER_ROLES } from '@/constants/auth'
import { useAuth } from '@/contexts/AuthContext'

export function RootRoute() {
  const { isAuthenticated, isLoading, user } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-base-200">
        <span className="loading loading-spinner loading-md text-primary" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <SignInPage adminMode />
  }

  if (user?.role === USER_ROLES.ADMIN) {
    return <Navigate to={ADMIN_ROUTES.DASHBOARD} replace />
  }

  return <MainLayout />
}
