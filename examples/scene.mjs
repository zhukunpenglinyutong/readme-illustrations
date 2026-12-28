// This file URL is relative to the scene. For your app, use its running preview URL.
export const url = new URL('./contour.html', import.meta.url).href
export const viewport = { width: 1120, height: 640 }
export const locale = 'en-US'

export const shots = [
  {
    name: 'main',
    async prepare(page) {
      const amplitude = page.getByRole('slider', { name: 'Amplitude' })
      await amplitude.fill('88')
      await amplitude.blur()
      await page.locator('#wave polyline').first().waitFor()
    },
  },
]
