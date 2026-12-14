import type { KuroCatEngine3D } from './catEngine3d';

export type RenderMode = '2d' | '3d' | 'fur';

export function isRenderMode(value: unknown): value is RenderMode {
  return value === '2d' || value === '3d' || value === 'fur';
}

export function parseRenderMode(value: unknown): RenderMode | null {
  if (value === 'pbr') return 'fur';
  if (value === '3d-flat') return '3d';
  return isRenderMode(value) ? value : null;
}

export function apply3DRenderMode(engine: KuroCatEngine3D, mode: RenderMode): void {
  const fur = mode === 'fur';
  engine.setRenderStyle('3d', fur, fur ? 'shells' : 'base', fur ? 'outer' : 'off');
}
