const UNDO_MS = 6000

/**
 * A delete that can be taken back: the item disappears at once and is deleted when the toast goes, unless Undo is
 * pressed. A page closed before then keeps the item, which is the safe way to fail.
 */
export function useUndoableDelete(remove: (id: string) => Promise<unknown>) {
  const hidden = useState<string[]>('deleting', () => [])
  const toast = useToast()
  const { t } = useI18n()
  const show = (id: string) => (hidden.value = hidden.value.filter((other) => other !== id))

  function undoableRemove(id: string, title: string) {
    hidden.value = [...hidden.value, id]
    const timer = setTimeout(async () => {
      // the toast pauses while pointed at, our timer does not: an Undo that no longer works must not stay
      toast.remove(added.id)
      try {
        await remove(id)
      } catch (error) {
        toast.add({ title: t(errorKey(error)), color: 'error' })
      } finally {
        show(id)
      }
    }, UNDO_MS)
    const added = toast.add({
      title,
      duration: UNDO_MS,
      actions: [
        {
          label: t('common.undo'),
          onClick: () => {
            clearTimeout(timer)
            show(id)
          },
        },
      ],
    })
  }

  return { hidden, undoableRemove }
}
