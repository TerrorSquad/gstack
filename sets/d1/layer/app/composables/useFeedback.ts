import type { Feedback } from '#shared/types'

// Feedback: add and list. The server decides which entries a person sees.
export function useFeedback() {
  async function submit(message: string, page: string) {
    if (!message.trim()) throw new Error('Feedback message is empty')
    await $fetch('/api/feedback', { method: 'POST', body: { message, page } })
  }

  const list = () => $fetch<Feedback[]>('/api/feedback')

  return { submit, list }
}
