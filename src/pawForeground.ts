/** Transparent overlay shared by pointing and sweeping, above the DOM status rows. */
export class PawForeground {
  private ctx: CanvasRenderingContext2D | null = null;

  begin(source: HTMLCanvasElement): CanvasRenderingContext2D | null {
    if (!this.ctx) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.className = 'agent-paw-foreground';
      canvas.style.cssText = 'position:fixed;pointer-events:none;z-index:46;background:transparent';
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) return null;
      document.body.append(canvas);
    }
    const ctx = this.ctx;
    const canvas = ctx.canvas;
    const rect = source.getBoundingClientRect();
    if (canvas.width !== source.width) canvas.width = source.width;
    const headroom = Math.max(0, rect.top);
    const height = source.height + Math.round(headroom * source.height / Math.max(1, rect.height));
    if (canvas.height !== height) canvas.height = height;
    Object.assign(canvas.style, { left: rect.left + 'px', top: (rect.top - headroom) + 'px',
      width: rect.width + 'px', height: (rect.height + headroom) + 'px' });
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return ctx;
  }

  clear(): void {
    this.ctx?.canvas.remove();
    this.ctx = null;
  }
}
