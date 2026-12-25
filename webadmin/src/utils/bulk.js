// Runs fn over items one at a time (each website change reloads nginx, so they must not overlap).
// A failure does not stop the rest; the failed items come back with their message.
export async function runBulk(items, fn, onProgress) {
  const failed = []
  for (let i = 0; i < items.length; i += 1) {
    onProgress?.(i + 1, items.length)
    try {
      await fn(items[i])
    } catch (e) {
      failed.push({ item: items[i], message: e.response?.data?.message || 'Operation failed' })
    }
  }
  return failed
}
