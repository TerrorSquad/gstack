import type { LocationQueryRaw } from 'vue-router'

// the writes of one tick go out as one, or the second would undo the first
let pending: LocationQueryRaw | undefined

/**
 * A value kept in the address (`?name=value`), so a reload, Back and a shared link show the same list. Use it for the
 * search, the filters and the page number. A ref of its own, not a computed over the route: the route changes a
 * moment later, and typing would jump.
 */
export function useQueryParam(name: string, fallback = '') {
  const route = useRoute()
  const router = useRouter()
  const read = () => String(route.query[name] ?? fallback)
  const value = ref(read())
  watch(
    () => route.query[name],
    () => (value.value = read()),
  )
  watch(value, (next) => {
    if (next === read()) return
    if (!pending) {
      pending = { ...route.query }
      queueMicrotask(() => {
        void router.replace({ query: pending })
        pending = undefined
      })
    }
    pending[name] = next === fallback ? undefined : next
  })
  return value
}
