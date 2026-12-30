// A self-contained, portrait export. Only workout data and local artwork go
// into the pixels, never a screenshot of the account or the surrounding UI.
import { fmtClock, fmtShort, DOW_LETTER, MONTHS } from '../core/dates.js';
import { fragment } from '../core/dom.js';
import { recordLoadLabel } from '../domain/workout-recap.js';
import { calendarRankLabel } from '../domain/calendar.js';
import { RANKS } from '../domain/ranks.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { fromKg } from '../domain/load-values.js';
import { readableOn, inkFor } from '../domain/theme.js';
import { state } from '../state.js';
import { exerciseIcon, wireGuideArt } from './exercise-guide.js';
import { rankBadge } from './strength.js';

const width = 1080, height = 1920, left = 72, right = width - left, span = right - left;
const number = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const signed = n => (n > 0 ? '+' : '') + number(n);
const clock = seconds => fmtClock(Math.round(seconds));

function recordValue(record, unit) {
  const { metric, weight, value } = record;
  const load = kg => [number(fromKg(kg, unit)), unit, recordLoadLabel(record)].filter(Boolean).join(' ');
  if (metric === 'weight') return load(value);
  const result = metric === 'seconds' ? clock(value) : number(value) + ' reps';
  return result + (weight > 0 ? ' at ' + load(weight) : '');
}

// Prefer a nearby word break, with a code-point-safe fallback for imported
// names without spaces. The painter also limits each line to a readable size.
function titleLines(name, limit) {
  const letters = Array.from(name.trim());
  if (letters.length <= limit) return [name];
  const middle = Math.ceil(letters.length / 2);
  let split = middle;
  for (let d = 0; d < 5; d++) {
    if (letters[middle + d] === ' ') { split = middle + d; break; }
    if (letters[middle - d] === ' ') { split = middle - d; break; }
  }
  return [letters.slice(0, split).join(''), letters.slice(split).join('')];
}

// Use the guide's tint, transparent edges and exact attachment/grip. Dropping
// the thumbnail class keeps the full resolution regardless of screen density.
async function artwork(exercises) {
  for (const exercise of exercises) {
    const img = fragment(exerciseIcon(exercise, true, true)).querySelector('img[data-guide-source]');
    if (!img) continue;
    const host = document.createElement('div');
    host.hidden = true;
    img.className = '';
    img.loading = 'eager';
    // Let decode finish before the guide's load handler can cache a cutout.
    // WebKit can otherwise capture the first WebP as a transparent bitmap.
    img.removeAttribute('data-guide-source');
    host.append(img);
    document.body.append(host);
    try {
      try { await img.decode(); }
      catch {
        const thumb = img.dataset.guideFallback;
        if (!thumb?.startsWith(location.origin + '/')) continue;
        img.src = thumb;
        await img.decode();
      }
      img.setAttribute('data-guide-source', '');
      wireGuideArt(host);
      return { image: host.querySelector('canvas') || img, exercise };
    } catch { /* Offline without this drawing. Try another completed lift. */ }
    finally { host.remove(); }
  }
  return null;
}

// The same still frame as the sign-in and loading screens, tinted for this theme.
async function ouroboros(color) {
  const image = new Image();
  image.src = new URL('../../snake-still.png', import.meta.url).href;
  try { await image.decode(); } catch { return null; }
  const mark = document.createElement('canvas');
  mark.width = image.naturalWidth;
  mark.height = image.naturalHeight;
  const ctx = mark.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = .8;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, mark.width, mark.height);
  return mark;
}

// Paint the app's own vector paths and computed tier colors directly. No
// external SVG fetch, serialized HTML, or temporary object URL is needed.
function emblem(ctx, rank, x, y, size, opacity = 1) {
  const badge = fragment(rankBadge(rank)).firstElementChild;
  badge.style.setProperty('--rank-color', rank.color);
  badge.style.visibility = 'hidden';
  badge.style.position = 'fixed';
  document.body.append(badge);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 72, size / 72);
  ctx.translate(-32, -36);
  try {
    for (const path of badge.querySelectorAll('path')) {
      const style = getComputedStyle(path);
      const shape = new Path2D(path.getAttribute('d'));
      ctx.globalAlpha = Number(style.opacity) * opacity;
      ctx.fillStyle = style.fill;
      ctx.fill(shape, style.fillRule);
      if (style.stroke !== 'none') {
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = parseFloat(style.strokeWidth);
        ctx.stroke(shape);
      }
    }
  } finally { badge.remove(); ctx.restore(); }
}

function poster(ctx) {
  const root = document.documentElement, css = getComputedStyle(root);
  const color = key => css.getPropertyValue('--' + key).trim();
  const bg = color('page-bg') || color('bg');
  const ink = readableOn(color('text'), [bg]);
  const accent = readableOn(color('accent-text'), [bg]);
  const glass = root.hasAttribute('data-glass-surfaces');
  const muted = ink + 'bf';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  if (root.hasAttribute('data-star-background')) {
    // Identical sky for the preview and every export.
    for (let i = 1; i < 260; i++) {
      ctx.beginPath();
      ctx.arc((i * 733) % width, (i * i * 701) % height, .9 + (i % 5) * .45, 0, Math.PI * 2);
      ctx.fillStyle = i % 6 ? ink + '47' : accent + '99';
      ctx.fill();
    }
  }
  function text(value, x, y, size, max, fill = ink, weight = 800, align = 'left', tracking = -.012, min = 0) {
    let str = String(value).trim();
    // Static cuts keep bold numbers consistent on WebKit canvas, which can
    // paint every weight of the variable face with its regular outlines.
    const face = weight === 800 ? '800 ' + size + 'px "Inter Display"' : weight + ' ' + size + 'px Inter';
    ctx.font = face + ', Geist, sans-serif';
    ctx.letterSpacing = size * tracking + 'px';
    if (min && ctx.measureText(str).width * min > max * size) {
      const letters = Array.from(str);
      do { letters.pop(); str = letters.join('') + '…'; }
      while (letters.length && ctx.measureText(str).width * min > max * size);
    }
    const scale = Math.min(1, max / ctx.measureText(str).width);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, 0, 0);
    ctx.restore();
  }
  function label(value, x, y, max = span, fill = muted, align = 'left') {
    text(value, x, y, 38, max, fill, 400, align, 0);
  }
  function orbit(x, y, radius) {
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 2.2);
    glow.addColorStop(0, accent + (glass ? '51' : '33'));
    glow.addColorStop(1, accent + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(-width, -height, width * 2, height * 2);
    const arc = (r, start, end, opacity, thickness) => {
      ctx.beginPath();
      ctx.arc(0, 0, radius * r, start, end);
      ctx.strokeStyle = accent + opacity;
      ctx.lineWidth = thickness;
      ctx.stroke();
    };
    arc(1, 0, 2 * Math.PI, '47', 2);
    if (glass) {
      const gloss = ctx.createLinearGradient(-radius, -radius, radius, radius);
      gloss.addColorStop(0, ink + '28');
      gloss.addColorStop(.52, ink + '03');
      gloss.addColorStop(1, accent + '14');
      ctx.fillStyle = gloss;
      ctx.fill();
    }
    arc(1, 3.65, 4.77, 'cd', 6);
    arc(1, .52, 1.15, 'ab', 6);
    ctx.setLineDash([2, 14]);
    arc(1.075, 0, Math.PI * 2, '80', 11);
    ctx.restore();
  }
  return { text, label, orbit, ink, muted, accent };
}

export async function renderRecapCard(canvas, recap, style = 'summary') {
  const { date, day, records, lifts, muscles, overall, previous, highlights } = recap;
  const { after: rank, delta } = overall;
  const performance = style === 'performance';
  const featuredRank = performance && rank;
  const unit = state.settings.weightUnit === 'lb' ? 'lb' : 'kg';
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const { text, label, orbit, ink, muted, accent } = poster(ctx);
  const [art, mark] = await Promise.all([artwork(highlights), ouroboros(accent),
    document.fonts.load('800 90px "Inter Display"').catch(() => {}),
    document.fonts.load('600 40px Inter').catch(() => {}),
    document.fonts.load('400 50px Inter').catch(() => {}),
  ]);
  const title = titleLines(day || 'Workout', 19);
  const cx = performance ? 540 : 789, cy = performance ? 536 : 656;
  const size = performance ? 350 : 494;
  orbit(cx, cy, size * .465);
  if (featuredRank) emblem(ctx, rank, cx, cy, 308);
  else if (art) ctx.drawImage(art.image, cx - size / 2, cy - size / 2, size, size);
  else if (mark) ctx.drawImage(mark, cx - size * .37, cy - size * .37, size * .74, size * .74);
  else text(recap.sets, cx, cy, 140, size * .7, ink, 800, 'center');

  const showBrand = mark && (art || featuredRank);
  if (showBrand) ctx.drawImage(mark, left - 6, 50, 106, 106);
  text('Gym Tracker', showBrand ? left + 122 : left, 106, 48, 420, ink, 400, 'left', 0);
  label(fmtShort(date) + ' ' + date.slice(0, 4), right, 108, 355, muted, 'right');
  const center = performance ? 'center' : 'left';
  const anchor = performance ? 540 : left;
  if (title.length === 2) {
    title.forEach((line, i) => text(line, anchor, 236 + i * 66, 66, span, ink, 800, center, -.012, 46));
  } else text(title[0], anchor, performance ? 266 : 314, performance ? 98 : 138, span, ink, 800, center, -.022);

  const metrics = [
    ['volume', 'Volume · ' + unit, number(fromKg(recap.volume, unit))],
    ['reps', 'Reps', number(recap.reps)],
    ['seconds', 'Timed work', clock(recap.seconds)],
    ['sets', 'Sets', number(recap.sets)],
    ['exercises', 'Exercises', number(recap.exercises)],
    ['duration', 'Duration', clock(recap.duration)],
  ].filter(([key]) => recap[key] > 0);
  const [key, metric, value] = metrics[0] || ['sets', 'Sets', number(recap.sets)];
  const change = previous?.[key] > 0 ? signed(Math.round((recap[key] / previous[key] - 1) * 1000) / 10) +
    '% vs ' + fmtShort(previous.date) : '';
  const gain = delta ? signed(delta) + ' LP' : '';
  const lp = rank && number(rank.lp) + (gain ? ' LP now' : ' LP');
  if (featuredRank) {
    text(rank.name, 540, 778, 116, span, ink, 800, 'center');
    text([gain, lp].filter(Boolean).join('   ·   '), 540, 882, 54, span, accent, 800, 'center');
  } else if (performance) {
    text(value, 540, 790, 142, span, ink, 800, 'center');
    label(metric, 540, 899, span, accent, 'center');
  } else {
    label(metric, left, 526, 444, accent);
    text(value, left, 655, 168, 431, ink, 800, 'left', -.022);
    text(change || 'Workout saved', left, 772, 44, 436, muted, 600);
  }

  // Use the entire width when a session has no clock or only timed work.
  const stats = metrics.slice(1).filter(([id]) => metrics.length <= 5 || id !== 'exercises');
  const step = span / Math.max(1, stats.length);
  stats.forEach(([, title, total], i) => {
    const x = left + step * (i + .5);
    text(total, x, 1050, 70, step - 28, ink, 800, 'center');
    label(title, x, 1125, step - 16, muted, 'center');
  });

  // Sections collapse independently for first sessions, unranked movements,
  // and workouts with no comparable history.
  const sections = [];
  if (rank && !featuredRank) sections.push(y => {
    emblem(ctx, rank, left + 74, y, 168);
    label('Strength rank', left + 181, y - 43, 456);
    text(rank.name, left + 181, y + 32, 71, 474);
    text(gain || lp, right, y + (gain ? -25 : 0), 62, 250, accent, 800, 'right');
    if (gain) text(lp, right, y + 39, 38, 250, muted, 600, 'right');
  });
  const focus = records[0] || lifts[0];
  if (focus || highlights.length) sections.push(y => {
    const exercise = focus?.exercise || art?.exercise || highlights[0];
    const picture = featuredRank && art && art.exercise === highlights[0] && exercise.name === art.exercise.name;
    const x = picture ? left + 196 : left;
    if (picture) ctx.drawImage(art.image, left - 12, y - 94, 188, 188);
    let best = '', heading = 'Exercise', headerWidth = 350;
    if (records.length) {
      best = recordValue(focus, unit);
      heading = best.length > 15 ? 'PR' : 'Personal record';
      if (heading === 'PR') headerWidth = 74;
      if (records.length > 1) {
        heading = 'PR 1 of ' + records.length;
        headerWidth = 177;
      }
    } else if (focus) {
      heading = 'Lift rank';
      best = focus.delta == null ? focus.after.name : signed(focus.delta) + ' LP';
    }
    const lines = titleLines(exerciseDisplayName(exercise.name), picture ? 25 : 31);
    const top = y - (lines.length > 1 ? 66 : 50);
    label(heading, x, top, headerWidth, accent);
    if (best) text(best, right, top, 44, right - x - headerWidth - 14, ink, 800, 'right');
    lines.forEach((line, i) => text(line, x, lines.length > 1 ? y + 6 + i * 54 : y + 34,
      lines.length > 1 ? 52 : 64, right - x, ink, 800, 'left', -.012, 38));
  });
  if (performance && (featuredRank || change)) sections.push(y => {
    label(metric, left, y - (featuredRank ? 43 : 0), 405);
    if (featuredRank) text(value, left, y + 36, 76, 404);
    if (change) text(change, right, y, 52, 512, accent, 800, 'right');
  });
  if (muscles.length) sections.push(y => {
    const top = muscles.slice(0, 3);
    const gap = 54, cell = (span + gap) / top.length - gap;
    top.forEach(({ name, sets }, i) => {
      const x = left + i * (cell + gap);
      label(name, x, y - 39, cell);
      text(sets + (sets === 1 ? ' set' : ' sets'), x, y + 32, 54, cell, ink, 800);
    });
  });
  const spacing = 674 / Math.max(1, sections.length);
  sections.forEach((draw, i) => draw(1192 + spacing * (i + .5)));
  return canvas;
}

// A standalone calendar poster. No screen capture, account or session names.
export async function renderStatsCard(canvas, report, {label:period,change,time,points}) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const {text, label, orbit, ink, muted, accent} = poster(ctx);
  const [mark] = await Promise.all([ouroboros(accent),
    document.fonts.load('800 90px "Inter Display"').catch(()=>{}),
    document.fonts.load('400 50px Inter').catch(()=>{})]);
  const dot = (x,y,r,fill) => {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  if (mark) ctx.drawImage(mark,left-6,44,92,92);
  text('Gym Tracker',mark ? left+106 : left,92,46,360,ink,800);
  label(period,right,92,438,muted,'right');
  orbit(838,282,119);
  text(number(report.streak),838,254,96,197,accent,800,'center');
  label(report.journey ? 'best streak' : report.ongoing ? 'day streak' : 'closing streak',838,336,198,ink,'center');
  text(number(report.current.workouts),left-6,240,182,535,ink,800,'left',-.055);
  text(report.current.workouts === 1 ? 'workout' : 'workouts',left,371,68,538,accent,800);

  if (report.journey) {
    text('Your journey',left,480,60,span,ink,800);
    // Fit long histories by grouping adjacent years, retaining every workout.
    const rows = [], size = Math.ceil(report.timeline.length/8);
    for (let i=0;i<report.timeline.length;i+=size) {
      const group = report.timeline.slice(i,i+size);
      const key = item => item.key.length === 4 ? item.key : MONTHS[Number(item.key.slice(5))-1].slice(0,3);
      rows.push({label:key(group[0]) + (group.length > 1 ? ' – ' + key(group.at(-1)) : ''),
        total:group.reduce((sum,item)=>sum+item.workouts,0)});
    }
    const max = Math.max(...rows.map(row=>row.total));
    rows.forEach((row,i)=>{
      const y = 530 + (i+.5)*610/rows.length;
      text(row.label,left,y,42,215,ink,700);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(left+240,y-15,Math.max(6,560*row.total/max),30,15);
      ctx.fill();
      text(number(row.total),right,y,46,124,ink,800,'right');
    });
  } else if (report.annual) {
    report.months.forEach((month,i) => {
      const x = left + i%4*240, y = 474+Math.floor(i/4)*234;
      text(month.name,x,y,40,208,muted);
      for (const d of month.days) {
        ctx.fillStyle = d.trained ? accent : ink + (d.future ? '18' : '3b');
        ctx.beginPath();
        ctx.roundRect(x+32*(d.pos%7),y+35+28*Math.floor(d.pos/7),22,22,4);
        ctx.fill();
      }
    });
  } else {
    const days = report.months[0].days;
    const rows = Math.ceil((days.at(-1).pos+1)/7), cell = span/7;
    DOW_LETTER.forEach((day,i) => label(day,left+cell*(i+.5),475,cell,muted,'center'));
    for (const d of days) {
      const x = left+cell*(d.pos%7+.5), y = 509+(Math.floor(d.pos/7)+.5)*609/rows;
      if (d.rank) {
        ctx.fillStyle = d.rank.color + '25';
        ctx.beginPath();
        ctx.roundRect(x-61,y-39,122,91,16);
        ctx.fill();
        emblem(ctx,d.rank,x,y-37,43);
        text(calendarRankLabel(d.rank),x,y,25,114,ink,700,'center');
        text(d.day,x,y+32,36,82,ink,800,'center');
      } else {
        if (d.trained) dot(x,y,42,accent);
        text(d.day,x,y+1,42,82,d.trained ? inkFor(accent) : d.future ? ink+'55' : muted,d.trained ? 800 : 400,'center');
      }
    }
  }
  const rank = report.rank;
  const standing = rank ? rank.name + ' · ' + rank.lp + ' LP' : 'Unranked';
  if (report.annual) {
    const target = rank?.next ? rank.lpToNext + ' LP to ' + rank.next.name : rank ? 'Top tier' : 'Rank ladder';
    text(standing,left,1194,54,528,ink,800);
    label(target,right,1194,391,muted,'right');
    for (const tier of RANKS) {
      const active = rank?.id === tier.id;
      const x = left + (tier.index+.5)*span/RANKS.length;
      if (active) dot(x,1290,48,accent+'32');
      emblem(ctx,active ? rank : tier,x,1290,active ? 84 : 63,
        !rank || tier.index > rank.index ? .43 : 1);
      if (active) dot(x,1345,6,accent);
    }
  } else {
    const {promotions} = report.progress;
    if (promotions.length) {
      text(promotions.length + (promotions.length === 1 ? ' rank-up' : ' rank-ups'),left,1185,46,span,ink,800);
      const recent = promotions.slice(0,3).reverse();
      recent.forEach(({date,rank},i)=>{
        const x = left + i*span/recent.length;
        emblem(ctx,rank,x+43,1280,84);
        text(rank.name,x+100,1258,39,span/recent.length-112,ink,800);
        text(fmtShort(date)+(report.journey ? ' '+date.slice(0,4) : ''),x+100,1307,33,span/recent.length-112,muted,500);
      });
    } else {
      if (rank) emblem(ctx,rank,left+60,1248,114);
      text(standing,rank ? left+140 : left,1248,56,span-140,ink,800);
    }
  }
  const metrics = [['Gym days',report.days.length],['Time',time],['Working sets',number(report.current.sets)]];
  metrics.forEach(([key,value],i) => {
    const x = left+span*(i+.5)/3;
    text(value,x,1420,85,292,ink,800,'center');
    label(key,x,1501,292,muted,'center');
  });
  // The graph uses the same cumulative series as the final slide.
  text('Cumulative sets',left,1584,32,450,muted,600);
  text(report.journey ? period : fmtShort(report.start)+' – '+fmtShort(report.end),right,1584,32,450,muted,600,'right');
  ctx.save();
  ctx.translate(left,1620);
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  ctx.lineWidth = 9;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = accent;
  ctx.stroke();
  dot(span,points.at(-1)[1],15,accent);
  ctx.restore();
  text(change,540,1830,49,span,accent,800,'center');
  return canvas;
}
