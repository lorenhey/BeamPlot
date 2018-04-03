/**
 * beam-plotter.js - Monochrome / paper-and-ink SVG and Canvas plotters
 * for 1D beam cuts, fit residuals, 2D contour maps, and deconvolution geometry.
 *
 * Dedicated to the Public Domain under CC0 1.0 Universal.
 */

(function (window) {
  'use strict';

  const MONO_FONT = '"Courier New", Courier, "Liberation Mono", monospace';
  const SERIF_FONT = 'Georgia, Cambria, "Times New Roman", Times, serif';

  const BeamPlotter = {
    colormaps: {
      paperInk: function (t) {
        // 0 = warm white paper (#fbfaf7), 1 = ink black (#111111)
        t = Math.max(0, Math.min(1, t));
        const r = Math.round(251 - 234 * t);
        const g = Math.round(250 - 233 * t);
        const b = Math.round(247 - 230 * t);
        return [r, g, b];
      },
      paperInkInv: function (t) {
        // 0 = dark charcoal (#181818), 1 = white (#ffffff)
        t = Math.max(0, Math.min(1, t));
        const v = Math.round(24 + 231 * t);
        return [v, v, v];
      },
      sepiaInk: function (t) {
        // 0 = warm paper (#fbfaf7), 0.5 = raw umber (#8a6a43), 1 = ink (#1a120b)
        t = Math.max(0, Math.min(1, t));
        const r = Math.round(251 - 225 * Math.pow(t, 0.9));
        const g = Math.round(250 - 232 * Math.pow(t, 0.78));
        const b = Math.round(247 - 236 * Math.pow(t, 0.65));
        return [r, g, b];
      }
    },

    escapeXml: function (str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    },

    /**
     * Render 1D Beam Cut SVG Graph (monochrome datasheet style).
     */
    render1DCut: function (container, data, options) {
      if (!container || !data || !data.x || data.x.length === 0) return;
      const opts = options || {};
      const scale = opts.scale || 'db'; // 'db' | 'normalized' | 'raw'
      const responseType = opts.responseType || 'power';
      const showAiry = Boolean(opts.showAiry);
      const showFit = opts.showFit !== false;
      const unit = opts.unit || 'deg';

      const width = Math.max(540, Math.min(760, container.clientWidth || 700));
      const height = opts.height || 330;
      const pad = { top: 30, right: 24, bottom: 48, left: 70 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      const x = data.x;
      const yPower = data.yPower;
      const yRaw = data.yRaw;
      const n = x.length;

      const xMin = x[0];
      const xMax = x[n - 1];
      const xSpan = Math.max(xMax - xMin, 1e-9);

      let peakPower = -Infinity;
      let rawMin = Infinity, rawMax = -Infinity;
      for (let i = 0; i < n; i++) {
        if (yPower[i] > peakPower) peakPower = yPower[i];
        if (yRaw[i] < rawMin) rawMin = yRaw[i];
        if (yRaw[i] > rawMax) rawMax = yRaw[i];
      }
      if (peakPower <= 0) peakPower = 1.0;

      const floorDb = -40.0;
      const yPlot = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        if (scale === 'db') {
          yPlot[i] = BeamEngine.powerToDb(yPower[i], peakPower, floorDb);
        } else if (scale === 'normalized') {
          yPlot[i] = yPower[i] / peakPower;
        } else {
          yPlot[i] = yRaw[i];
        }
      }

      let yMin, yMax;
      if (scale === 'db') {
        yMin = floorDb;
        yMax = 3.0;
      } else if (scale === 'normalized') {
        yMin = -0.05;
        yMax = 1.12;
      } else {
        const span = Math.max(rawMax - rawMin, 1e-6);
        yMin = rawMin - 0.08 * span;
        yMax = rawMax + 0.12 * span;
      }

      function mapX(v) {
        return pad.left + ((v - xMin) / xSpan) * plotW;
      }
      function mapY(v) {
        const clamped = Math.max(yMin, Math.min(yMax, v));
        return pad.top + (1.0 - (clamped - yMin) / (yMax - yMin)) * plotH;
      }

      let svg = `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" class="beam-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte angular 1D del haz">`;
      svg += `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="#ffffff" stroke="#222222" stroke-width="1"/>`;
      svg += `<rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="#ffffff" stroke="#222222" stroke-width="1"/>`;

      // Y ticks & horizontal grid
      let yTicks;
      if (scale === 'db') {
        yTicks = [-40, -30, -20, -10, -3.01, 0];
      } else if (scale === 'normalized') {
        yTicks = [0.0, 0.25, 0.5, 0.75, 1.0];
      } else {
        yTicks = [];
        for (let k = 0; k <= 4; k++) {
          yTicks.push(rawMin + (k / 4.0) * (rawMax - rawMin));
        }
      }

      yTicks.forEach(function (tick) {
        const py = mapY(tick);
        if (py < pad.top - 1 || py > pad.top + plotH + 1) return;
        const isHalf = (scale === 'db' && Math.abs(tick + 3.01) < 0.05) || (scale === 'normalized' && Math.abs(tick - 0.5) < 1e-6);
        const stroke = isHalf ? '#666666' : '#e4e2dc';
        const dash = isHalf ? '5,3' : '2,2';
        svg += `<line x1="${pad.left}" y1="${py.toFixed(1)}" x2="${pad.left + plotW}" y2="${py.toFixed(1)}" stroke="${stroke}" stroke-dasharray="${dash}" stroke-width="${isHalf ? 1.1 : 1}"/>`;
        svg += `<line x1="${pad.left - 4}" y1="${py.toFixed(1)}" x2="${pad.left}" y2="${py.toFixed(1)}" stroke="#222222" stroke-width="1"/>`;
        let lbl;
        if (scale === 'db') {
          lbl = (Math.abs(tick + 3.01) < 0.05) ? '-3.01' : String(tick);
        } else if (scale === 'normalized') {
          lbl = tick.toFixed(2);
        } else {
          lbl = Math.abs(tick) >= 100 ? tick.toFixed(0) : (Math.abs(tick) >= 1 ? tick.toFixed(2) : tick.toExponential(1));
        }
        svg += `<text x="${pad.left - 8}" y="${(py + 4).toFixed(1)}" fill="#222222" font-size="11" font-family='${MONO_FONT}' text-anchor="end">${lbl}</text>`;
      });

      // X ticks & vertical grid
      const numXTicks = 6;
      for (let i = 0; i <= numXTicks; i++) {
        const xv = xMin + (i / numXTicks) * xSpan;
        const px = mapX(xv);
        svg += `<line x1="${px.toFixed(1)}" y1="${pad.top}" x2="${px.toFixed(1)}" y2="${pad.top + plotH}" stroke="#e4e2dc" stroke-width="1"/>`;
        svg += `<line x1="${px.toFixed(1)}" y1="${pad.top + plotH}" x2="${px.toFixed(1)}" y2="${pad.top + plotH + 4}" stroke="#222222" stroke-width="1"/>`;
        const xFmt = xSpan < 1 ? xv.toFixed(2) : xv.toFixed(1);
        svg += `<text x="${px.toFixed(1)}" y="${pad.top + plotH + 17}" fill="#222222" font-size="11" font-family='${MONO_FONT}' text-anchor="middle">${xFmt}</text>`;
      }

      // Nominal boresight (x = 0) line, labeled cleanly near bottom to avoid top collisions
      if (xMin <= 0 && xMax >= 0) {
        const px0 = mapX(0.0);
        svg += `<line x1="${px0.toFixed(1)}" y1="${pad.top}" x2="${px0.toFixed(1)}" y2="${pad.top + plotH}" stroke="#777777" stroke-width="1" stroke-dasharray="2,3"/>`;
        const anchor = (px0 > pad.left + plotW - 95) ? 'end' : 'start';
        const tx = anchor === 'end' ? px0 - 5 : px0 + 5;
        svg += `<text x="${tx.toFixed(1)}" y="${pad.top + plotH - 6}" fill="#555555" font-size="10.5" font-family='${MONO_FONT}' text-anchor="${anchor}">boresight (0)</text>`;
      }

      // Half-power reference level
      let hpVal = null;
      if (scale === 'db') hpVal = BeamEngine.HALF_POWER_DB;
      else if (scale === 'normalized') hpVal = 0.5;
      else if (data.fit && responseType === 'power') hpVal = data.fit.baseline + 0.5 * data.fit.amplitude;
      else if (data.fit && responseType === 'electric_field') hpVal = Math.sqrt(Math.max(0, data.fit.baseline + 0.5 * data.fit.amplitude));

      const hpY = hpVal !== null ? mapY(hpVal) : null;
      if (hpY !== null && scale === 'raw') {
        svg += `<line x1="${pad.left}" y1="${hpY.toFixed(1)}" x2="${pad.left + plotW}" y2="${hpY.toFixed(1)}" stroke="#666666" stroke-dasharray="5,3" stroke-width="1.1"/>`;
      }
      if (hpY !== null) {
        const hpText = scale === 'db' ? '-3.01 dB (HPBW)' : (scale === 'normalized' ? '0.50 (HPBW)' : 'media potencia');
        svg += `<text x="${pad.left + plotW - 6}" y="${(hpY - 5).toFixed(1)}" fill="#333333" font-size="10.5" font-family='${MONO_FONT}' text-anchor="end">${hpText}</text>`;
      }

      // Theoretical Airy curve (if available & enabled)
      if (showAiry && data.airyCurve && data.airyCurve.length === n) {
        let airyPath = '';
        for (let i = 0; i < n; i++) {
          let v;
          if (scale === 'db') v = BeamEngine.powerToDb(data.airyCurve[i], 1.0, floorDb);
          else if (scale === 'normalized') v = data.airyCurve[i];
          else v = (responseType === 'electric_field' ? Math.sqrt(Math.max(0, data.airyCurve[i] * peakPower)) : data.airyCurve[i] * peakPower);
          const px = mapX(x[i]);
          const py = mapY(v);
          airyPath += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
        }
        svg += `<path d="${airyPath}" fill="none" stroke="#555555" stroke-width="1.4" stroke-dasharray="5,4"/>`;
      }

      // Measured data line & sparse sample markers
      let dataPath = '';
      for (let i = 0; i < n; i++) {
        const px = mapX(x[i]);
        const py = mapY(yPlot[i]);
        dataPath += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      svg += `<path d="${dataPath}" fill="none" stroke="#111111" stroke-width="1.4"/>`;

      const step = Math.max(1, Math.floor(n / 45));
      for (let i = 0; i < n; i += step) {
        svg += `<circle cx="${mapX(x[i]).toFixed(1)}" cy="${mapY(yPlot[i]).toFixed(1)}" r="2" fill="#111111"/>`;
      }

      // Fitted Gaussian curve
      if (showFit && data.fitCurve && data.fitCurve.length === n) {
        let fitPath = '';
        for (let i = 0; i < n; i++) {
          let v;
          if (scale === 'db') v = BeamEngine.powerToDb(data.fitCurve[i], peakPower, floorDb);
          else if (scale === 'normalized') v = data.fitCurve[i] / peakPower;
          else v = (responseType === 'electric_field' ? Math.sqrt(Math.max(0, data.fitCurve[i])) : data.fitCurve[i]);
          const px = mapX(x[i]);
          const py = mapY(v);
          fitPath += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
        }
        svg += `<path d="${fitPath}" fill="none" stroke="#004499" stroke-width="2"/>`;
      }

      // Fit center marker (non-overlapping top-left summary + crisp vertical tick at peak)
      if (data.fit) {
        const pcx = mapX(data.fit.center);
        const peakYPlot = scale === 'db'
          ? mapY(BeamEngine.powerToDb(data.fit.amplitude + data.fit.baseline, peakPower, floorDb))
          : (scale === 'normalized' ? mapY((data.fit.amplitude + data.fit.baseline) / peakPower) : mapY(rawMax));
        svg += `<line x1="${pcx.toFixed(1)}" y1="${pad.top}" x2="${pcx.toFixed(1)}" y2="${peakYPlot.toFixed(1)}" stroke="#990000" stroke-width="1.2"/>`;
        svg += `<circle cx="${pcx.toFixed(1)}" cy="${peakYPlot.toFixed(1)}" r="3" fill="#ffffff" stroke="#990000" stroke-width="1.5"/>`;

        const cSign = data.fit.center >= 0 ? '+' : '';
        const infoText = `x0=${cSign}${data.fit.center.toFixed(3)} ${unit} | FWHM=${data.fit.fwhm.toFixed(3)} ${unit}`;
        svg += `<text x="${pad.left + 8}" y="${pad.top + 14}" fill="#111111" font-size="11" font-family='${MONO_FONT}'>${BeamPlotter.escapeXml(infoText)}</text>`;
      }

      // FWHM horizontal bracket along half-power line
      if (data.fit && hpY !== null) {
        const x1 = data.fit.center - data.fit.fwhm / 2.0;
        const x2 = data.fit.center + data.fit.fwhm / 2.0;
        if (x1 >= xMin && x2 <= xMax) {
          const px1 = mapX(x1);
          const px2 = mapX(x2);
          svg += `<line x1="${px1.toFixed(1)}" y1="${(hpY - 5).toFixed(1)}" x2="${px1.toFixed(1)}" y2="${(hpY + 5).toFixed(1)}" stroke="#004499" stroke-width="1.6"/>`;
          svg += `<line x1="${px2.toFixed(1)}" y1="${(hpY - 5).toFixed(1)}" x2="${px2.toFixed(1)}" y2="${(hpY + 5).toFixed(1)}" stroke="#004499" stroke-width="1.6"/>`;
          svg += `<line x1="${px1.toFixed(1)}" y1="${hpY.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${hpY.toFixed(1)}" stroke="#004499" stroke-width="1.6"/>`;
        }
      }

      // Genuine first sidelobe marker (only when detected above noise floor)
      if (data.sidelobe && data.sidelobe.hasSidelobe && data.sidelobe.lobeX !== null) {
        const plx = mapX(data.sidelobe.lobeX);
        let plyVal;
        if (scale === 'db') plyVal = BeamEngine.powerToDb(data.sidelobe.lobePower, peakPower, floorDb);
        else if (scale === 'normalized') plyVal = data.sidelobe.lobePower / peakPower;
        else plyVal = responseType === 'electric_field' ? Math.sqrt(Math.max(0, data.sidelobe.lobePower)) : data.sidelobe.lobePower;
        const ply = mapY(plyVal);
        svg += `<circle cx="${plx.toFixed(1)}" cy="${ply.toFixed(1)}" r="3.5" fill="#ffffff" stroke="#6b4400" stroke-width="1.8"/>`;
        const sAnchor = plx > pad.left + plotW - 95 ? 'end' : (plx < pad.left + 95 ? 'start' : 'middle');
        svg += `<text x="${plx.toFixed(1)}" y="${Math.max(pad.top + 26, ply - 8).toFixed(1)}" fill="#6b4400" font-size="10.5" font-family='${MONO_FONT}' font-weight="bold" text-anchor="${sAnchor}">SLL ${data.sidelobe.sllDb.toFixed(1)} dB</text>`;
      }

      // Axis labels (never plot offset without unit)
      const xLabel = `Desplazamiento angular (${unit})`;
      let yLabel;
      if (scale === 'db') {
        yLabel = responseType === 'electric_field' ? '20 log10(|E|/|E|max) [dB]' : 'Potencia relativa [dB]';
      } else if (scale === 'normalized') {
        yLabel = 'Potencia normalizada (P / Pmax)';
      } else {
        yLabel = responseType === 'electric_field' ? 'Amplitud |E| (RAW)' : 'Respuesta cruda (RAW)';
      }

      svg += `<text x="${(pad.left + plotW / 2).toFixed(1)}" y="${height - 10}" fill="#111111" font-size="12.5" font-family='${SERIF_FONT}' text-anchor="middle">${BeamPlotter.escapeXml(xLabel)}</text>`;
      svg += `<text x="16" y="${(pad.top + plotH / 2).toFixed(1)}" fill="#111111" font-size="12" font-family='${SERIF_FONT}' text-anchor="middle" transform="rotate(-90 16 ${(pad.top + plotH / 2).toFixed(1)})">${BeamPlotter.escapeXml(yLabel)}</text>`;

      svg += `</svg>`;
      container.innerHTML = svg;
    },

    /**
     * Render Residuals Plot (Observed - Fitted, in linear power units).
     */
    renderResiduals: function (container, xArr, residuals, rmsResidual, unit) {
      if (!container || !xArr || !residuals || xArr.length === 0) return;
      const width = Math.max(540, Math.min(760, container.clientWidth || 700));
      const height = 135;
      const pad = { top: 18, right: 24, bottom: 34, left: 70 };
      const plotW = width - pad.left - pad.right;
      const plotH = height - pad.top - pad.bottom;

      const n = xArr.length;
      const xMin = xArr[0];
      const xMax = xArr[n - 1];
      const xSpan = Math.max(xMax - xMin, 1e-9);

      let maxAbs = 1e-4;
      for (let i = 0; i < n; i++) {
        const a = Math.abs(residuals[i]);
        if (a > maxAbs) maxAbs = a;
      }
      const lim = maxAbs * 1.25;

      function mapX(v) { return pad.left + ((v - xMin) / xSpan) * plotW; }
      function mapY(v) { return pad.top + (1.0 - (v + lim) / (2.0 * lim)) * plotH; }

      const zeroY = mapY(0.0);

      let svg = `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" class="residuals-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Residuales del ajuste 1D">`;
      svg += `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="#ffffff" stroke="#222222" stroke-width="1"/>`;
      svg += `<rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="#ffffff" stroke="#222222" stroke-width="1"/>`;
      svg += `<line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${pad.left + plotW}" y2="${zeroY.toFixed(1)}" stroke="#666666" stroke-width="1" stroke-dasharray="3,2"/>`;

      let path = '';
      for (let i = 0; i < n; i++) {
        const px = mapX(xArr[i]);
        const py = mapY(residuals[i]);
        path += (i === 0 ? `M ${px.toFixed(1)} ${py.toFixed(1)}` : ` L ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      svg += `<path d="${path}" fill="none" stroke="#111111" stroke-width="1.2"/>`;

      // Synchronized X ticks
      const numXTicks = 6;
      for (let i = 0; i <= numXTicks; i++) {
        const xv = xMin + (i / numXTicks) * xSpan;
        const px = mapX(xv);
        svg += `<line x1="${px.toFixed(1)}" y1="${pad.top + plotH}" x2="${px.toFixed(1)}" y2="${pad.top + plotH + 4}" stroke="#222222" stroke-width="1"/>`;
        const xFmt = xSpan < 1 ? xv.toFixed(2) : xv.toFixed(1);
        svg += `<text x="${px.toFixed(1)}" y="${pad.top + plotH + 16}" fill="#222222" font-size="10.5" font-family='${MONO_FONT}' text-anchor="middle">${xFmt}</text>`;
      }

      const fmtY = function (v) { return Math.abs(v) < 0.01 && v !== 0 ? v.toExponential(1) : v.toFixed(3); };
      svg += `<text x="${pad.left - 8}" y="${(mapY(maxAbs) + 4).toFixed(1)}" fill="#222222" font-size="10.5" font-family='${MONO_FONT}' text-anchor="end">+${fmtY(maxAbs)}</text>`;
      svg += `<text x="${pad.left - 8}" y="${(zeroY + 4).toFixed(1)}" fill="#222222" font-size="10.5" font-family='${MONO_FONT}' text-anchor="end">0</text>`;
      svg += `<text x="${pad.left - 8}" y="${(mapY(-maxAbs) + 4).toFixed(1)}" fill="#222222" font-size="10.5" font-family='${MONO_FONT}' text-anchor="end">-${fmtY(maxAbs)}</text>`;

      svg += `<text x="${pad.left + plotW - 6}" y="${pad.top + 12}" fill="#444444" font-size="10.5" font-family='${MONO_FONT}' text-anchor="end">RMS = ${rmsResidual.toPrecision(3)}</text>`;
      svg += `<text x="16" y="${(pad.top + plotH / 2).toFixed(1)}" fill="#111111" font-size="11.5" font-family='${SERIF_FONT}' text-anchor="middle" transform="rotate(-90 16 ${(pad.top + plotH / 2).toFixed(1)})">Residual</text>`;

      svg += `</svg>`;
      container.innerHTML = svg;
    },

    /**
     * Render 2D Beam Map with graduated axes, colorbar, and dynamic-range-aware contours.
     * Returns metadata about which contours were drawn.
     */
    render2DMap: function (canvasElement, mapData, options) {
      if (!canvasElement || !mapData) return { drawnContours: [] };
      const opts = options || {};
      const ctx = canvasElement.getContext('2d');
      const N = mapData.N || 64;
      const Z = mapData.Z;
      const xRange = mapData.xRange;
      const yRange = mapData.yRange;
      const unit = opts.unit || 'deg';
      const scale = opts.scale || 'db';
      const colormapName = opts.colormap || 'paperInk';
      const colormap = BeamPlotter.colormaps[colormapName] || BeamPlotter.colormaps.paperInk;
      const contourFloorDb = typeof mapData.contourFloorDb === 'number' ? mapData.contourFloorDb : -25.0;

      const W = canvasElement.width;
      const H = canvasElement.height;
      const pad = { top: 20, right: 94, bottom: 52, left: 68 };
      const plotSize = Math.min(W - pad.left - pad.right, H - pad.top - pad.bottom);
      const plotX = pad.left;
      const plotY = pad.top;

      // Clear background to clean white paper
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

      let zMax = -Infinity, zMin = Infinity;
      for (let i = 0; i < N * N; i++) {
        if (Z[i] > zMax) zMax = Z[i];
        if (Z[i] < zMin) zMin = Z[i];
      }
      if (zMax <= 0) zMax = 1.0;

      const dbFloorMap = -30.0;

      // Build raster image (j=0 is yRange[0] bottom -> flip vertically so top row is yRange[1])
      const offscreen = document.createElement('canvas');
      offscreen.width = N;
      offscreen.height = N;
      const offCtx = offscreen.getContext('2d');
      const imgData = offCtx.createImageData(N, N);

      for (let j = 0; j < N; j++) {
        const flippedJ = N - 1 - j;
        for (let i = 0; i < N; i++) {
          const val = Z[j * N + i];
          let t;
          if (scale === 'db') {
            const db = BeamEngine.powerToDb(val, zMax, dbFloorMap);
            t = (db - dbFloorMap) / (0.0 - dbFloorMap);
          } else {
            t = (val - Math.max(0, zMin)) / Math.max(zMax - Math.max(0, zMin), 1e-12);
          }
          const rgb = colormap(t);
          const pIdx = (flippedJ * N + i) * 4;
          imgData.data[pIdx] = rgb[0];
          imgData.data[pIdx + 1] = rgb[1];
          imgData.data[pIdx + 2] = rgb[2];
          imgData.data[pIdx + 3] = 255;
        }
      }
      offCtx.putImageData(imgData, 0, 0);

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, plotX, plotY, plotSize, plotSize);

      function toPx(xv, yv) {
        const px = plotX + ((xv - xRange[0]) / Math.max(xRange[1] - xRange[0], 1e-9)) * plotSize;
        const py = plotY + (1.0 - (yv - yRange[0]) / Math.max(yRange[1] - yRange[0], 1e-9)) * plotSize;
        return { x: px, y: py };
      }

      // Clip overlays strictly inside plot box
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotX, plotY, plotSize, plotSize);
      ctx.clip();

      // Nominal boresight (0, 0) crosshair
      if (xRange[0] <= 0 && xRange[1] >= 0 && yRange[0] <= 0 && yRange[1] >= 0) {
        const zeroP = toPx(0, 0);
        ctx.strokeStyle = colormapName === 'paperInkInv' ? 'rgba(255,255,255,0.45)' : 'rgba(60,60,60,0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(plotX, zeroP.y);
        ctx.lineTo(plotX + plotSize, zeroP.y);
        ctx.moveTo(zeroP.x, plotY);
        ctx.lineTo(zeroP.x, plotY + plotSize);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const cx = mapData.cx || 0.0;
      const cy = mapData.cy || 0.0;
      const centerP = toPx(cx, cy);

      // Draw contour ellipses ONLY above measurement floor
      const drawnContours = [];
      if (mapData.majFwhm && mapData.minFwhm) {
        const scaleX = plotSize / Math.max(xRange[1] - xRange[0], 1e-9);
        const scaleY = plotSize / Math.max(yRange[1] - yRange[0], 1e-9);
        const paRad = ((mapData.paDegRaw || 0) * Math.PI) / 180.0;

        const candidates = [
          { db: -3.01, label: '-3 dB (HPBW)', factor: 1.0, color: '#004499', width: 2.0, dash: [] },
          { db: -10.0, label: '-10 dB', factor: Math.sqrt(Math.log(10) / Math.LN2), color: colormapName === 'paperInkInv' ? '#ffffff' : '#111111', width: 1.3, dash: [5, 3] },
          { db: -20.0, label: '-20 dB', factor: Math.sqrt(Math.log(100) / Math.LN2), color: '#6b4400', width: 1.1, dash: [2, 3] }
        ];

        candidates.forEach(function (cnt) {
          if (cnt.db < contourFloorDb) return;
          const rMajPx = (mapData.majFwhm / 2.0) * cnt.factor * scaleX;
          const rMinPx = (mapData.minFwhm / 2.0) * cnt.factor * scaleY;
          ctx.save();
          ctx.translate(centerP.x, centerP.y);
          ctx.rotate(-paRad);
          ctx.beginPath();
          ctx.ellipse(0, 0, rMajPx, rMinPx, 0, 0, 2.0 * Math.PI);
          ctx.strokeStyle = cnt.color;
          ctx.lineWidth = cnt.width;
          ctx.setLineDash(cnt.dash);
          ctx.stroke();
          ctx.restore();
          drawnContours.push(cnt.label);
        });

        // Major axis orientation line ONLY when PA is non-degenerate
        if (!mapData.paDegenerate) {
          const rLine = (mapData.majFwhm / 2.0) * 1.25 * scaleX;
          ctx.strokeStyle = '#004499';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(centerP.x - rLine * Math.cos(-paRad), centerP.y - rLine * Math.sin(-paRad));
          ctx.lineTo(centerP.x + rLine * Math.cos(-paRad), centerP.y + rLine * Math.sin(-paRad));
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Fit center "+" mark in crimson
      ctx.strokeStyle = '#990000';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(centerP.x - 6, centerP.y);
      ctx.lineTo(centerP.x + 6, centerP.y);
      ctx.moveTo(centerP.x, centerP.y - 6);
      ctx.lineTo(centerP.x, centerP.y + 6);
      ctx.stroke();

      ctx.restore();

      // Crisp plot frame border
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(plotX + 0.5, plotY + 0.5, plotSize - 1, plotSize - 1);

      // Graduated X and Y ticks
      ctx.fillStyle = '#111111';
      ctx.font = '11px "Courier New", Courier, monospace';
      const ticks = 4;
      const xSpan = xRange[1] - xRange[0];
      const ySpan = yRange[1] - yRange[0];

      ctx.textAlign = 'center';
      for (let i = 0; i <= ticks; i++) {
        const xv = xRange[0] + (i / ticks) * xSpan;
        const px = plotX + (i / ticks) * plotSize;
        ctx.beginPath();
        ctx.moveTo(px, plotY + plotSize);
        ctx.lineTo(px, plotY + plotSize + 5);
        ctx.stroke();
        ctx.fillText(xSpan < 1 ? xv.toFixed(2) : xv.toFixed(1), px, plotY + plotSize + 18);
      }

      ctx.textAlign = 'right';
      for (let i = 0; i <= ticks; i++) {
        const yv = yRange[0] + (i / ticks) * ySpan;
        const py = plotY + plotSize - (i / ticks) * plotSize;
        ctx.beginPath();
        ctx.moveTo(plotX - 5, py);
        ctx.lineTo(plotX, py);
        ctx.stroke();
        ctx.fillText(ySpan < 1 ? yv.toFixed(2) : yv.toFixed(1), plotX - 8, py + 4);
      }

      // Axis labels with units
      ctx.font = '12.5px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ΔX (${unit})`, plotX + plotSize / 2, H - 10);

      ctx.save();
      ctx.translate(16, plotY + plotSize / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`ΔY (${unit})`, 0, 0);
      ctx.restore();

      // Right vertical colorbar
      const cbX = plotX + plotSize + 18;
      const cbW = 14;
      for (let y = 0; y < plotSize; y++) {
        const t = 1.0 - y / (plotSize - 1);
        const rgb = colormap(t);
        ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        ctx.fillRect(cbX, plotY + y, cbW, 1);
      }
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 1;
      ctx.strokeRect(cbX + 0.5, plotY + 0.5, cbW - 1, plotSize - 1);

      ctx.fillStyle = '#111111';
      ctx.font = '10.5px "Courier New", Courier, monospace';
      ctx.textAlign = 'left';
      const cbLabels = scale === 'db'
        ? [{ t: 1.0, lbl: '0 dB' }, { t: 0.667, lbl: '-10 dB' }, { t: 0.333, lbl: '-20 dB' }, { t: 0.0, lbl: '-30 dB' }]
        : [{ t: 1.0, lbl: '1.0' }, { t: 0.5, lbl: '0.5' }, { t: 0.0, lbl: '0.0' }];
      cbLabels.forEach(function (item) {
        const py = plotY + (1.0 - item.t) * plotSize;
        ctx.beginPath();
        ctx.moveTo(cbX + cbW, py);
        ctx.lineTo(cbX + cbW + 4, py);
        ctx.stroke();
        ctx.fillText(item.lbl, cbX + cbW + 7, Math.max(plotY + 9, Math.min(plotY + plotSize, py + 3)));
      });

      return { drawnContours: drawnContours, contourFloorDb: contourFloorDb };
    },

    /**
     * Render Deconvolution Right-Triangle Diagram (monochrome datasheet).
     */
    renderDeconvolutionDiagram: function (container, obsFwhm, srcFwhm, res, unit) {
      if (!container) return;
      const width = Math.max(360, Math.min(540, container.clientWidth || 460));
      const height = 240;

      let svg = `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Geometría de desconvolución cuadrática">`;
      svg += `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="#ffffff" stroke="#222222" stroke-width="1"/>`;

      if (!res || !res.valid) {
        svg += `<text x="${width / 2}" y="${height / 2 - 12}" fill="#990000" font-size="13" font-family='${MONO_FONT}' font-weight="bold" text-anchor="middle">NOT_EVALUABLE</text>`;
        svg += `<text x="${width / 2}" y="${height / 2 + 12}" fill="#333333" font-size="12" font-family='${MONO_FONT}' text-anchor="middle">θ_obs (${obsFwhm.toFixed(2)} ${BeamPlotter.escapeXml(unit)}) ≤ θ_src (${srcFwhm.toFixed(2)} ${BeamPlotter.escapeXml(unit)})</text>`;
        svg += `<text x="${width / 2}" y="${height / 2 + 32}" fill="#555555" font-size="11.5" font-family='${SERIF_FONT}' text-anchor="middle">Sin solución real para √(θ_obs² − θ_src²).</text>`;
        svg += `</svg>`;
        container.innerHTML = svg;
        return;
      }

      const beamFwhm = res.beamFwhm;
      const hyp = Math.max(obsFwhm, 1e-6);
      const maxLeg = 145;
      const legX = Math.max(24, (beamFwhm / hyp) * maxLeg);
      const legY = Math.max(24, (srcFwhm / hyp) * maxLeg);

      const ox = Math.round(width * 0.34);
      const oy = height - 48;
      const pBeam = { x: ox + legX, y: oy };
      const pSrc = { x: ox, y: oy - legY };

      svg += `<text x="${width / 2}" y="22" fill="#111111" font-size="12.5" font-family='${SERIF_FONT}' text-anchor="middle">Relación cuadrática: θ_obs² = θ_beam² + θ_src²</text>`;

      // Right triangle fill (subtle paper tint)
      svg += `<polygon points="${ox},${oy} ${pBeam.x.toFixed(1)},${pBeam.y.toFixed(1)} ${ox},${pSrc.y.toFixed(1)}" fill="#f4f3ee" stroke="none"/>`;

      // Right-angle marker
      const sq = Math.min(12, legX * 0.35, legY * 0.35);
      svg += `<polyline points="${ox},${(oy - sq).toFixed(1)} ${(ox + sq).toFixed(1)},${(oy - sq).toFixed(1)} ${(ox + sq).toFixed(1)},${oy}" fill="none" stroke="#555555" stroke-width="1"/>`;

      // Catheti & Hypotenuse
      svg += `<line x1="${ox}" y1="${oy}" x2="${pBeam.x.toFixed(1)}" y2="${pBeam.y.toFixed(1)}" stroke="#004499" stroke-width="2.2"/>`;
      svg += `<line x1="${ox}" y1="${oy}" x2="${ox}" y2="${pSrc.y.toFixed(1)}" stroke="#111111" stroke-width="2"/>`;
      svg += `<line x1="${pBeam.x.toFixed(1)}" y1="${pBeam.y.toFixed(1)}" x2="${ox}" y2="${pSrc.y.toFixed(1)}" stroke="#6b4400" stroke-width="2" stroke-dasharray="5,3"/>`;

      // Non-overlapping labels
      svg += `<text x="${((ox + pBeam.x) / 2).toFixed(1)}" y="${oy + 20}" fill="#004499" font-size="11.5" font-family='${MONO_FONT}' font-weight="bold" text-anchor="middle">θ_beam = ${beamFwhm.toFixed(2)} ${BeamPlotter.escapeXml(unit)}</text>`;
      svg += `<text x="${ox - 10}" y="${((oy + pSrc.y) / 2 + 4).toFixed(1)}" fill="#111111" font-size="11.5" font-family='${MONO_FONT}' text-anchor="end">θ_src = ${srcFwhm.toFixed(2)} ${BeamPlotter.escapeXml(unit)}</text>`;
      svg += `<text x="${((ox + pBeam.x) / 2 + 12).toFixed(1)}" y="${((oy + pSrc.y) / 2 - 6).toFixed(1)}" fill="#6b4400" font-size="11.5" font-family='${MONO_FONT}' font-weight="bold" text-anchor="start">θ_obs = ${obsFwhm.toFixed(2)} ${BeamPlotter.escapeXml(unit)}</text>`;

      svg += `</svg>`;
      container.innerHTML = svg;
    }
  };

  window.BeamPlotter = BeamPlotter;
})(typeof window !== 'undefined' ? window : this);
