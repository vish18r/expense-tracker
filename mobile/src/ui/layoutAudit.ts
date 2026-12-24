import { grid } from './layout';

/** A measured element on screen, in device pixels (dp). */
export type Box = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** true for tappable elements (buttons, links, rows with onPress). */
  tappable?: boolean;
  /** true for a text element whose content is cut off or wider than its parent. */
  overflow?: boolean;
};

export type Bounds = {
  screenWidth: number;
  screenHeight: number;
  /** Space the tab bar and floating button take at the bottom of the screen. */
  reservedBottom: number;
  /** Top inset from the status bar / safe area. */
  safeTop: number;
};

export type Violation = {
  rule: 'grid' | 'bounds' | 'overflow' | 'overlap' | 'touch-target';
  element: string;
  detail: string;
};

const MIN_TOUCH = 44;

/** Pure rule check over measured boxes. No React, no device access, so it can run in any environment. */
export function auditBoxes(boxes: Box[], bounds: Bounds, leftEdge = grid.gutter): Violation[] {
  const out: Violation[] = [];
  const bottomLimit = bounds.screenHeight - bounds.reservedBottom;

  for (const b of boxes) {
    if (b.x !== leftEdge && b.x > 0 && Math.abs(b.x - leftEdge) > 0.5) {
      out.push({ rule: 'grid', element: b.id, detail: `left edge ${b.x} is not ${leftEdge}` });
    }
    if (b.y < bounds.safeTop || b.y + b.height > bottomLimit) {
      out.push({ rule: 'bounds', element: b.id, detail: `outside safe area (top ${bounds.safeTop}, bottom limit ${bottomLimit})` });
    }
    if (b.x < 0 || b.x + b.width > bounds.screenWidth) {
      out.push({ rule: 'bounds', element: b.id, detail: 'outside screen width' });
    }
    if (b.overflow) {
      out.push({ rule: 'overflow', element: b.id, detail: 'text cut off or wider than its parent' });
    }
    if (b.tappable && (b.height < MIN_TOUCH || b.width < MIN_TOUCH)) {
      out.push({ rule: 'touch-target', element: b.id, detail: `${b.width}x${b.height} is under ${MIN_TOUCH}` });
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], c = boxes[j];
      const overlapX = Math.min(a.x + a.width, c.x + c.width) - Math.max(a.x, c.x);
      const overlapY = Math.min(a.y + a.height, c.y + c.height) - Math.max(a.y, c.y);
      if (overlapX > 0.5 && overlapY > 0.5) {
        out.push({ rule: 'overlap', element: `${a.id} / ${c.id}`, detail: `overlap ${Math.round(overlapX)}x${Math.round(overlapY)}` });
      }
    }
  }
  return out;
}
