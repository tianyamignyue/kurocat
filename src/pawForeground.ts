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
      source.after(canvas);
    }
    const ctx = this.ctx;
    const canvas = ctx.canvas;
    const rect = source.getBoundingClientRect();
    if (canvas.width !== source.width) canvas.width = source.width;
    if (canvas.height !== source.height) canvas.height = source.height;
    Object.assign(canvas.style, { left: rect.left + 'px', top: rect.top + 'px',
      width: rect.width + 'px', height: rect.height + 'px' });
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    return ctx;
  }

  clear(): void {
    this.ctx?.canvas.remove();
    this.ctx = null;
  }
}
