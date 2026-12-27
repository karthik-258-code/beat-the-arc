import type { Block } from './testHill';

/** A solid house of 1 m blocks: how many across and up, standing on `floor` with its left wall at `left`. */
export function house(left: number, floor: number, across: number, up: number): Block[] {
  return Array.from({ length: across * up }, (_, i) => ({
    x: left + 0.5 + (i % across),
    y: floor + 0.5 + Math.floor(i / across),
  }));
}
