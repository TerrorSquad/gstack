// The signed-in person's own profile and sign-in details. Each call throws when it fails.

// ponytail: the picture lives in the database, so it is kept small; move to R2 if people need it larger
async function shrink(file: File, size = 256): Promise<string> {
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const side = Math.min(image.width, image.height)
  canvas
    .getContext('2d')!
    .drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    )
  return canvas.toDataURL('image/webp', 0.85)
}

export function useAccount() {
  const auth = useAuthStore()
  const reread = () => auth.ensureProfile({ fresh: true })

  async function saveName(fullName: string) {
    await unwrap(authClient.updateUser({ name: fullName }))
    await reread()
  }

  async function uploadAvatar(file: File) {
    await unwrap(authClient.updateUser({ image: await shrink(file) }))
    await reread()
  }

  /** Takes effect once the person confirms it from their mail. */
  async function changeEmail(email: string) {
    await unwrap(authClient.changeEmail({ newEmail: email, callbackURL: '/account' }))
  }

  return { saveName, uploadAvatar, changeEmail }
}
