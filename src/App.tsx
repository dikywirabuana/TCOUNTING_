import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LoginScreen } from '@/components/access-gate';
import { VisionApp } from '@/components/vision-app';
import { RouterProvider, useAppRouter } from '@/lib/router';

function AppRoutes() {
  const { pathname } = useAppRouter();
  if (pathname === '/login') {
    return <LoginScreen />;
  }
  return <VisionApp />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider>
        <AppRoutes />
      </RouterProvider>
    </ErrorBoundary>
  );
}
