// A screenshot as a small data URL: the database holds it, so it is kept under the column's limit.
const LIMIT = 700_000

async function toDataUrl(source: ImageBitmapSource): Promise<string> {
  const image = await createImageBitmap(source)
  const canvas = document.createElement('canvas')
  // smaller and smaller until it fits; text stays readable far below the first size
  for (let width = Math.min(image.width, 1600); ; width = Math.round(width * 0.7)) {
    canvas.width = width
    canvas.height = Math.round((image.height * width) / image.width)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const url = canvas.toDataURL('image/webp', 0.8)
    if (url.length <= LIMIT) return url
  }
}

export const shrinkImage = (file: Blob) => toDataUrl(file)

/** Phones have no screen capture; there the file field takes a screenshot they made themselves. */
export const canCapture = () => !!navigator.mediaDevices?.getDisplayMedia

/** One frame of what the person agrees to share. `before` runs after they agree, to take the form out of the way. */
export async function captureScreen(before: () => Promise<void>): Promise<string> {
  // asked first: the browser allows it only straight after a click
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    // Chrome offers the tab itself, one click
    ...({ preferCurrentTab: true } as object),
  })
  try {
    await before()
    const video = document.createElement('video')
    video.srcObject = stream
    await video.play()
    return await toDataUrl(video)
  } finally {
    for (const track of stream.getTracks()) track.stop()
  }
}
