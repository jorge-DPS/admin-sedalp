import { onScopeDispose, shallowRef, watch } from 'vue'
import { getApiError, type ApiError } from '@/shared/api/errors'

export function useInvestmentQuery<T>(
  request: (signal: AbortSignal) => Promise<T>,
  key: () => unknown,
  enabled: () => boolean = () => true,
) {
  const data = shallowRef<T | null>(null)
  const error = shallowRef<ApiError | null>(null)
  const loading = shallowRef(false)
  let current: AbortController | undefined

  async function reload() {
    current?.abort()
    data.value = null
    error.value = null
    loading.value = false
    if (!enabled()) return

    const controller = new AbortController()
    current = controller
    loading.value = true
    try {
      const result = await request(controller.signal)
      if (!controller.signal.aborted) data.value = result
    } catch (failure) {
      if (!controller.signal.aborted) error.value = getApiError(failure)
    } finally {
      if (!controller.signal.aborted) loading.value = false
    }
  }

  watch([key, enabled], reload, { immediate: true })
  onScopeDispose(() => current?.abort())

  return { data, error, loading, reload }
}
