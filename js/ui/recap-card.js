// A self-contained, portrait export. Only workout data and local artwork go
// into the pixels, never a screenshot of the account or the surrounding UI.
import { fmtClock, fmtShort, DOW_LETTER } from '../core/dates.js';
import { fragment } from '../core/dom.js';
import { recordLoadLabel } from '../domain/workout-recap.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { fromKg } from '../domain/load-values.js';
import { readableOn, inkFor } from '../domain/theme.js';
import { state } from '../state.js';
import { exerciseIcon, wireGuideArt } from './exercise-guide.js';
import { rankBadge } from './strength.js';
import { streakFlame } from './streak.js';
import { icons, navIcons } from './icons.js';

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
  drawBadge(ctx,badge,x,y,size,opacity);
}

function drawBadge(ctx, badge, x, y, size, opacity = 1) {
  const svg = badge.querySelector('svg') || badge;
  const box = svg.viewBox.baseVal;
  badge.style.visibility = 'hidden';
  badge.style.position = 'fixed';
  document.body.append(badge);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / box.height, size / box.height);
  ctx.translate(-box.width / 2, -box.height / 2);
  try {
    // Keep the SVG's internal transforms, including the mirrored streak wings.
    const inverse = svg.getCTM().inverse();
    for (const path of badge.querySelectorAll('path,circle,rect')) {
      const style = getComputedStyle(path);
      const shape = new Path2D(path.getAttribute('d') || '');
      // The app's clock and calendar use SVG primitives as well as paths.
      if (path.localName === 'circle') {
        shape.arc(path.cx.baseVal.value,path.cy.baseVal.value,path.r.baseVal.value,0,Math.PI*2);
      } else if (path.localName === 'rect') {
        shape.roundRect(path.x.baseVal.value,path.y.baseVal.value,path.width.baseVal.value,path.height.baseVal.value,path.rx.baseVal.value);
      }
      const m = inverse.multiply(path.getCTM());
      ctx.save();
      ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);
      ctx.globalAlpha = Number(style.opacity) * opacity;
      if (style.fill !== 'none') {
        ctx.fillStyle = style.fill;
        ctx.fill(shape, style.fillRule);
      }
      if (style.stroke !== 'none') {
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = parseFloat(style.strokeWidth);
        ctx.lineCap = style.strokeLinecap;
        ctx.lineJoin = style.strokeLinejoin;
        ctx.stroke(shape);
      }
      ctx.restore();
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
export async function renderStatsCard(canvas, report, {label:period,change,time}) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const {text, label, ink, muted, accent} = poster(ctx);
  const [mark] = await Promise.all([ouroboros(accent),
    document.fonts.load('800 90px "Inter Display"').catch(()=>{}),
    document.fonts.load('400 50px Inter').catch(()=>{})]);
  if (mark) ctx.drawImage(mark,left-8,24,120,120);
  text('Gym Tracker',mark ? left+130 : left,86,48,360,ink,800);
  label(report.yearReview ? period+' in review' : period,right,86,438,muted,'right');
  const days = number(report.streak);
  const countWidth = Math.min(days.length * 82,220);
  const flame = fragment(streakFlame(report.streak)).firstElementChild;
  flame.style.color = ink;
  drawBadge(ctx,flame,822-countWidth/2,251,152);
  text(days,910,258,128,countWidth,ink,800,'center',-.03);
  label(report.yearReview ? 'best streak' : report.ongoing ? 'day streak' : 'closing streak',834,371,350,ink,'center');
  text(number(report.current.workouts),left-6,258,182,535,ink,800,'left',-.03);
  text(report.current.workouts === 1 ? 'workout' : 'workouts',left,371,68,538,accent,800);

  const promotions = report.progress?.promotions || [];
  const rank = report.rank;
  const stats = [['Gym days',number(report.days.length),navIcons.calendar],['Time',time,icons.clock],
    ['Working sets',number(report.current.sets),icons.layers]];
  function symbol(icon,x,y,size) {
    const svg = fragment(icon).firstElementChild;
    svg.style.color = accent;
    drawBadge(ctx,svg,x,y,size);
  }
  function metrics(rows,y) {
    rows.forEach(([key,value,icon],i) => {
      const x = left+span*(i+.5)/3;
      if (icon) symbol(icon,x,y-80,report.annual ? 56 : 64);
      else emblem(ctx,rank,x,y-80,64);
      text(value,x,y,76,286,ink,800,'center');
      label(key,x,y+65,292,muted,'center');
    });
  }

  if (report.annual) {
    // Twelve aligned calendars, Monday first. Each date occupies one square,
    // even if the user logged more than one session that day.
    report.months.forEach((month,i) => {
      const x = left+18+i%3*333, y = 466+Math.floor(i/3)*253;
      text(month.name,x,y,42,232,ink,700);
      for (const d of month.days) {
        ctx.fillStyle = d.trained ? accent : ink + (d.future ? '12' : '29');
        ctx.beginPath();
        ctx.roundRect(x+34*(d.pos%7),y+36+31*Math.floor(d.pos/7),25,25,5);
        ctx.fill();
      }
    });
    metrics(stats,1574);
    const unit = state.settings.weightUnit === 'lb' ? 'lb' : 'kg';
    const volume = report.current.volume ? number(Math.round(fromKg(report.current.volume,unit))) : '—';
    const standing = rank ? rank.name : 'Unranked';
    metrics([['Volume · '+unit,volume,icons.dumbbell],['Rank-ups',number(promotions.length),icons.trend],
      ['Rank',standing,rank ? null : icons.star]],1796);
  } else {
    const dates = report.months[0].days;
    const rows = Math.ceil((dates.at(-1).pos+1)/7), cell = span/7;
    const pitch = Math.min(148,768/rows);
    DOW_LETTER.forEach((day,i) => text(day,left+cell*(i+.5),478,38,cell,muted,600,'center'));
    for (const d of dates) {
      const x = left+cell*(d.pos%7+.5), y = 524+(Math.floor(d.pos/7)+.5)*pitch;
      if (d.trained) {
        ctx.fillStyle = d.rank ? d.rank.color+'35' : accent;
        ctx.beginPath();
        ctx.roundRect(x-55,y-55,110,110,20);
        ctx.fill();
      }
      if (d.rank) emblem(ctx,d.rank,x,y-25,54);
      text(d.day,x,y+(d.rank ? 28 : 0),45,90,d.trained ? (d.rank ? ink : inkFor(accent)) : d.future ? ink+'55' : muted,
        d.trained ? 800 : 400,'center');
    }
    const mid = (524 + rows*pitch + 1610)/2;
    if (promotions.length) {
      symbol(icons.trend,left+26,mid-78,54);
      text(promotions.length + (promotions.length === 1 ? ' rank-up' : ' rank-ups'),left+68,mid-78,48,span-68,ink,800);
      const recent = promotions.slice(0,3).reverse();
      recent.forEach(({date,rank},i)=>{
        const x = left + i*span/recent.length;
        emblem(ctx,rank,x+43,mid+35,88);
        text(rank.name,x+106,mid+9,43,span/recent.length-116,ink,800);
        text(fmtShort(date),x+106,mid+64,36,span/recent.length-116,muted,500);
      });
    } else {
      if (rank) emblem(ctx,rank,left+60,mid,114);
      text(rank ? rank.name+' · '+rank.lp+' LP' : 'Unranked',rank ? left+140 : left,mid,56,span-140,ink,800);
    }
    metrics(stats,change ? 1680 : 1748);
    if (change) text(change,540,1840,44,span,accent,700,'center');
  }
  return canvas;
}
