import { QueryClient, QueryClientProvider as TanStackProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
})

export function QueryClientProvider({ children }: { children: ReactNode }) {
  return <TanStackProvider client={client}>{children}</TanStackProvider>
}
