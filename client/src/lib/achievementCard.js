// Original TraceWise Achievement Card PNG generator using Canvas 2D.
// Matches TraceWise's charcoal, graphite, brushed-metal, and champagne-gold
// aesthetic without modifying any existing UI, CSS, or backend files.

const PALETTES = {
  bronze: {
    rimLight: '#efc39b',
    rimMid: '#b87b4b',
    rimDark: '#5b361a',
    plateHi: '#f3d2b3',
    plateMid: '#c48756',
    plateLo: '#87542d',
    glow: 'rgba(196, 135, 86, 0.24)',
    accent: '#e2ae80',
  },
  silver: {
    rimLight: '#f2f4f6',
    rimMid: '#a7aaac',
    rimDark: '#4f5458',
    plateHi: '#f5f6f7',
    plateMid: '#b9bec2',
    plateLo: '#777c80',
    glow: 'rgba(200, 206, 210, 0.22)',
    accent: '#d9dbdc',
  },
  gold: {
    rimLight: '#f6ecd2',
    rimMid: '#c2a16b',
    rimDark: '#57441f',
    plateHi: '#f3e7c9',
    plateMid: '#d2bb8d',
    plateLo: '#9a7c4a',
    glow: 'rgba(228, 203, 154, 0.28)',
    accent: '#e4cb9a',
  },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, currentY);
  return currentY;
}

function drawCircuitBackdrop(ctx, w, h, accent) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1.2;

  const traces = [
    [
      [40, 120],
      [190, 120],
      [230, 160],
      [350, 160],
    ],
    [
      [w - 40, 140],
      [w - 220, 140],
      [w - 260, 185],
      [w - 410, 185],
    ],
    [
      [70, h - 135],
      [240, h - 135],
      [285, h - 90],
      [440, h - 90],
    ],
    [
      [w - 75, h - 115],
      [w - 260, h - 115],
      [w - 300, h - 155],
      [w - 460, h - 155],
    ],
  ];

  for (const pts of traces) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();

    const end = pts[pts.length - 1];
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(end[0], end[1], 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawRegularPolygon(ctx, cx, cy, r, sides, rotationDeg = -90) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const rad = ((rotationDeg + (i * 360) / sides) * Math.PI) / 180;
    const x = cx + r * Math.cos(rad);
    const y = cy + r * Math.sin(rad);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawMedallion(ctx, cx, cy, palette, tier) {
  ctx.save();
  const isGold = tier.id === 'gold';
  const isSilver = tier.id === 'silver';
  const scale = 2.4;

  // Radial ambient aura
  const aura = ctx.createRadialGradient(cx, cy, 24, cx, cy, 195);
  aura.addColorStop(0, palette.glow);
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, 195, 0, Math.PI * 2);
  ctx.fill();

  // Orbital ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.36);
  ctx.scale(1, 0.34);
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = isGold ? 0.52 : 0.32;
  ctx.lineWidth = isGold ? 2.4 : 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 146, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Outer recessed socket
  ctx.fillStyle = '#07080a';
  ctx.beginPath();
  ctx.arc(cx, cy, 46 * scale, 0, Math.PI * 2);
  ctx.fill();

  const ringGrad = ctx.createLinearGradient(cx - 108, cy - 108, cx + 108, cy + 108);
  ringGrad.addColorStop(0, palette.rimLight);
  ringGrad.addColorStop(0.45, palette.rimMid);
  ringGrad.addColorStop(1, palette.rimDark);

  const crestGrad = ctx.createLinearGradient(cx - 56, cy - 56, cx + 56, cy + 56);
  crestGrad.addColorStop(0, palette.plateHi);
  crestGrad.addColorStop(0.5, palette.plateMid);
  crestGrad.addColorStop(1, palette.plateLo);

  // Distinct outer bezel per tier
  if (isGold) {
    ctx.fillStyle = ringGrad;
    drawRegularPolygon(ctx, cx, cy, 44.5 * scale, 8, -67.5);
    ctx.fill();

    ctx.fillStyle = '#0c0e11';
    drawRegularPolygon(ctx, cx, cy, 41.2 * scale, 8, -67.5);
    ctx.fill();

    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 38.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Cardinal gold lugs
    for (const deg of [0, 90, 180, 270]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.fillStyle = crestGrad;
      roundRect(ctx, -3 * scale, -48 * scale, 6 * scale, 6.5 * scale, 3);
      ctx.fill();
      ctx.restore();
    }
  } else if (isSilver) {
    ctx.fillStyle = ringGrad;
    drawRegularPolygon(ctx, cx, cy, 44 * scale, 12, -90);
    ctx.fill();

    ctx.fillStyle = '#0d0f12';
    ctx.beginPath();
    ctx.arc(cx, cy, 40 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, 38.2 * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 43.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0c0d0f';
    ctx.beginPath();
    ctx.arc(cx, cy, 39.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, 38 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dark brushed dial face
  const faceGrad = ctx.createLinearGradient(cx, cy - 86, cx, cy + 86);
  faceGrad.addColorStop(0, '#2a2f34');
  faceGrad.addColorStop(0.55, '#191c20');
  faceGrad.addColorStop(1, '#101214');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 35.5 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Diagonal metallic glass sheen
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 35.5 * scale, 0, Math.PI * 2);
  ctx.clip();
  const sheenGrad = ctx.createLinearGradient(cx - 80, cy - 80, cx + 40, cy + 40);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  sheenGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.02)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 85, cy - 85);
  ctx.lineTo(cx + 55, cy - 85);
  ctx.lineTo(cx - 45, cy + 70);
  ctx.lineTo(cx - 95, cy + 70);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Calibrated dial ticks
  const tickCount = isGold ? 36 : isSilver ? 24 : 16;
  const majorEvery = isGold ? 3 : isSilver ? 2 : 4;
  for (let i = 0; i < tickCount; i += 1) {
    const angle = (i * Math.PI * 2) / tickCount - Math.PI / 2;
    const isMajor = i % majorEvery === 0;
    const r1 = (isMajor ? 29 : 31.2) * scale;
    const r2 = 34.5 * scale;
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = isMajor ? 0.8 : 0.36;
    ctx.lineWidth = isMajor ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Inner hairline ring
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 25.5 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Center binary-search emblem crest
  const p = (dx, dy) => [cx + dx * scale, cy + dy * scale];
  if (tier.id === 'bronze') {
    ctx.strokeStyle = crestGrad;
    ctx.lineWidth = 2.2 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(...p(-19, -9));
    ctx.lineTo(...p(-23, -9));
    ctx.lineTo(...p(-23, 9));
    ctx.lineTo(...p(-19, 9));
    ctx.moveTo(...p(19, -9));
    ctx.lineTo(...p(23, -9));
    ctx.lineTo(...p(23, 9));
    ctx.lineTo(...p(19, 9));
    ctx.stroke();

    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.moveTo(...p(0, -12));
    ctx.lineTo(...p(10, 0));
    ctx.lineTo(...p(0, 12));
    ctx.lineTo(...p(-10, 0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(26, 17, 9, 0.52)';
    ctx.beginPath();
    ctx.moveTo(...p(0, -6));
    ctx.lineTo(...p(5, 0));
    ctx.lineTo(...p(0, 6));
    ctx.lineTo(...p(-5, 0));
    ctx.closePath();
    ctx.fill();
  } else if (isSilver) {
    ctx.strokeStyle = crestGrad;
    ctx.lineWidth = 2.3 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(...p(-24, -8));
    ctx.lineTo(...p(-17, 0));
    ctx.lineTo(...p(-24, 8));
    ctx.moveTo(...p(24, -8));
    ctx.lineTo(...p(17, 0));
    ctx.lineTo(...p(24, 8));
    ctx.stroke();

    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.moveTo(...p(0, -15.5));
    ctx.lineTo(...p(12.5, 0));
    ctx.lineTo(...p(0, 15.5));
    ctx.lineTo(...p(-12.5, 0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(...p(0, -15.5));
    ctx.lineTo(...p(12.5, 0));
    ctx.lineTo(...p(0, 0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#171a1d';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Gold winged brackets + crown triad + faceted star-diamond
    ctx.strokeStyle = crestGrad;
    ctx.lineWidth = 2.2 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(...p(-26, -10));
    ctx.lineTo(...p(-21, -6));
    ctx.lineTo(...p(-24, 0));
    ctx.lineTo(...p(-21, 6));
    ctx.lineTo(...p(-26, 10));
    ctx.moveTo(...p(26, -10));
    ctx.lineTo(...p(21, -6));
    ctx.lineTo(...p(24, 0));
    ctx.lineTo(...p(21, 6));
    ctx.lineTo(...p(26, 10));
    ctx.stroke();

    // Crown triad
    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.moveTo(...p(0, -24));
    ctx.lineTo(...p(3.5, -17.5));
    ctx.lineTo(...p(-3.5, -17.5));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(...p(-10, -20.5));
    ctx.lineTo(...p(-6, -16));
    ctx.lineTo(...p(-11, -15));
    ctx.closePath();
    ctx.moveTo(...p(10, -20.5));
    ctx.lineTo(...p(11, -15));
    ctx.lineTo(...p(6, -16));
    ctx.closePath();
    ctx.fill();

    // Central faceted diamond
    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.moveTo(...p(0, -15));
    ctx.lineTo(...p(14, 0));
    ctx.lineTo(...p(0, 15));
    ctx.lineTo(...p(-14, 0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.moveTo(...p(0, -15));
    ctx.lineTo(...p(14, 0));
    ctx.lineTo(...p(0, 0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1a1409';
    ctx.beginPath();
    ctx.moveTo(...p(0, -7));
    ctx.lineTo(...p(6, 0));
    ctx.lineTo(...p(0, 7));
    ctx.lineTo(...p(-6, 0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.plateHi;
    ctx.beginPath();
    ctx.moveTo(...p(0, -4.5));
    ctx.lineTo(...p(3.5, 0));
    ctx.lineTo(...p(0, 4.5));
    ctx.lineTo(...p(-3.5, 0));
    ctx.closePath();
    ctx.fill();

    // Satellite pip on gold orbital ring
    ctx.fillStyle = palette.plateHi;
    ctx.beginPath();
    ctx.arc(cx + 104, cy - 42, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Engraved tier nameplate beneath medallion
  ctx.fillStyle = '#0a0c0d';
  roundRect(ctx, cx - 72, cy + 122, 144, 30, 6);
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  roundRect(ctx, cx - 72, cy + 122, 144, 30, 6);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = palette.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText(`${tier.tierLabel.toUpperCase()} · TIER 0${tier.rank}`, cx, cy + 137);

  ctx.restore();
}

export async function renderAchievementCardBlob({ tier, summary, displayName = '' }) {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering is only available in a browser.');
  }

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts if font loading settles with an error
    }
  }

  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize 2D canvas.');

  const palette = PALETTES[tier.id] ?? PALETTES.gold;

  // 1. Foundation background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#131619');
  bg.addColorStop(1, '#0b0d0f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Overhead warm spotlight
  const spot = ctx.createRadialGradient(width * 0.5, -40, 20, width * 0.5, 160, 620);
  spot.addColorStop(0, 'rgba(255, 255, 255, 0.065)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, width, height);

  drawCircuitBackdrop(ctx, width, height, palette.accent);

  // 2. Main raised machined certificate panel
  const pad = 42;
  const panelX = pad;
  const panelY = pad;
  const panelW = width - pad * 2;
  const panelH = height - pad * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  const panelGrad = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
  panelGrad.addColorStop(0, '#202428');
  panelGrad.addColorStop(0.5, '#171a1d');
  panelGrad.addColorStop(1, '#121518');
  ctx.fillStyle = panelGrad;
  roundRect(ctx, panelX, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.restore();

  // Bevel border
  const bevel = ctx.createLinearGradient(panelX, panelY, panelX + panelW, panelY + panelH);
  bevel.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  bevel.addColorStop(0.35, 'rgba(255, 255, 255, 0.06)');
  bevel.addColorStop(0.7, 'rgba(0, 0, 0, 0.45)');
  bevel.addColorStop(1, palette.accent);
  ctx.strokeStyle = bevel;
  ctx.lineWidth = 1.5;
  roundRect(ctx, panelX, panelY, panelW, panelH, 16);
  ctx.stroke();

  // Header strip inside panel
  ctx.fillStyle = palette.accent;
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TRACEWISE  //  ACHIEVEMENT CERTIFICATE', panelX + 38, panelY + 46);

  ctx.fillStyle = '#969b9f';
  ctx.textAlign = 'right';
  const issuedDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date());
  ctx.fillText(`ISSUED ${issuedDate.toUpperCase()}`, panelX + panelW - 38, panelY + 46);

  // Header divider line
  ctx.strokeStyle = '#060708';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(panelX + 36, panelY + 66);
  ctx.lineTo(panelX + panelW - 36, panelY + 66);
  ctx.stroke();

  // 3. Medallion on left
  drawMedallion(ctx, panelX + 190, panelY + 258, palette, tier);

  // 4. Right editorial block
  const textX = panelX + 368;
  const maxTextW = panelX + panelW - textX - 44;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#969b9f';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`${tier.tierLabel.toUpperCase()} BADGE  ·  BINARY SEARCH`, textX, panelY + 128);

  const titleGrad = ctx.createLinearGradient(textX, panelY + 145, textX, panelY + 210);
  titleGrad.addColorStop(0, palette.plateHi);
  titleGrad.addColorStop(0.6, palette.plateMid);
  titleGrad.addColorStop(1, palette.plateLo);
  ctx.fillStyle = titleGrad;
  ctx.font = '600 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(tier.title, textX, panelY + 190);

  const cleanName = displayName.trim();
  if (cleanName) {
    ctx.fillStyle = '#eae8e2';
    ctx.font = '500 22px "DM Sans", sans-serif';
    ctx.fillText(`Awarded to ${cleanName}`, textX, panelY + 234);
  } else {
    ctx.fillStyle = '#c6c7c4';
    ctx.font = '500 19px "DM Sans", sans-serif';
    ctx.fillText('Awarded for verified Binary Search practice', textX, panelY + 234);
  }

  ctx.fillStyle = '#c6c7c4';
  ctx.font = '400 19px "DM Sans", sans-serif';
  wrapText(ctx, tier.congratsMessage, textX, panelY + 278, maxTextW, 28);

  // 5. Recessed verified stats tray at bottom
  const statsY = panelY + panelH - 134;
  const statsX = panelX + 38;
  const statsW = panelW - 76;
  const cardGap = 14;
  const cardW = (statsW - cardGap * 3) / 4;
  const stats = [
    { label: 'COMPLETED SESSIONS', value: String(summary.completedSessions ?? 0) },
    {
      label: 'ACCURACY',
      value: summary.accuracyPercent === null ? '—' : `${summary.accuracyPercent}%`,
    },
    { label: 'CORRECT ANSWERS', value: String(summary.correctAnswers ?? 0) },
    { label: 'QUESTIONS ATTEMPTED', value: String(summary.questionsAttempted ?? 0) },
  ];

  stats.forEach((stat, idx) => {
    const cx = statsX + idx * (cardW + cardGap);
    ctx.fillStyle = '#0a0c0d';
    roundRect(ctx, cx, statsY, cardW, 76, 8);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    roundRect(ctx, cx, statsY, cardW, 76, 8);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#969b9f';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(stat.label, cx + 16, statsY + 26);

    ctx.fillStyle = palette.accent;
    ctx.font = '600 26px "IBM Plex Mono", monospace';
    ctx.fillText(stat.value, cx + 16, statsY + 56);
  });

  // Footer micro-line
  ctx.textAlign = 'left';
  ctx.fillStyle = '#6a6f73';
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.fillText("TraceWise · Teach, Don't Tell", panelX + 38, panelY + panelH - 24);

  ctx.textAlign = 'right';
  ctx.fillText('LOCAL PROGRESS RECORD · NO EXTERNAL TRACKING', panelX + panelW - 38, panelY + panelH - 24);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate PNG image.'));
    }, 'image/png');
  });
}

export function triggerPngDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
