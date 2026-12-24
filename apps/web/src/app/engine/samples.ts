/** The images everybody has. All of them are drawn here, on a square of 400. */
export const SAMPLES = [
  { id: 'roundel', name: 'Roundel' },
  { id: 'star', name: 'Star' },
  { id: 'chevron', name: 'Chevrons' },
  { id: 'hazard', name: 'Hazard' },
] as const;

const SIDE = 400;
type Points = readonly (readonly [number, number])[];

export const drawSample = (name: string): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const x = canvas.getContext('2d')!;
  const shape = (color: string, points: Points) => {
    x.fillStyle = color;
    x.beginPath();
    for (const [left, top] of points) x.lineTo(left, top);
    x.fill();
  };
  const disc = (color: string, radius: number) => {
    x.fillStyle = color;
    x.beginPath();
    x.arc(200, 200, radius, 0, Math.PI * 2);
    x.fill();
  };
  const star = (outer: number, inner: number): Points =>
    Array.from({ length: 10 }, (_, i) => {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const radius = i % 2 ? inner : outer;
      return [200 + Math.cos(angle) * radius, 214 + Math.sin(angle) * radius] as const;
    });
  switch (name) {
    case 'star':
      shape('#f4f4f0', star(200, 80));
      shape('#b3242b', star(168, 67));
      break;
    case 'chevron':
      for (const y of [40, 150, 260]) shape('#f5c400', [[200, y - 30], [360, y + 70], [360, y + 130], [200, y + 30], [40, y + 130], [40, y + 70]]);
      break;
    case 'hazard':
      x.beginPath();
      x.rect(0, 130, 400, 140);
      x.clip();
      x.fillStyle = '#f5c400';
      x.fillRect(0, 130, 400, 140);
      for (let i = -2; i < 7; i++) shape('#26292b', [[i * 80, 270], [i * 80 + 40, 270], [i * 80 + 140, 130], [i * 80 + 100, 130]]);
      break;
    default:
      disc('#c6cbca', 195);
      disc('#566167', 164);
      shape('#c6cbca', [[200, 80], [300, 290], [200, 240], [100, 290]]);
  }
  return canvas;
};
