/** Keeps the screen from going dark while riding: a controller or a tilted phone does not count as touching it. */
export function stayAwake(): () => void {
  let lock: WakeLockSentinel | null = null
  let off = false
  const ask = async () => {
    if (off || document.hidden || (lock && !lock.released)) return
    try {
      lock = (await navigator.wakeLock?.request('screen')) ?? null
      if (off) void lock?.release()
    } catch {
      // Low battery, or a browser that will not: the screen dims as usual.
    }
  }
  void ask()
  document.addEventListener('visibilitychange', ask)
  addEventListener('pointerup', ask)
  return () => {
    off = true
    document.removeEventListener('visibilitychange', ask)
    removeEventListener('pointerup', ask)
    void lock?.release()
  }
}
