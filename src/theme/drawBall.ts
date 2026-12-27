import type { BallStyle } from './balls';

type Ctx = CanvasRenderingContext2D;

/** Draws a whole ball centered on the current origin. Only the markings turn; the light stays put. */
export function drawBall(c: Ctx, r: number, ball: BallStyle, rotation = 0): void {
  drawBase(c, r, ball);
  c.save();
  c.rotate(rotation);
  drawMarkings(c, r, ball);
  c.restore();
  drawLight(c, r);
}

function disc(c: Ctx, r: number, fill: string | CanvasGradient): void {
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

export function drawBase(c: Ctx, r: number, ball: BallStyle): void {
  const g = c.createRadialGradient(-r * 0.35, -r * 0.42, r * 0.05, 0, 0, r * 1.05);
  g.addColorStop(0, ball.light);
  g.addColorStop(0.45, ball.main);
  g.addColorStop(1, ball.dark);
  disc(c, r, g);
}

export function drawMarkings(c: Ctx, r: number, ball: BallStyle): void {
  c.save();
  c.beginPath();
  c.arc(0, 0, r * 0.985, 0, Math.PI * 2);
  c.clip();
  c.lineCap = 'round';
  MARKINGS[ball.id](c, r);
  c.restore();
}

const circle = (c: Ctx, x: number, y: number, r: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
};

/** The four seams shared by the red rubber ball and the basketball. */
function seams(c: Ctx, r: number, color: string, width: number): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.ellipse(0, 0, r, r * 0.16, 0, 0, Math.PI);
  c.stroke();
  for (const side of [-1, 1]) {
    circle(c, 0, side * r * 1.32, r);
    c.stroke();
  }
}

const MARKINGS: Record<BallStyle['id'], (c: Ctx, r: number) => void> = {
  red: (c, r) => seams(c, r, 'rgba(70,4,4,.65)', r * 0.045),
  basket: (c, r) => {
    seams(c, r, 'rgba(40,16,2,.9)', r * 0.06);
    c.beginPath();
    c.ellipse(0, 0, r * 0.14, r, 0, Math.PI / 2, Math.PI * 1.5);
    c.stroke();
  },
  tennis: (c, r) => {
    c.strokeStyle = 'rgba(255,255,255,.92)';
    c.lineWidth = r * 0.11;
    for (const side of [-1, 1]) {
      circle(c, side * r * 1.25, 0, r * 0.95);
      c.stroke();
    }
  },
  beach: (c, r) => {
    const panels = ['#ffffff', null, '#ffd23f', null, '#ffffff', null] as const;
    panels.forEach((color, i) => {
      if (!color) return;
      const a = (i * Math.PI) / 3;
      const b = a + Math.PI / 3;
      const hub = { x: r * 0.12, y: -r * 0.1 };
      c.beginPath();
      c.moveTo(hub.x, hub.y);
      c.quadraticCurveTo(Math.cos(a - 0.35) * r * 0.6, Math.sin(a - 0.35) * r * 0.6, Math.cos(a) * r, Math.sin(a) * r);
      c.arc(0, 0, r, a, b);
      c.quadraticCurveTo(Math.cos(b - 0.35) * r * 0.6, Math.sin(b - 0.35) * r * 0.6, hub.x, hub.y);
      c.fillStyle = color;
      c.fill();
    });
    circle(c, r * 0.12, -r * 0.1, r * 0.13);
    c.fillStyle = '#ffffff';
    c.fill();
  },
  marble: (c, r) => {
    const ribbons: [string, number, number][] = [
      ['rgba(215,255,232,.75)', -0.25, 0.2],
      ['rgba(3,45,26,.55)', 0.12, 0.24],
      ['rgba(255,236,150,.7)', 0.4, 0.1],
    ];
    for (const [color, offset, width] of ribbons) {
      c.strokeStyle = color;
      c.lineWidth = r * width;
      c.beginPath();
      c.moveTo(-r, offset * r + r * 0.3);
      c.bezierCurveTo(-r * 0.3, offset * r - r * 0.8, r * 0.3, offset * r + r * 0.8, r, offset * r - r * 0.3);
      c.stroke();
    }
  },
  bowling: (c, r) => {
    for (const [x, y] of [[-0.02, -0.5], [0.3, -0.42], [0.1, -0.12]]) {
      circle(c, x * r, y * r, r * 0.115);
      c.fillStyle = 'rgba(14,3,38,.92)';
      c.fill();
      c.strokeStyle = 'rgba(214,190,255,.45)';
      c.lineWidth = r * 0.025;
      c.stroke();
    }
  },
};

export function drawLight(c: Ctx, r: number): void {
  const shade = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.5, 0, 0, r);
  shade.addColorStop(0, 'rgba(10,0,20,0)');
  shade.addColorStop(1, 'rgba(10,0,20,.45)');
  disc(c, r, shade);
  const bounce = c.createRadialGradient(r * 0.1, r * 0.95, 0, r * 0.1, r * 0.95, r * 0.7);
  bounce.addColorStop(0, 'rgba(255,235,210,.28)');
  bounce.addColorStop(1, 'rgba(255,235,210,0)');
  disc(c, r, bounce);
  const shine = c.createRadialGradient(-r * 0.4, -r * 0.48, 0, -r * 0.4, -r * 0.48, r * 0.5);
  shine.addColorStop(0, 'rgba(255,255,255,.75)');
  shine.addColorStop(0.25, 'rgba(255,255,255,.3)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  disc(c, r, shine);
}
