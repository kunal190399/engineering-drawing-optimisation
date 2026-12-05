import { PNG } from 'pngjs';

export function interpret(buffer, text) {
  const dimensions = text.match(/PANEL\s+(\d+)\s*[xX×]\s*(\d+)/i);
  if (!dimensions) throw new Error('OCR could not read a PANEL width x height annotation.');
  const [, width, height] = dimensions.map(Number);
  if (width < 100 || height < 100 || width > 2000 || height > 2000) throw new Error('Panel dimensions must be 100–2000 mm.');
  const { width: pixelsX, height: pixelsY, data } = PNG.sync.read(buffer);
  const red = new Set();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 140 && data[i+1] < 100 && data[i+2] < 100 && data[i+3] > 200) red.add(i / 4);
  }
  const obstacles = [];
  while (red.size) {
    const first = red.values().next().value;
    red.delete(first);
    const queue = [first];
    let left = pixelsX, top = pixelsY, right = 0, bottom = 0;
    for (const index of queue) {
      const x = index % pixelsX, y = Math.floor(index / pixelsX);
      left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y);
      for (const neighbor of [x > 0 ? index-1 : -1, x+1 < pixelsX ? index+1 : -1, index-pixelsX, index+pixelsX]) {
        if (red.delete(neighbor)) queue.push(neighbor);
      }
    }
    if (queue.length >= 16) obstacles.push([left / pixelsX * width, top / pixelsY * height,
      (right+1) / pixelsX * width, (bottom+1) / pixelsY * height]);
  }
  return { width, height, obstacles };
}

export function optimise({ width, height, obstacles }, count, budget) {
  let seed = 41;
  const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
  const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
  const inside = ([x,y], [l,t,r,b], margin = 0) => x > l-margin && x < r+margin && y > t-margin && y < b+margin;
  const grid = Array.from({length: 360}, (_,i) => [(i%24+.5)*width/24,(Math.floor(i/24)+.5)*height/15])
    .filter(p => !obstacles.some(box => inside(p,box)));
  if (!grid.length) return [];
  const evaluate = points => {
    if (points.some((p,i) => obstacles.some(box => inside(p,box,15)) || points.slice(0,i).some(q => distance(p,q) < 40))) return null;
    const cost = +(count*65 + points.reduce((sum,p) => sum+distance(p,[15,height-15])*.12,0)).toFixed(2);
    if (cost > budget) return null;
    const coverage = +(100*grid.filter(p => points.some(q => distance(p,q) <= Math.min(width,height)*.32)).length/grid.length).toFixed(1);
    return { points, cost, coverage, score: coverage - 12*cost/budget };
  };
  const point = () => [15+random()*(width-30),15+random()*(height-30)].map(Math.round);
  let parents = [];
  for (let generation=0; generation<55; generation++) {
    const trials = Array.from({length:64}, (_,i) => {
      if (i < 12 || !parents.length) return Array.from({length:count},point);
      const a = parents[Math.floor(random()*parents.length)], b = parents[Math.floor(random()*parents.length)];
      return a.points.map((p,j) => {
        const source = random() < .5 ? p : b.points[j];
        if (random() > .32) return source;
        return source.map((v,k) => Math.round(Math.max(15,Math.min([width,height][k]-15,v+(random()-.5)*110))));
      });
    });
    const distinct = new Map([...parents,...trials.map(evaluate).filter(Boolean)].map(item => [item.points.map(p=>p.join(',')).sort().join('|'),item]));
    parents = [...distinct.values()].sort((a,b)=>b.score-a.score).slice(0,16);
  }
  return parents.slice(0,5);
}
