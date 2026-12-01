import type { DrawingSurface, FrameScheduler } from "../application/ports";

/** `DrawingSurface` on a 2D canvas, sharp on high-DPI screens. */
export function createCanvasSurface(canvas: HTMLCanvasElement): DrawingSurface {
  function prepare() {
    const { width, height } = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    // Assigning width/height also resets every bit of context state.
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas, ctx, width, height };
  }

  return {
    prepare,
    showMessage(message) {
      const { ctx, width, height } = prepare();
      const styles = getComputedStyle(canvas);
      ctx.fillStyle = styles.getPropertyValue("--muted").trim() || "#888";
      ctx.font = `14px ${styles.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(message, width / 2, height / 2);
    },
  };
}

export const animationFrames: FrameScheduler = (callback) => {
  requestAnimationFrame(callback);
};
