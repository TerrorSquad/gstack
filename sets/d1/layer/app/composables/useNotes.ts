import type { Note } from '#shared/types'

// Notes CRUD; the server only ever reads and writes the caller's own. This is the pattern to copy for your own
// resources: a composable with useAsyncData for the list + plain async mutators that refresh() it.
export function useNotes() {
  const request = useRequestFetch()

  const {
    data: notes,
    pending,
    error,
    refresh,
    // Empty until the first load: pages read `notes.value` before it returns.
  } = useAsyncData<Note[]>('notes', () => request<Note[]>('/api/notes'), { default: () => [] })

  const getNote = (id: string): Promise<Note | null> =>
    request<Note>(`/api/notes/${id}`).catch(() => null)

  async function createNote(title: string, body: string) {
    await $fetch('/api/notes', { method: 'POST', body: { title, body } })
    await refresh()
  }

  async function updateNote(id: string, title: string, body: string) {
    await $fetch(`/api/notes/${id}`, { method: 'PATCH', body: { title, body } })
    await refresh()
  }

  async function deleteNote(id: string) {
    await $fetch(`/api/notes/${id}`, { method: 'DELETE' })
    await refresh()
  }

  return {
    notes: notes as Ref<Note[]>,
    pending,
    error,
    refresh,
    getNote,
    createNote,
    updateNote,
    deleteNote,
  }
}
