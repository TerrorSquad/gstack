import type { Feedback } from '#shared/types'

// Feedback: add and list. The server decides which entries a person sees.
export function useFeedback() {
  async function submit(
    message: string,
    page: string,
    extra: { screenshot: string; context: string },
  ) {
    if (!message.trim()) throw new Error('Feedback message is empty')
    await $fetch('/api/feedback', { method: 'POST', body: { message, page, ...extra } })
  }

  const list = () => $fetch<Feedback[]>('/api/feedback')

  const screenshot = async (id: string) =>
    (await $fetch<{ screenshot: string }>(`/api/feedback/${id}`)).screenshot

  return { submit, list, screenshot }
}
