import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Free-tier API/DB can "cold start" after idle and briefly error while
      // waking. Retry a few times with backoff so reads self-heal instead of
      // showing a failure on the first load. (Mutations are not affected.)
      retry: 4,
      retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 20_000),
      refetchOnWindowFocus: false,
    },
  },
})
