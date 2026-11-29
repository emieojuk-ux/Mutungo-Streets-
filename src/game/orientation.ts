// ============================================================================
// MOBILE ORIENTATION LOCK & RESPONSIVE VIEWPORT DETECTION
// ============================================================================

/**
 * Attempts to lock the screen to landscape orientation on supported mobile
 * browsers. Never throws or blocks gameplay if unsupported or rejected.
 */
export async function requestLandscapeOrientation(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof screen === 'undefined') {
    return false;
  }

  try {
    const orientation = screen.orientation as
      | (ScreenOrientation & { lock?: (o: OrientationLockType) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      return true;
    }
  } catch {
    // Gracefully ignore NotSupportedError, SecurityError (non-fullscreen), etc.
  }

  return false;
}

/**
 * Detects touch-first mobile/tablet devices while avoiding false positives on
 * touchscreen desktop laptops (whose primary pointer is fine).
 */
export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (coarsePointer) return true;

  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const minScreenEdge = Math.min(
    window.screen?.width || window.innerWidth,
    window.screen?.height || window.innerHeight
  );
  return hasTouch && minScreenEdge <= 900;
}

/**
 * Returns true when viewport height exceeds width (portrait aspect).
 */
export function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}
