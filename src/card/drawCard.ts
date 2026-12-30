import logo from '../assets/art/logo.webp';
import type { Vec } from '../sim/constants';
import { ballLight, ballSkin } from '../theme/ballArt';
import { ballById } from '../theme/balls';
import { placeById } from '../theme/places';
import { cardTitle, type Card } from './card';

const WIDTH = 720;
const HEIGHT = 1080;
const EDGE = 16;
const INK = '#14110f';
const TYPE = "'Barlow Condensed', sans-serif";
/** The box the arc is drawn in. */
const SKY = { x: 90, y: 270, width: 540, height: 300 };

function picture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

/** Draws a card as one picture, so it can be saved. */
export async function drawCard(card: Card): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${card.name}, ${cardTitle(card)}: ${card.score} points`);
  const c = canvas.getContext('2d')!;
  const ball = ballById(card.ball);
  const place = placeById(card.place);
  const [land, mark] = await Promise.all([picture(place.art), picture(logo), document.fonts.load(`700 40px ${TYPE}`), document.fonts.load(`600 40px ${TYPE}`)]);
  const write = (text: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left', weight = 700, most = WIDTH) => {
    c.font = `${weight} ${size}px ${TYPE}`;
    c.textAlign = align;
    c.fillText(text, x, y, most);
  };

  // The stage fills the card, and gets dark behind the words.
  const scale = Math.max(WIDTH / land.width, HEIGHT / land.height);
  c.drawImage(land, (WIDTH - land.width * scale) / 2, (HEIGHT - land.height * scale) / 2, land.width * scale, land.height * scale);
  const dark = c.createLinearGradient(0, 540, 0, 740);
  dark.addColorStop(0, '#0b0f1400');
  dark.addColorStop(1, '#0b0f14e6');
  c.fillStyle = dark;
  c.fillRect(0, 540, WIDTH, HEIGHT - 540);

  c.drawImage(mark, 34, 34, 330, 330 * (mark.height / mark.width));
  c.shadowColor = '#000b';
  c.shadowBlur = 10;
  c.fillStyle = '#fff';
  write(place.name, WIDTH - 44, 84, 40, 'right');
  write(`Level ${card.level + 1}, ${card.difficulty}`, WIDTH - 44, 122, 30, 'right', 600);
  if (card.race) write(`Race, place ${card.race}`, WIDTH - 44, 158, 30, 'right', 600);
  drawArc(c, card);

  // Who, and what they are, on a band in the color of their ball.
  c.shadowBlur = 0;
  c.font = `700 40px ${TYPE}`;
  const title = cardTitle(card);
  const wide = c.measureText(title).width + 84;
  c.fillStyle = ball.main;
  c.beginPath();
  c.moveTo(0, 668);
  c.lineTo(wide, 668);
  c.lineTo(wide - 24, 728);
  c.lineTo(0, 728);
  c.fill();
  c.fillStyle = ball.ink;
  write(title, 44, 712, 40);
  c.fillStyle = '#fff';
  write(card.name || 'Player', 44, 832, 112, 'left', 700, 380);
  c.fillStyle = '#ffe27a';
  write(String(card.score), WIDTH - 44, 832, 132, 'right', 700, 250);

  const facts: [string, string][] = [
    [String(card.coins), 'coins'], [String(card.jumps), 'jumps'], card.knowledge === null ? [`${Math.round(card.seconds)} s`, 'time'] : [`${card.knowledge}%`, 'ball knowledge'],
    card.combo > 1 ? [String(card.combo), 'best combo'] : card.perfect ? [String(card.perfect), 'perfect'] : [`${card.distance} m`, 'best jump'],
  ];
  c.fillStyle = '#ffffff59';
  c.fillRect(44, 868, WIDTH - 88, 3);
  facts.forEach(([value, name], i) => {
    const x = 44 + ((WIDTH - 88) / 4) * (i + 0.5);
    c.fillStyle = '#fff';
    write(value, x, 942, 62, 'center');
    write(name, x, 976, 28, 'center', 600);
  });
  write(location.host, WIDTH / 2, 1036, 28, 'center', 600);

  c.lineWidth = EDGE * 2;
  c.strokeStyle = INK;
  c.strokeRect(0, 0, WIDTH, HEIGHT);
  c.lineWidth = 6;
  c.strokeStyle = ball.main;
  c.strokeRect(EDGE, EDGE, WIDTH - EDGE * 2, HEIGHT - EDGE * 2);
  return canvas;
}

/** The farthest jump, with the ball near the end of it. */
function drawArc(c: CanvasRenderingContext2D, { arc, ball, distance }: Card): void {
  if (arc.length < 2) return;
  const xs = arc.map((p) => p.x);
  const ys = arc.map((p) => p.y);
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(SKY.width / (right - left || 1), SKY.height / (high - low || 1));
  const at = (p: Vec) => ({
    x: SKY.x + SKY.width / 2 + (p.x - (left + right) / 2) * scale,
    y: SKY.y + SKY.height / 2 - (p.y - (low + high) / 2) * scale,
  });
  const points = arc.map(at);
  // Through the middle of each pair of points, which rounds the corners off.
  c.beginPath();
  c.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    c.quadraticCurveTo(points[i].x, points[i].y, (points[i].x + points[i + 1].x) / 2, (points[i].y + points[i + 1].y) / 2);
  }
  const end = points[points.length - 1];
  c.lineTo(end.x, end.y);
  c.setLineDash([2, 21]);
  c.lineCap = 'round';
  c.lineWidth = 11;
  c.strokeStyle = '#fff';
  c.stroke();
  c.setLineDash([]);

  const r = 52;
  c.save();
  c.beginPath();
  c.arc(end.x, end.y, r - 1, 0, Math.PI * 2);
  c.fillStyle = INK;
  c.fill();
  c.restore();
  c.save();
  c.shadowColor = 'transparent';
  c.drawImage(ballSkin(ball), end.x - r, end.y - r, r * 2, r * 2);
  c.drawImage(ballLight(ball), end.x - r, end.y - r, r * 2, r * 2);
  c.restore();
  if (!distance) return;
  const top = points.reduce((a, b) => (b.y < a.y ? b : a));
  c.font = `700 38px ${TYPE}`;
  c.textAlign = 'center';
  c.fillStyle = '#fff';
  c.fillText(`Best jump ${distance} m`, Math.min(WIDTH - 170, Math.max(170, top.x)), top.y - 34);
}
