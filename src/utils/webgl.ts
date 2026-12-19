/** True when the browser can run the 3D garden. Anything else gets the flat drawing. */
export function canUseWebGL(): boolean {
  // Checked before touching a canvas, because some browsers and test runners have no WebGL at all.
  if (typeof window === 'undefined' || typeof window.WebGL2RenderingContext === 'undefined') return false;
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}
