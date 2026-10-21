/**
 * beam-plotter.js - High-precision SVG visualizers for 1D beam cuts,
 * 2D false-color beam maps, isocontour ellipses, and residuals.
 * 
 * Part of beamplot v2.0.0
 */

(function (window) {
  'use strict';

  const BeamPlotter = {
    /**
     * Color palettes for 2D false-color beam maps
     */
    colormaps: {
      radioCyan: function (t) {
        // t in [0, 1]
        t = Math.max(0, Math.min(1, t));
        const r = Math.round(15 + 40 * Math.pow(t, 2));
        const g = Math.round(25 + 200 * Math.pow(t, 1.2));
        const b = Math.round(50 + 205 * t);
        return `rgb(${r}, ${g}, ${b})`;
      },
      inferno: function (t) {
        t = Math.max(0, Math.min(1, t));
        const r = Math.round(Math.min(255, 280 * Math.pow(t, 1.1)));
        const g = Math.round(Math.min(255, 230 * Math.pow(t, 2.0)));
        const b = Math.round(Math.min(255, 30 + 180 * Math.pow(1 - t, 2) * t * 4));
        return `rgb(${r}, ${g}, ${b})`;
      },
      viridis: function (t) {
        t = Math.max(0, Math.min(1, t));
        const r = Math.round(68 + 180 * Math.sin(t * Math.PI * 0.7));
        const g = Math.round(1 + 230 * Math.pow(t, 1.2));
        const b = Math.round(84 + 140 * Math.cos(t * Math.PI * 0.6));
        return `rgb(${r}, ${g}, ${b})`;
      }
    },

    /**
     * Render 1D Beam Cut SVG Graph
     */
    render1DCut: function (container, data, options = {}) {
      if (!container) return;
      const isDb = options.scale === 'db';
      const showAiry = options.showAiry !== false;
      const showFit = options.showFit !== false;
      const unit = options.unit || 'arcmin';

      const width = container.clientWidth || 720;
      const height = options.height || 340;
      const pad = { top: 35, right: 35, bottom: 50, left: 65 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      const x = data.x;
      const yRaw = data.y;
      const n = x.length;
      if (n === 0) return;

      const xMin = x[0];
      const xMax = x[n - 1];

      // Prepare Y values
      const peakRaw = Math.max(...yRaw);
      const yPlot = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        yPlot[i] = isDb ? BeamEngine.powerToDb(yRaw[i], peakRaw, -40.0) : (yRaw[i] / peakRaw);
      }

      let yMin = isDb ? -40.0 : 0.0;
      let yMax = isDb ? 2.0 : 1.15;

      function mapX(val) {
        return pad.left + ((val - xMin) / (xMax - xMin)) * plotW;
      }
      function mapY(val) {
        return pad.top + (1.0 - (val - yMin) / (yMax - yMin)) * plotH;
      }

      // Start SVG string
      let svg = `<svg viewBox="0 0 ${width} ${height}" class="beam-svg" xmlns="http://www.w3.org/2000/svg">`;
      svg += `<rect width="${width}" height="${height}" fill="#0a0d14" rx="6"/>`;

      // Grid lines
      const yTicks = isDb ? [-40, -30, -20, -10, -3, 0] : [0.0, 0.25, 0.5, 0.75, 1.0];
      yTicks.forEach(tick => {
        const py = mapY(tick);
        if (py >= pad.top && py <= pad.top + plotH) {
          const isHalfPower = (isDb && tick === -3) || (!isDb && tick === 0.5);
          const strokeColor = isHalfPower ? 'rgba(0, 230, 255, 0.45)' : 'rgba(255, 255, 255, 0.08)';
          const strokeDash = isHalfPower ? '4,4' : '2,2';
          svg += `<line x1="${pad.left}" y1="${py}" x2="${pad.left + plotW}" y2="${py}" stroke="${strokeColor}" stroke-dasharray="${strokeDash}" stroke-width="${isHalfPower ? 1.5 : 1}"/>`;
          svg += `<text x="${pad.left - 8}" y="${py + 4}" fill="${isHalfPower ? '#00e6ff' : '#8a99ad'}" font-size="11" font-family="monospace" text-anchor="end">${tick}${isDb ? ' dB' : ''}</text>`;
        }
      });

      // X Grid ticks
      const xSpan = xMax - xMin;
      const numXTicks = 7;
      for (let i = 0; i <= numXTicks; i++) {
        const xVal = xMin + (i / numXTicks) * xSpan;
        const px = mapX(xVal);
        svg += `<line x1="${px}" y1="${pad.top}" x2="${px}" y2="${pad.top + plotH}" stroke="rgba(255, 255, 255, 0.06)" stroke-width="1"/>`;
        svg += `<text x="${px}" y="${pad.top + plotH + 18}" fill="#8a99ad" font-size="11" font-family="monospace" text-anchor="middle">${xVal.toFixed(1)}</text>`;
      }

      // Center Boresight indicator (x = 0)
      if (xMin <= 0 && xMax >= 0) {
        const pZero = mapX(0.0);
        svg += `<line x1="${pZero}" y1="${pad.top}" x2="${pZero}" y2="${pad.top + plotH}" stroke="rgba(255, 255, 255, 0.25)" stroke-width="1.2" stroke-dasharray="3,3"/>`;
        svg += `<text x="${pZero + 4}" y="${pad.top + 14}" fill="rgba(255, 255, 255, 0.5)" font-size="10" font-family="monospace">Boresight (0)</text>`;
      }

      // Half-Power (-3 dB) Reference Label
      const hpLevel = isDb ? -3.0 : 0.5;
      const hpY = mapY(hpLevel);
      svg += `<text x="${pad.left + plotW - 6}" y="${hpY - 5}" fill="#00e6ff" font-size="11" font-family="monospace" text-anchor="end" font-weight="bold">-3 dB (Half Power)</text>`;

      // Theoretical Airy Disk Model curve (if provided)
      if (showAiry && data.airyCurve && data.airyCurve.length === n) {
        let airyPath = '';
        for (let i = 0; i < n; i++) {
          const val = isDb ? BeamEngine.powerToDb(data.airyCurve[i], 1.0, -40.0) : data.airyCurve[i];
          const px = mapX(x[i]);
          const py = mapY(val);
          airyPath += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
        }
        svg += `<path d="${airyPath}" fill="none" stroke="#ffb300" stroke-width="1.8" stroke-dasharray="4,3" opacity="0.85"/>`;
      }

      // Fitted Gaussian Model curve (if provided)
      if (showFit && data.fitCurve && data.fitCurve.length === n) {
        let fitPath = '';
        const fitPeak = Math.max(...data.fitCurve);
        for (let i = 0; i < n; i++) {
          const val = isDb ? BeamEngine.powerToDb(data.fitCurve[i], fitPeak, -40.0) : (data.fitCurve[i] / fitPeak);
          const px = mapX(x[i]);
          const py = mapY(val);
          fitPath += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
        }
        svg += `<path d="${fitPath}" fill="none" stroke="#00e6ff" stroke-width="2.2" opacity="0.95"/>`;
      }

      // Measured Data Area & Path
      let dataArea = `M ${mapX(x[0]).toFixed(1)} ${mapY(yMin).toFixed(1)}`;
      let dataLine = '';
      for (let i = 0; i < n; i++) {
        const px = mapX(x[i]);
        const py = mapY(yPlot[i]);
        dataLine += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
        dataArea += ` L ${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      dataArea += ` L ${mapX(x[n - 1]).toFixed(1)} ${mapY(yMin).toFixed(1)} Z`;

      svg += `<path d="${dataArea}" fill="url(#dataGrad)" opacity="0.25"/>`;
      svg += `<path d="${dataLine}" fill="none" stroke="#ffffff" stroke-width="1.8"/>`;

      // Draw scatter points (subsampled for clarity)
      const step = Math.max(1, Math.floor(n / 40));
      for (let i = 0; i < n; i += step) {
        const px = mapX(x[i]);
        const py = mapY(yPlot[i]);
        svg += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.5" fill="#ffffff" opacity="0.85"/>`;
      }

      // FWHM Indicator Bracket
      if (data.fwhm && data.center !== undefined) {
        const fwhmVal = data.fwhm;
        const x1 = data.center - fwhmVal / 2.0;
        const x2 = data.center + fwhmVal / 2.0;
        if (x1 >= xMin && x2 <= xMax) {
          const px1 = mapX(x1);
          const px2 = mapX(x2);
          const barY = hpY;
          // Indicator endpoints and bar
          svg += `<line x1="${px1}" y1="${barY - 8}" x2="${px1}" y2="${barY + 8}" stroke="#00e6ff" stroke-width="2"/>`;
          svg += `<line x1="${px2}" y1="${barY - 8}" x2="${px2}" y2="${barY + 8}" stroke="#00e6ff" stroke-width="2"/>`;
          svg += `<line x1="${px1}" y1="${barY}" x2="${px2}" y2="${barY}" stroke="#00e6ff" stroke-width="2"/>`;

          // Text pill
          const midX = (px1 + px2) / 2.0;
          svg += `<rect x="${midX - 55}" y="${barY + 8}" width="110" height="18" fill="#141c2b" stroke="#00e6ff" rx="3" opacity="0.95"/>`;
          svg += `<text x="${midX}" y="${barY + 21}" fill="#00e6ff" font-size="10.5" font-family="monospace" text-anchor="middle" font-weight="bold">HPBW: ${fwhmVal.toFixed(2)} ${unit}</text>`;
        }
      }

      // Peak Pointing Squint Marker
      if (data.center !== undefined) {
        const pcx = mapX(data.center);
        svg += `<line x1="${pcx}" y1="${pad.top}" x2="${pcx}" y2="${mapY(isDb ? 0 : 1.0)}" stroke="#ff4081" stroke-width="1.4" stroke-dasharray="3,2"/>`;
        svg += `<circle cx="${pcx}" cy="${mapY(isDb ? 0 : 1.0)}" r="4" fill="#ff4081"/>`;
        if (Math.abs(data.center) > 1e-4) {
          svg += `<text x="${pcx}" y="${pad.top + 12}" fill="#ff4081" font-size="10" font-family="monospace" text-anchor="middle">Squint: ${data.center > 0 ? '+' : ''}${data.center.toFixed(2)} ${unit}</text>`;
        }
      }

      // First Sidelobe Indicator (if detected)
      if (data.sidelobe && data.sidelobe.hasSidelobe) {
        const plx = mapX(data.sidelobe.lobeX);
        const ply = mapY(isDb ? data.sidelobe.sllDb : (data.sidelobe.lobePower / peakRaw));
        svg += `<circle cx="${plx}" cy="${ply}" r="4.5" fill="#ffb300" stroke="#0a0d14" stroke-width="1.5"/>`;
        svg += `<text x="${plx}" y="${ply - 8}" fill="#ffb300" font-size="10" font-family="monospace" text-anchor="middle" font-weight="bold">SLL: ${data.sidelobe.sllDb.toFixed(1)} dB</text>`;
      }

      // Axes Labels
      svg += `<text x="${pad.left + plotW / 2}" y="${height - 12}" fill="#d1d9e6" font-size="12" font-family="sans-serif" text-anchor="middle">Offset Angular (${unit})</text>`;
      svg += `<text x="18" y="${pad.top + plotH / 2}" fill="#d1d9e6" font-size="12" font-family="sans-serif" text-anchor="middle" transform="rotate(-90 18 ${pad.top + plotH / 2})">Potencia Relativa (${isDb ? 'dB' : 'Lineal'})</text>`;

      // Gradient definition
      svg += `<defs>
        <linearGradient id="dataGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#00e6ff" stop-opacity="0.6"/>
          <stop offset="100%" stop-color="#00e6ff" stop-opacity="0.0"/>
        </linearGradient>
      </defs>`;

      svg += `</svg>`;
      container.innerHTML = svg;
    },

    /**
     * Render 2D Beam Pattern Map with False-Color Heatmap and Isocontours
     */
    render2DMap: function (canvasElement, mapData, options = {}) {
      if (!canvasElement) return;
      const ctx = canvasElement.getContext('2d');
      const N = mapData.N || 64;
      const Z = mapData.Z;
      const xRange = mapData.xRange; // [min, max]
      const yRange = mapData.yRange; // [min, max]
      const unit = options.unit || 'arcmin';
      const colormapName = options.colormap || 'radioCyan';
      const colormap = BeamPlotter.colormaps[colormapName] || BeamPlotter.colormaps.radioCyan;
      const showContours = options.showContours !== false;

      const w = canvasElement.width;
      const h = canvasElement.height;
      ctx.clearRect(0, 0, w, h);

      // 1. Draw heatmap onto canvas
      const imgData = ctx.createImageData(N, N);
      let zMax = -Infinity;
      for (let i = 0; i < N * N; i++) {
        if (Z[i] > zMax) zMax = Z[i];
      }
      if (zMax <= 0) zMax = 1.0;

      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const idx = j * N + i;
          const norm = Math.max(0, Math.min(1, Z[idx] / zMax));
          // Color lookup
          const rgbStr = colormap(norm);
          // Parse rgb(r, g, b)
          const rgbMatch = rgbStr.match(/\d+/g);
          const pIdx = (j * N + i) * 4;
          imgData.data[pIdx] = parseInt(rgbMatch[0]);
          imgData.data[pIdx + 1] = parseInt(rgbMatch[1]);
          imgData.data[pIdx + 2] = parseInt(rgbMatch[2]);
          imgData.data[pIdx + 3] = 255;
        }
      }

      // Upscale onto temporary canvas for smooth bilinear rendering
      const offscreen = document.createElement('canvas');
      offscreen.width = N;
      offscreen.height = N;
      const offCtx = offscreen.getContext('2d');
      offCtx.putImageData(imgData, 0, 0);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(offscreen, 0, 0, w, h);

      // Coordinate mapping to canvas pixels
      function toPx(xVal, yVal) {
        const px = ((xVal - xRange[0]) / (xRange[1] - xRange[0])) * w;
        const py = (1.0 - (yVal - yRange[0]) / (yRange[1] - yRange[0])) * h;
        return { x: px, y: py };
      }

      // 2. Draw Crosshair & Centroid
      const cx = mapData.cx || 0.0;
      const cy = mapData.cy || 0.0;
      const centerP = toPx(cx, cy);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      // Horizontal & vertical crosshairs through boresight (0,0)
      const zeroP = toPx(0, 0);
      ctx.beginPath();
      ctx.moveTo(0, zeroP.y);
      ctx.lineTo(w, zeroP.y);
      ctx.moveTo(zeroP.x, 0);
      ctx.lineTo(zeroP.x, h);
      ctx.stroke();

      // Peak centroid marker
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ff4081';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(centerP.x, centerP.y, 5, 0, 2 * Math.PI);
      ctx.stroke();

      // 3. Draw Isocontour Ellipses (-3 dB, -10 dB, -20 dB)
      if (showContours && mapData.majFwhm && mapData.minFwhm) {
        const majFwhm = mapData.majFwhm;
        const minFwhm = mapData.minFwhm;
        const paDeg = mapData.paDeg || 0;
        const paRad = (paDeg * Math.PI) / 180.0;

        const scaleX = w / (xRange[1] - xRange[0]);
        const scaleY = h / (yRange[1] - yRange[0]);
        const avgScale = (scaleX + scaleY) / 2.0;

        const contours = [
          { level: '-3 dB (HPBW)', factor: 1.0, color: '#00e6ff', width: 2.2, dash: [] },
          { level: '-10 dB', factor: Math.sqrt(Math.log(10) / Math.LN2), color: '#ffb300', width: 1.5, dash: [4, 4] },
          { level: '-20 dB', factor: Math.sqrt(Math.log(100) / Math.LN2), color: 'rgba(255, 255, 255, 0.45)', width: 1.2, dash: [2, 3] }
        ];

        contours.forEach(cnt => {
          const rMajPx = (majFwhm / 2.0) * cnt.factor * scaleX;
          const rMinPx = (minFwhm / 2.0) * cnt.factor * scaleY;

          ctx.save();
          ctx.translate(centerP.x, centerP.y);
          ctx.rotate(-paRad); // Screen Y is inverted, so rotation sign matches
          ctx.beginPath();
          ctx.ellipse(0, 0, rMajPx, rMinPx, 0, 0, 2 * Math.PI);
          ctx.strokeStyle = cnt.color;
          ctx.lineWidth = cnt.width;
          ctx.setLineDash(cnt.dash);
          ctx.stroke();
          ctx.restore();
        });

        // 4. Position Angle (PA) Orientation line
        const rMajLine = (majFwhm / 2.0) * 1.3 * scaleX;
        ctx.strokeStyle = '#00e6ff';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(centerP.x - rMajLine * Math.cos(-paRad), centerP.y - rMajLine * Math.sin(-paRad));
        ctx.lineTo(centerP.x + rMajLine * Math.cos(-paRad), centerP.y + rMajLine * Math.sin(-paRad));
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 5. Overlay legend badges
      ctx.fillStyle = 'rgba(10, 13, 20, 0.82)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(10, 10, 185, 72, 4);
      ctx.fill();
      ctx.stroke();

      ctx.font = '10.5px monospace';
      ctx.fillStyle = '#00e6ff';
      ctx.fillText(`-3 dB: HPBW (${mapData.majFwhm ? mapData.majFwhm.toFixed(2) : '--'} ${unit})`, 20, 28);
      ctx.fillStyle = '#ffb300';
      ctx.fillText(`-10 dB Contour`, 20, 46);
      ctx.fillStyle = '#d1d9e6';
      ctx.fillText(`PA: ${mapData.paDeg !== undefined ? mapData.paDeg.toFixed(1) + '°' : '--'}`, 20, 64);
    },

    /**
     * Render Residuals Plot (Observed - Fitted)
     */
    renderResiduals: function (container, xArr, residuals, unit = 'arcmin') {
      if (!container) return;
      const width = container.clientWidth || 720;
      const height = 140;
      const pad = { top: 15, right: 35, bottom: 35, left: 65 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      const n = xArr.length;
      if (n === 0) return;

      const xMin = xArr[0];
      const xMax = xArr[n - 1];

      let maxAbsRes = 0.05;
      for (let i = 0; i < n; i++) {
        const absVal = Math.abs(residuals[i]);
        if (absVal > maxAbsRes) maxAbsRes = absVal;
      }
      maxAbsRes *= 1.25;

      function mapX(val) {
        return pad.left + ((val - xMin) / (xMax - xMin)) * plotW;
      }
      function mapY(val) {
        return pad.top + (1.0 - (val - (-maxAbsRes)) / (2.0 * maxAbsRes)) * plotH;
      }

      let svg = `<svg viewBox="0 0 ${width} ${height}" class="residuals-svg" xmlns="http://www.w3.org/2000/svg">`;
      svg += `<rect width="${width}" height="${height}" fill="#0b0f17" rx="4"/>`;

      // Zero line
      const zeroY = mapY(0.0);
      svg += `<line x1="${pad.left}" y1="${zeroY}" x2="${pad.left + plotW}" y2="${zeroY}" stroke="rgba(255, 255, 255, 0.3)" stroke-width="1.2"/>`;

      // Residual path
      let resPath = '';
      for (let i = 0; i < n; i++) {
        const px = mapX(xArr[i]);
        const py = mapY(residuals[i]);
        resPath += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      svg += `<path d="${resPath}" fill="none" stroke="#ff4081" stroke-width="1.6"/>`;

      // Points
      const step = Math.max(1, Math.floor(n / 40));
      for (let i = 0; i < n; i += step) {
        svg += `<circle cx="${mapX(xArr[i]).toFixed(1)}" cy="${mapY(residuals[i]).toFixed(1)}" r="2" fill="#ff4081"/>`;
      }

      // Labels
      svg += `<text x="${pad.left - 8}" y="${mapY(maxAbsRes / 1.25) + 3}" fill="#8a99ad" font-size="10" font-family="monospace" text-anchor="end">+${(maxAbsRes / 1.25).toFixed(2)}</text>`;
      svg += `<text x="${pad.left - 8}" y="${zeroY + 3}" fill="#8a99ad" font-size="10" font-family="monospace" text-anchor="end">0.0</text>`;
      svg += `<text x="${pad.left - 8}" y="${mapY(-maxAbsRes / 1.25) + 3}" fill="#8a99ad" font-size="10" font-family="monospace" text-anchor="end">-${(maxAbsRes / 1.25).toFixed(2)}</text>`;
      svg += `<text x="18" y="${pad.top + plotH / 2}" fill="#8a99ad" font-size="10" font-family="sans-serif" text-anchor="middle" transform="rotate(-90 18 ${pad.top + plotH / 2})">Residual</text>`;

      svg += `</svg>`;
      container.innerHTML = svg;
    },

    /**
     * Render Deconvolution Right-Triangle Geometry Diagram
     */
    renderDeconvolutionDiagram: function (container, obsFwhm, srcFwhm, beamFwhm, unit = 'arcmin') {
      if (!container) return;
      const width = container.clientWidth || 400;
      const height = 240;

      let svg = `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">`;
      svg += `<rect width="${width}" height="${height}" fill="#0d121d" rx="6" stroke="rgba(255,255,255,0.08)"/>`;

      const pOrigin = { x: 70, y: height - 50 };
      const maxLeg = 140;
      const hypVal = obsFwhm > 0 ? obsFwhm : 1;
      const legX = (beamFwhm / hypVal) * maxLeg;
      const legY = (srcFwhm / hypVal) * maxLeg;

      const pBeam = { x: pOrigin.x + legX, y: pOrigin.y };
      const pSrc = { x: pOrigin.x, y: pOrigin.y - legY };

      // Right triangle fill
      svg += `<polygon points="${pOrigin.x},${pOrigin.y} ${pBeam.x},${pBeam.y} ${pOrigin.x},${pSrc.y}" fill="rgba(0, 230, 255, 0.08)" stroke="#00e6ff" stroke-width="2"/>`;

      // Right angle square marker
      const sq = 12;
      svg += `<polyline points="${pOrigin.x},${pOrigin.y - sq} ${pOrigin.x + sq},${pOrigin.y - sq} ${pOrigin.x + sq},${pOrigin.y}" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.2"/>`;

      // Hypotenuse (Observed scan FWHM)
      svg += `<line x1="${pBeam.x}" y1="${pBeam.y}" x2="${pOrigin.x}" y2="${pSrc.y}" stroke="#ffb300" stroke-width="2.5" stroke-dasharray="4,3"/>`;

      // Labels
      svg += `<text x="${(pOrigin.x + pBeam.x) / 2}" y="${pOrigin.y + 20}" fill="#00e6ff" font-size="11.5" font-family="monospace" text-anchor="middle" font-weight="bold">θ_beam = ${beamFwhm.toFixed(2)} ${unit}</text>`;
      svg += `<text x="${pOrigin.x - 12}" y="${(pOrigin.y + pSrc.y) / 2}" fill="#ff4081" font-size="11.5" font-family="monospace" text-anchor="end" font-weight="bold">θ_src = ${srcFwhm.toFixed(2)} ${unit}</text>`;

      const midHyp = { x: (pBeam.x + pOrigin.x) / 2 + 10, y: (pBeam.y + pSrc.y) / 2 - 8 };
      svg += `<text x="${midHyp.x}" y="${midHyp.y}" fill="#ffb300" font-size="12" font-family="monospace" font-weight="bold">θ_obs = ${obsFwhm.toFixed(2)} ${unit}</text>`;

      svg += `<text x="${width / 2}" y="25" fill="#d1d9e6" font-size="12" font-family="sans-serif" text-anchor="middle">Relación Pitagórica Cuadrática: θ_obs² = θ_beam² + θ_src²</text>`;

      svg += `</svg>`;
      container.innerHTML = svg;
    }
  };

  window.BeamPlotter = BeamPlotter;
})(typeof window !== 'undefined' ? window : this);
