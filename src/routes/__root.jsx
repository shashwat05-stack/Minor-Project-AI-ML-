import { createRootRoute } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import { I18nProvider } from "@/lib/i18n";
import { AppProvider } from "@/lib/AppContext";
import AppLayout from "@/components/layout/AppLayout";

export const Route = createRootRoute({
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  component: RootComponent,
});

function RootComponent() {
  return (
    <AuthProvider>
      <I18nProvider>
        <AppProvider>
          <AppLayout />
          <Toaster position="top-center" richColors />
        </AppProvider>
      </I18nProvider>
    </AuthProvider>
  );
}
