/**
 * beam-engine.js - Numerical models, parsers, and fitting routines
 * for single-dish radio-telescope beam patterns.
 *
 * Dedicated to the Public Domain under CC0 1.0 Universal.
 */

(function (window) {
  'use strict';

  const C_LIGHT = 299792458.0; // m/s
  const LN2 = Math.LN2;
  const FWHM_FACTOR = 2.0 * Math.sqrt(2.0 * LN2); // 2.3548200450309493
  const HALF_POWER_DB = 10.0 * Math.log10(0.5); // -3.010299956639812

  const UNIT_TO_DEG = {
    deg: 1.0,
    arcmin: 1.0 / 60.0,
    arcsec: 1.0 / 3600.0,
    rad: 180.0 / Math.PI
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
    };
  }

  function gaussianNoise(rng) {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  const BeamEngine = {
    C_LIGHT: C_LIGHT,
    FWHM_FACTOR: FWHM_FACTOR,
    HALF_POWER_DB: HALF_POWER_DB,
    UNIT_TO_DEG: UNIT_TO_DEG,

    createRng: mulberry32,
    gaussianNoise: gaussianNoise,

    unitToDeg: function (value, unit) {
      const mult = UNIT_TO_DEG[unit];
      return mult ? value * mult : value;
    },

    unitToRad: function (value, unit) {
      return BeamEngine.unitToDeg(value, unit) * (Math.PI / 180.0);
    },

    fwhmToSigma: function (fwhm) {
      if (fwhm <= 0) return 1e-9;
      return fwhm / FWHM_FACTOR;
    },

    sigmaToFwhm: function (sigma) {
      return FWHM_FACTOR * sigma;
    },

    /**
     * Convert raw power or electric-field amplitude samples into linear power.
     * For electric_field: P = |E|^2 (ensures -3.01 dB corresponds to half power, not -6.02 dB).
     */
    toLinearPower: function (values, responseType) {
      const n = values.length;
      const out = new Float64Array(n);
      if (responseType === 'electric_field') {
        for (let i = 0; i < n; i++) {
          const e = values[i];
          out[i] = e * e;
        }
      } else {
        for (let i = 0; i < n; i++) {
          out[i] = values[i];
        }
      }
      return out;
    },

    /**
     * Normalized linear power to dB: P_dB = 10 * log10(P / P_max)
     */
    powerToDb: function (power, peakPower, floorDb) {
      const peak = peakPower > 0 ? peakPower : 1.0;
      const floor = typeof floorDb === 'number' ? floorDb : -50.0;
      const ratio = Math.max(power / peak, 1e-12);
      return Math.max(10.0 * Math.log10(ratio), floor);
    },

    dbToPower: function (db) {
      return Math.pow(10.0, db / 10.0);
    },

    /**
     * Normalized electric field amplitude to dB: E_dB = 20 * log10(|E| / |E|_max)
     */
    fieldToDb: function (field, peakField, floorDb) {
      const peak = peakField > 0 ? peakField : 1.0;
      const floor = typeof floorDb === 'number' ? floorDb : -50.0;
      const ratio = Math.max(Math.abs(field) / peak, 1e-12);
      return Math.max(20.0 * Math.log10(ratio), floor);
    },

    gaussian1D: function (x, amplitude, center, fwhm, baseline) {
      const bg = typeof baseline === 'number' ? baseline : 0.0;
      const sigma = BeamEngine.fwhmToSigma(fwhm);
      const z = (x - center) / sigma;
      return amplitude * Math.exp(-0.5 * z * z) + bg;
    },

    /**
     * Bessel function J1(x), Abramowitz & Stegun 9.4.4 / 9.4.6.
     */
    besselJ1: function (x) {
      const ax = Math.abs(x);
      if (ax < 3.75) {
        const y = (x / 3.75) * (x / 3.75);
        return x * (0.5 + y * (-0.56249985 + y * (0.21093573 + y * (-0.03954289 + y * (0.00443319 - y * 0.00031761)))));
      }
      const y = 3.75 / ax;
      const f0 = 0.79788456 + y * (-0.00000077 + y * (-0.00552740 + y * (0.00009512 + y * (0.00137237 - y * 0.00072805))));
      const theta0 = ax - 2.35619449 + y * (0.04166397 + y * (-0.00003954 + y * (-0.00262573 + y * (0.00054125 - y * 0.00029333))));
      const ans = (1.0 / Math.sqrt(ax)) * f0 * Math.cos(theta0);
      return x < 0 ? -ans : ans;
    },

    /**
     * Uniformly illuminated circular aperture Airy power pattern:
     * P(theta) = amplitude * [2 * J1(u) / u]^2, u = (pi * D / lambda) * sin(theta).
     */
    airyDiskPower: function (thetaRad, amplitude, D, lambdaWave) {
      if (D <= 0 || lambdaWave <= 0) return amplitude;
      const u = (Math.PI * D / lambdaWave) * Math.sin(thetaRad);
      if (Math.abs(u) < 1e-6) return amplitude;
      const ratio = (2.0 * BeamEngine.besselJ1(u)) / u;
      return amplitude * ratio * ratio;
    },

    theoreticalHpbwRad: function (D, lambdaWave, taperFactor) {
      if (D <= 0 || lambdaWave <= 0) return 0;
      const k = typeof taperFactor === 'number' ? taperFactor : 1.029;
      return k * (lambdaWave / D);
    },

    theoreticalFnbwRad: function (D, lambdaWave) {
      if (D <= 0 || lambdaWave <= 0) return 0;
      const arg = 1.21966989 * (lambdaWave / D);
      return 2.0 * (arg < 1.0 ? Math.asin(arg) : Math.PI / 2.0);
    },

    ellipticalGaussian2D: function (x, y, amp, cx, cy, majFwhm, minFwhm, paDeg, baseline) {
      const bg = typeof baseline === 'number' ? baseline : 0.0;
      const paRad = (paDeg * Math.PI) / 180.0;
      const cosPa = Math.cos(paRad);
      const sinPa = Math.sin(paRad);
      const dx = x - cx;
      const dy = y - cy;
      const xPrime = dx * cosPa + dy * sinPa;
      const yPrime = -dx * sinPa + dy * cosPa;
      const sigMaj = BeamEngine.fwhmToSigma(majFwhm);
      const sigMin = BeamEngine.fwhmToSigma(minFwhm);
      const expTerm = -0.5 * ((xPrime / sigMaj) * (xPrime / sigMaj) + (yPrime / sigMin) * (yPrime / sigMin));
      return amp * Math.exp(expTerm) + bg;
    },

    gaussianSolidAngle: function (majorFwhmRad, minorFwhmRad) {
      if (majorFwhmRad <= 0 || minorFwhmRad <= 0) return 0;
      return (Math.PI / (4.0 * LN2)) * majorFwhmRad * minorFwhmRad;
    },

    directivity: function (solidAngleSr) {
      if (solidAngleSr <= 0) return { d0: 0, dBi: 0 };
      const d0 = (4.0 * Math.PI) / solidAngleSr;
      return { d0: d0, dBi: 10.0 * Math.log10(d0) };
    },

    deconvolveGaussianSource: function (obsFwhm, srcFwhm) {
      if (!isFinite(obsFwhm) || !isFinite(srcFwhm) || obsFwhm <= 0 || srcFwhm < 0) {
        return {
          valid: false,
          state: 'NOT_EVALUABLE',
          error: 'Valores de entrada no válidos: se requiere θ_obs > 0 y θ_src >= 0.',
          errorEn: 'Invalid input values: requires θ_obs > 0 and θ_src >= 0.'
        };
      }
      if (obsFwhm <= srcFwhm) {
        return {
          valid: false,
          state: 'NOT_EVALUABLE',
          error: 'θ_obs (' + obsFwhm.toFixed(2) + ') <= θ_src (' + srcFwhm.toFixed(2) + '). Radicando negativo o nulo: la fuente domina el perfil y el haz intrínseco no es evaluable bajo modelo gaussiano.',
          errorEn: 'θ_obs (' + obsFwhm.toFixed(2) + ') <= θ_src (' + srcFwhm.toFixed(2) + '). Negative or zero radicand: the source dominates the profile and the intrinsic beam is not evaluable under a Gaussian model.'
        };
      }
      const beamFwhm = Math.sqrt(obsFwhm * obsFwhm - srcFwhm * srcFwhm);
      return {
        valid: true,
        state: 'EVALUABLE',
        beamFwhm: beamFwhm,
        broadeningRatio: obsFwhm / beamFwhm,
        sourceContributionPct: ((obsFwhm - beamFwhm) / obsFwhm) * 100.0
      };
    },

    checkPaDegeneracy: function (majorFwhm, minorFwhm, majorErr, minorErr) {
      if (majorFwhm <= 0 || minorFwhm <= 0) return true;
      const diff = Math.abs(majorFwhm - minorFwhm);
      const errTol = (majorErr > 0 && minorErr > 0) ? (majorErr + minorErr) : 0.0;
      const relTol = 0.02 * Math.max(majorFwhm, minorFwhm);
      return diff <= Math.max(errTol, relTol);
    },

    checkMapCompleteness: function (xArr, yArr, cx, cy, majorFwhm, minorFwhm) {
      if (!xArr || !yArr || xArr.length === 0 || majorFwhm <= 0 || minorFwhm <= 0) {
        return { state: 'NOT_EVALUABLE', maxR: 0, message: 'Sin cobertura 2D suficiente.', messageEn: 'Insufficient 2D map coverage.' };
      }
      let maxR = 0.0;
      for (let i = 0; i < xArr.length; i++) {
        const rx = (xArr[i] - cx) / majorFwhm;
        const ry = (yArr[i] - cy) / minorFwhm;
        const r = Math.sqrt(rx * rx + ry * ry);
        if (r > maxR) maxR = r;
      }
      if (maxR < 1.0) {
        return {
          state: 'NOT_EVALUABLE',
          maxR: maxR,
          message: 'El mapa cubre menos de 1.0 FWHM desde el centro (' + maxR.toFixed(2) + ' FWHM). Sólido de haz, lóbulos y directividad no evaluables.',
          messageEn: 'Map covers less than 1.0 FWHM from center (' + maxR.toFixed(2) + ' FWHM). Solid angle, sidelobes, and directivity are not evaluable.'
        };
      }
      if (maxR < 1.5) {
        return {
          state: 'EVALUABLE_WITH_LIMITATIONS',
          maxR: maxR,
          message: 'El mapa cubre ' + maxR.toFixed(2) + ' FWHM (< 1.5 FWHM). Métricas de lóbulos laterales y sólido total con limitaciones.',
          messageEn: 'Map covers ' + maxR.toFixed(2) + ' FWHM (< 1.5 FWHM). Sidelobe and total solid-angle metrics have limitations.'
        };
      }
      return {
        state: 'EVALUABLE',
        maxR: maxR,
        message: 'Cobertura de mapa adecuada (' + maxR.toFixed(2) + ' FWHM desde el centro).',
        messageEn: 'Adequate map coverage (' + maxR.toFixed(2) + ' FWHM from center).'
      };
    },

    checkCutCompleteness: function (xArr, center, fwhm) {
      if (!xArr || xArr.length === 0 || fwhm <= 0) {
        return { state: 'NOT_EVALUABLE', maxR: 0, message: 'Sin cobertura angular válida.', messageEn: 'No valid angular coverage.' };
      }
      let minX = Infinity, maxX = -Infinity;
      for (let i = 0; i < xArr.length; i++) {
        if (xArr[i] < minX) minX = xArr[i];
        if (xArr[i] > maxX) maxX = xArr[i];
      }
      const leftR = Math.abs(center - minX) / fwhm;
      const rightR = Math.abs(maxX - center) / fwhm;
      const minSideR = Math.min(leftR, rightR);
      if (minSideR < 1.0) {
        return {
          state: 'NOT_EVALUABLE',
          maxR: minSideR,
          message: 'Corte truncado: cobertura mínima de ' + minSideR.toFixed(2) + ' FWHM a un lado del pico (< 1.0 FWHM).',
          messageEn: 'Truncated cut: minimum coverage of ' + minSideR.toFixed(2) + ' FWHM on one side of the peak (< 1.0 FWHM).'
        };
      }
      if (minSideR < 1.5) {
        return {
          state: 'EVALUABLE_WITH_LIMITATIONS',
          maxR: minSideR,
          message: 'Cobertura lateral de ' + minSideR.toFixed(2) + ' FWHM (< 1.5 FWHM); lóbulos exteriores pueden quedar fuera de ventana.',
          messageEn: 'Lateral coverage of ' + minSideR.toFixed(2) + ' FWHM (< 1.5 FWHM); outer sidelobes may fall outside the window.'
        };
      }
      return {
        state: 'EVALUABLE',
        maxR: minSideR,
        message: 'Cobertura angular adecuada (' + minSideR.toFixed(2) + ' FWHM a cada lado del centro).',
        messageEn: 'Adequate angular coverage (' + minSideR.toFixed(2) + ' FWHM on each side of center).'
      };
    },

    /**
     * 1D Gaussian nonlinear least squares (coordinate refinement with line search).
     */
    fitGaussian1D: function (xArr, yArr) {
      const n = xArr.length;
      if (n < 5) return null;

      let yMin = Infinity, yMax = -Infinity, maxIdx = 0;
      let xMin = Infinity, xMax = -Infinity;
      for (let i = 0; i < n; i++) {
        if (xArr[i] < xMin) xMin = xArr[i];
        if (xArr[i] > xMax) xMax = xArr[i];
        if (yArr[i] < yMin) yMin = yArr[i];
        if (yArr[i] > yMax) {
          yMax = yArr[i];
          maxIdx = i;
        }
      }

      const initAmp = Math.max(yMax - yMin, 1e-6);
      const initBaseline = yMin;
      const initCenter = xArr[maxIdx];
      const halfLevel = initBaseline + 0.5 * initAmp;

      // Sort indices by x for half-max width estimate
      const idx = Array.from({ length: n }, function (_, i) { return i; });
      idx.sort(function (a, b) { return xArr[a] - xArr[b]; });
      let peakPos = idx.indexOf(maxIdx);
      let leftX = xArr[idx[0]], rightX = xArr[idx[n - 1]];
      for (let k = peakPos; k >= 0; k--) {
        if (yArr[idx[k]] <= halfLevel) { leftX = xArr[idx[k]]; break; }
      }
      for (let k = peakPos; k < n; k++) {
        if (yArr[idx[k]] <= halfLevel) { rightX = xArr[idx[k]]; break; }
      }
      const totalSpan = Math.max(xMax - xMin, 1e-6);
      const rawSpan = Math.abs(rightX - leftX);
      const initFwhm = (rawSpan > totalSpan * 0.01 && rawSpan < totalSpan * 0.95) ? rawSpan : totalSpan / 4.0;

      const p = [initAmp, initCenter, initFwhm, initBaseline];

      function cost(params) {
        const amp = Math.max(params[0], 1e-9);
        const c = params[1];
        const f = Math.max(params[2], 1e-6);
        const bg = params[3];
        const sig = BeamEngine.fwhmToSigma(f);
        let ss = 0.0;
        for (let i = 0; i < n; i++) {
          const z = (xArr[i] - c) / sig;
          const pred = amp * Math.exp(-0.5 * z * z) + bg;
          const d = yArr[i] - pred;
          ss += d * d;
        }
        return ss;
      }

      const steps = [initAmp * 0.15, initFwhm * 0.08, initFwhm * 0.12, Math.max(Math.abs(initAmp) * 0.05, 1e-4)];
      let best = cost(p);

      for (let iter = 0; iter < 180; iter++) {
        let improved = false;
        for (let d = 0; d < 4; d++) {
          const orig = p[d];
          const step = steps[d];
          p[d] = orig + step;
          if (d === 0 && p[0] <= 0) p[0] = 1e-9;
          if (d === 2 && p[2] <= 1e-6) p[2] = 1e-6;
          const cPlus = cost(p);
          if (cPlus < best) {
            best = cPlus;
            improved = true;
            continue;
          }
          p[d] = orig - step;
          if (d === 0 && p[0] <= 0) p[0] = 1e-9;
          if (d === 2 && p[2] <= 1e-6) p[2] = 1e-6;
          const cMinus = cost(p);
          if (cMinus < best) {
            best = cMinus;
            improved = true;
            continue;
          }
          p[d] = orig;
        }
        if (!improved) {
          for (let d = 0; d < 4; d++) steps[d] *= 0.5;
          if (steps[2] < initFwhm * 1e-6) break;
        }
      }

      const fitAmp = Math.max(p[0], 1e-9);
      const fitCenter = p[1];
      const fitFwhm = Math.max(p[2], 1e-6);
      const fitBaseline = p[3];

      let yMean = 0.0;
      for (let i = 0; i < n; i++) yMean += yArr[i];
      yMean /= n;

      let ssTot = 0.0, ssRes = 0.0;
      const residuals = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const pred = BeamEngine.gaussian1D(xArr[i], fitAmp, fitCenter, fitFwhm, fitBaseline);
        residuals[i] = yArr[i] - pred;
        ssRes += residuals[i] * residuals[i];
        const dm = yArr[i] - yMean;
        ssTot += dm * dm;
      }

      const rSquared = ssTot > 0 ? Math.max(0.0, 1.0 - ssRes / ssTot) : 1.0;
      const rmsResidual = Math.sqrt(ssRes / Math.max(1, n - 4));

      // Robust high-frequency noise sigma via first-difference MAD (immune to baseline bias & smooth sidelobes)
      const diffs = [];
      for (let i = 1; i < n; i++) {
        diffs.push(Math.abs(residuals[i] - residuals[i - 1]));
      }
      diffs.sort(function (a, b) { return a - b; });
      const dMid = Math.floor(diffs.length / 2);
      const medDiff = diffs.length > 0
        ? (diffs.length % 2 === 1 ? diffs[dMid] : 0.5 * (diffs[dMid - 1] + diffs[dMid]))
        : rmsResidual;
      const robustNoiseSigma = (1.4826 * medDiff) / Math.SQRT2;

      // Estimate approximate centroid (power-weighted above 50% peak)
      let wSum = 0.0, wxSum = 0.0;
      for (let i = 0; i < n; i++) {
        const w = Math.max(0, yArr[i] - fitBaseline);
        if (w >= 0.5 * fitAmp) {
          wSum += w;
          wxSum += w * xArr[i];
        }
      }
      const centroid = wSum > 0 ? wxSum / wSum : xArr[maxIdx];

      return {
        amplitude: fitAmp,
        center: fitCenter,
        peakLocation: xArr[maxIdx],
        peakValue: yMax,
        centroid: centroid,
        fwhm: fitFwhm,
        baseline: fitBaseline,
        rSquared: rSquared,
        rmsResidual: rmsResidual,
        robustNoiseSigma: robustNoiseSigma,
        residuals: residuals
      };
    },

    /**
     * Fit 2D elliptical Gaussian directly to raw (x, y, z) samples (regular or scattered).
     * Enforces major >= minor and wraps PA into [-90, 90) degrees.
     */
    fitEllipticalGaussian2D: function (xArr, yArr, zArr) {
      const n = xArr.length;
      if (n < 10) return null;

      let zMin = Infinity, zMax = -Infinity, maxIdx = 0;
      let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
      for (let i = 0; i < n; i++) {
        if (xArr[i] < xMin) xMin = xArr[i];
        if (xArr[i] > xMax) xMax = xArr[i];
        if (yArr[i] < yMin) yMin = yArr[i];
        if (yArr[i] > yMax) yMax = yArr[i];
        if (zArr[i] < zMin) zMin = zArr[i];
        if (zArr[i] > zMax) {
          zMax = zArr[i];
          maxIdx = i;
        }
      }

      const initAmp = Math.max(zMax - zMin, 1e-6);
      const initBg = zMin;
      const initCx = xArr[maxIdx];
      const initCy = yArr[maxIdx];

      // Second-moment guess from samples above half maximum
      const thresh = initBg + 0.5 * initAmp;
      let sw = 0, sx = 0, sy = 0;
      for (let i = 0; i < n; i++) {
        if (zArr[i] >= thresh) {
          const w = zArr[i] - initBg;
          sw += w;
          sx += w * xArr[i];
          sy += w * yArr[i];
        }
      }
      const cx0 = sw > 0 ? sx / sw : initCx;
      const cy0 = sw > 0 ? sy / sw : initCy;

      let mxx = 0, myy = 0, mxy = 0;
      for (let i = 0; i < n; i++) {
        if (zArr[i] >= thresh) {
          const w = zArr[i] - initBg;
          const dx = xArr[i] - cx0;
          const dy = yArr[i] - cy0;
          mxx += w * dx * dx;
          myy += w * dy * dy;
          mxy += w * dx * dy;
        }
      }
      let initMaj = (xMax - xMin) / 4.0;
      let initMin = (yMax - yMin) / 4.0;
      let initPa = 0.0;
      if (sw > 0 && (mxx > 0 || myy > 0)) {
        mxx /= sw; myy /= sw; mxy /= sw;
        const tr = mxx + myy;
        const disc = Math.sqrt(Math.max(0, (mxx - myy) * (mxx - myy) + 4.0 * mxy * mxy));
        const l1 = Math.max((tr + disc) / 2.0, 1e-6);
        const l2 = Math.max((tr - disc) / 2.0, 1e-6);
        // Truncated Gaussian above 0.5 has variance ~ 0.37 * sigma^2
        initMaj = Math.max(BeamEngine.sigmaToFwhm(Math.sqrt(l1 / 0.37)), (xMax - xMin) * 0.05);
        initMin = Math.max(BeamEngine.sigmaToFwhm(Math.sqrt(l2 / 0.37)), (yMax - yMin) * 0.05);
        initPa = 0.5 * Math.atan2(2.0 * mxy, mxx - myy) * (180.0 / Math.PI);
      }

      // [amp, cx, cy, majFwhm, minFwhm, paDeg, bg]
      const p = [initAmp, cx0, cy0, initMaj, initMin, initPa, initBg];

      function cost(params) {
        const amp = Math.max(params[0], 1e-9);
        const cx = params[1], cy = params[2];
        const maj = Math.max(params[3], 1e-6);
        const min = Math.max(params[4], 1e-6);
        const paRad = (params[5] * Math.PI) / 180.0;
        const bg = params[6];
        const cosPa = Math.cos(paRad), sinPa = Math.sin(paRad);
        const invSigMaj = FWHM_FACTOR / maj;
        const invSigMin = FWHM_FACTOR / min;
        let ss = 0.0;
        for (let i = 0; i < n; i++) {
          const dx = xArr[i] - cx;
          const dy = yArr[i] - cy;
          const xp = (dx * cosPa + dy * sinPa) * invSigMaj;
          const yp = (-dx * sinPa + dy * cosPa) * invSigMin;
          const pred = amp * Math.exp(-0.5 * (xp * xp + yp * yp)) + bg;
          const d = zArr[i] - pred;
          ss += d * d;
        }
        return ss;
      }

      const steps = [initAmp * 0.12, initMaj * 0.06, initMin * 0.06, initMaj * 0.12, initMin * 0.12, 8.0, Math.max(initAmp * 0.04, 1e-4)];
      let best = cost(p);

      for (let iter = 0; iter < 140; iter++) {
        let improved = false;
        for (let d = 0; d < 7; d++) {
          const orig = p[d];
          const step = steps[d];
          p[d] = orig + step;
          if (d === 0 && p[0] <= 0) p[0] = 1e-9;
          if ((d === 3 || d === 4) && p[d] <= 1e-6) p[d] = 1e-6;
          const cPlus = cost(p);
          if (cPlus < best) { best = cPlus; improved = true; continue; }

          p[d] = orig - step;
          if (d === 0 && p[0] <= 0) p[0] = 1e-9;
          if ((d === 3 || d === 4) && p[d] <= 1e-6) p[d] = 1e-6;
          const cMinus = cost(p);
          if (cMinus < best) { best = cMinus; improved = true; continue; }

          p[d] = orig;
        }
        if (!improved) {
          for (let d = 0; d < 7; d++) steps[d] *= 0.5;
          if (steps[3] < initMaj * 1e-5 && steps[5] < 0.05) break;
        }
      }

      let amp = Math.max(p[0], 1e-9);
      const cx = p[1], cy = p[2];
      let maj = Math.max(p[3], 1e-6);
      let min = Math.max(p[4], 1e-6);
      let paDeg = p[5];
      const bg = p[6];

      // Enforce major >= minor
      if (min > maj) {
        const tmp = maj; maj = min; min = tmp;
        paDeg += 90.0;
      }
      // Normalize PA into [-90, 90)
      paDeg = ((paDeg + 90.0) % 180.0 + 180.0) % 180.0 - 90.0;

      let zMean = 0.0;
      for (let i = 0; i < n; i++) zMean += zArr[i];
      zMean /= n;
      let ssRes = 0.0, ssTot = 0.0;
      for (let i = 0; i < n; i++) {
        const pred = BeamEngine.ellipticalGaussian2D(xArr[i], yArr[i], amp, cx, cy, maj, min, paDeg, bg);
        const r = zArr[i] - pred;
        ssRes += r * r;
        const dm = zArr[i] - zMean;
        ssTot += dm * dm;
      }

      const rSquared = ssTot > 0 ? Math.max(0.0, 1.0 - ssRes / ssTot) : 1.0;
      const rmsResidual = Math.sqrt(ssRes / Math.max(1, n - 7));
      const paDegenerate = BeamEngine.checkPaDegeneracy(maj, min, 0, 0);

      return {
        amplitude: amp,
        centerX: cx,
        centerY: cy,
        peakX: xArr[maxIdx],
        peakY: yArr[maxIdx],
        peakValue: zMax,
        majorFwhm: maj,
        minorFwhm: min,
        axisRatio: maj / Math.max(min, 1e-9),
        paDeg: paDegenerate ? null : paDeg,
        paDegRaw: paDeg,
        paDegenerate: paDegenerate,
        baseline: bg,
        rSquared: rSquared,
        rmsResidual: rmsResidual
      };
    },

    /**
     * Measure first sidelobe peak strictly above both the noise floor and the fitted Gaussian wing.
     * Prevents false-positive sidelobes from noise ripples riding on a pure Gaussian tail.
     */
    measureSidelobes: function (xArr, yArr, center, fwhm, baseline, rmsNoise, amplitude) {
      const n = xArr.length;
      if (n < 7 || fwhm <= 0) {
        return { hasSidelobe: false, state: 'NOT_DETECTED', sllDb: null, lobeX: null, reason: 'Muestras insuficientes.', reasonEn: 'Insufficient samples.' };
      }

      const bg = typeof baseline === 'number' ? baseline : 0.0;
      const noise = typeof rmsNoise === 'number' ? rmsNoise : 0.0;

      let peakMain = -Infinity;
      for (let i = 0; i < n; i++) {
        if (yArr[i] > peakMain) peakMain = yArr[i];
      }
      const netPeak = (typeof amplitude === 'number' && amplitude > 0) ? amplitude : (peakMain - bg);
      if (netPeak <= 0) {
        return { hasSidelobe: false, state: 'NOT_DETECTED', sllDb: null, lobeX: null, reason: 'Pico neto no positivo.', reasonEn: 'Net peak is non-positive.' };
      }

      const excessThresh = Math.max(4.0 * noise, 0.005 * netPeak);

      let maxLobeVal = -Infinity;
      let maxLobeX = null;

      for (let i = 2; i < n - 2; i++) {
        const dist = Math.abs(xArr[i] - center);
        if (dist >= 1.05 * fwhm) {
          const v = yArr[i];
          const gaussWing = BeamEngine.gaussian1D(xArr[i], netPeak, center, fwhm, bg);
          // Genuine sidelobe: local 5-point maximum AND rises strictly above both Gaussian wing + 4σ and baseline + 4σ
          if (
            v > yArr[i - 1] && v > yArr[i + 1] &&
            v >= yArr[i - 2] && v >= yArr[i + 2] &&
            (v - gaussWing) > excessThresh &&
            (v - bg) > excessThresh
          ) {
            if (v > maxLobeVal) {
              maxLobeVal = v;
              maxLobeX = xArr[i];
            }
          }
        }
      }

      if (maxLobeX === null || maxLobeVal <= bg) {
        return {
          hasSidelobe: false,
          state: 'NOT_DETECTED',
          sllDb: null,
          lobeX: null,
          reason: 'Sin lóbulo lateral detectable por encima del ala gaussiana y piso 4σ.',
          reasonEn: 'No sidelobe detectable above the Gaussian wing and 4σ floor.'
        };
      }

      const netLobe = maxLobeVal - bg;
      const sllDb = 10.0 * Math.log10(netLobe / netPeak);
      return {
        hasSidelobe: true,
        state: 'EVALUABLE',
        sllDb: sllDb,
        lobeX: maxLobeX,
        lobePower: maxLobeVal
      };
    },

    /**
     * Estimate usable dynamic-range floor (dB) below which contours must not be drawn.
     */
    estimateContourFloorDb: function (peakPower, baseline, rmsNoise) {
      const netPeak = Math.max(peakPower - baseline, 1e-12);
      const floorLinear = Math.max(3.0 * rmsNoise, 1e-4 * netPeak);
      const db = 10.0 * Math.log10(floorLinear / netPeak);
      return Math.max(-40.0, Math.min(-3.5, db));
    },

    /**
     * Parse real user CSV / TSV / whitespace-delimited text into 1D BeamCut or 2D BeamMap.
     */
    parseBeamText: function (text, fallbackUnit) {
      const lines = text.split(/\r?\n/);
      let headerCols = null;
      let detectedUnit = null;
      const rows = [];
      let skipped = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line.startsWith('#') || line.startsWith('//')) continue;

        const tokens = line.includes('\t')
          ? line.split('\t')
          : (line.includes(';') ? line.split(';') : (line.includes(',') ? line.split(',') : line.split(/\s+/)));
        const clean = tokens.map(function (t) { return t.trim(); }).filter(function (t) { return t.length > 0; });
        if (clean.length < 2) { skipped++; continue; }

        const nums = clean.map(Number);
        const isNumericRow = nums.every(function (v) { return isFinite(v); });

        if (!isNumericRow) {
          if (!headerCols && rows.length === 0) {
            headerCols = clean.map(function (c) { return c.toLowerCase(); });
            const hJoined = headerCols.join(' ');
            if (hJoined.includes('arcsec')) detectedUnit = 'arcsec';
            else if (hJoined.includes('arcmin')) detectedUnit = 'arcmin';
            else if (hJoined.includes('deg')) detectedUnit = 'deg';
            else if (hJoined.includes('rad')) detectedUnit = 'rad';
          } else {
            skipped++;
          }
          continue;
        }
        rows.push(nums);
      }

      if (rows.length < 5) {
        return {
          ok: false,
          error: 'Se requieren al menos 5 filas numéricas válidas (se encontraron ' + rows.length + ').',
          errorEn: 'At least 5 valid numeric rows are required (found ' + rows.length + ').'
        };
      }

      const colCount = rows[0].length;
      const uniformRows = rows.filter(function (r) { return r.length === colCount; });
      skipped += (rows.length - uniformRows.length);

      // Distinguish 2D (x, y, response) vs 1D (offset, response [, uncertainty])
      let is2D = false;
      if (colCount >= 3) {
        if (headerCols) {
          const c1 = headerCols[1] || '';
          const c2 = headerCols[2] || '';
          const col3IsErr = c2.includes('err') || c2.includes('unc') || c2.includes('sigma');
          const col2IsCoord = c1.includes('y') || c1.includes('dec') || c1.includes('el');
          is2D = col2IsCoord || !col3IsErr;
        } else {
          is2D = true;
        }
      }

      const unit = detectedUnit || fallbackUnit || 'deg';

      if (!is2D) {
        // Sort by angular offset ascending
        uniformRows.sort(function (a, b) { return a[0] - b[0]; });
        const n = uniformRows.length;
        const x = new Float64Array(n);
        const y = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          x[i] = uniformRows[i][0];
          y[i] = uniformRows[i][1];
        }
        return {
          ok: true,
          kind: '1d',
          unit: unit,
          detectedUnit: detectedUnit,
          headers: headerCols,
          count: n,
          skipped: skipped,
          x: x,
          rawResponse: y
        };
      } else {
        const n = uniformRows.length;
        const x = new Float64Array(n);
        const y = new Float64Array(n);
        const z = new Float64Array(n);
        for (let i = 0; i < n; i++) {
          x[i] = uniformRows[i][0];
          y[i] = uniformRows[i][1];
          z[i] = uniformRows[i][2];
        }
        // Check if points form a regular rectangular grid
        const uxSet = new Set();
        const uySet = new Set();
        for (let i = 0; i < n; i++) {
          uxSet.add(Number(x[i].toFixed(6)));
          uySet.add(Number(y[i].toFixed(6)));
        }
        const isRegularGrid = (uxSet.size * uySet.size === n && uxSet.size >= 4 && uySet.size >= 4);

        return {
          ok: true,
          kind: '2d',
          unit: unit,
          detectedUnit: detectedUnit,
          headers: headerCols,
          count: n,
          skipped: skipped,
          isRegularGrid: isRegularGrid,
          nx: uxSet.size,
          ny: uySet.size,
          x: x,
          y: y,
          rawResponse: z
        };
      }
    },

    /**
     * Grid 2D samples (regular or scattered) onto an N x N matrix for display only.
     * Keeps measurement fitting on raw samples strictly separate from display interpolation.
     */
    grid2DForDisplay: function (xArr, yArr, zArr, N) {
      const size = N || 64;
      const n = xArr.length;
      let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
      for (let i = 0; i < n; i++) {
        if (xArr[i] < xMin) xMin = xArr[i];
        if (xArr[i] > xMax) xMax = xArr[i];
        if (yArr[i] < yMin) yMin = yArr[i];
        if (yArr[i] > yMax) yMax = yArr[i];
      }
      if (xMax === xMin) { xMin -= 1; xMax += 1; }
      if (yMax === yMin) { yMin -= 1; yMax += 1; }

      const grid = new Float64Array(size * size);
      const dx = (xMax - xMin) / (size - 1);
      const dy = (yMax - yMin) / (size - 1);
      const searchR2 = Math.pow(Math.max(xMax - xMin, yMax - yMin) * 0.25, 2);

      // Inverse-distance weighted interpolation (k-nearest smooth display)
      for (let j = 0; j < size; j++) {
        const yv = yMin + j * dy;
        for (let i = 0; i < size; i++) {
          const xv = xMin + i * dx;
          let wSum = 0.0, wzSum = 0.0;
          let bestDist2 = Infinity, bestVal = 0.0;
          for (let k = 0; k < n; k++) {
            const ddx = xArr[k] - xv;
            const ddy = yArr[k] - yv;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 < 1e-12) {
              wSum = 1.0; wzSum = zArr[k]; bestDist2 = 0; break;
            }
            if (d2 < bestDist2) { bestDist2 = d2; bestVal = zArr[k]; }
            if (d2 <= searchR2) {
              const w = 1.0 / (d2 * d2);
              wSum += w;
              wzSum += w * zArr[k];
            }
          }
          grid[j * size + i] = wSum > 0 ? (wzSum / wSum) : bestVal;
        }
      }

      return {
        N: size,
        Z: grid,
        xRange: [xMin, xMax],
        yRange: [yMin, yMax]
      };
    },

    /**
     * Extract a 1D slice through y ≈ cy from a 2D dataset for inspection.
     */
    extractHorizontalSlice: function (xArr, yArr, zArr, targetY) {
      let yMin = Infinity, yMax = -Infinity;
      for (let i = 0; i < yArr.length; i++) {
        if (yArr[i] < yMin) yMin = yArr[i];
        if (yArr[i] > yMax) yMax = yArr[i];
      }
      const uy = Array.from(new Set(Array.from(yArr).map(function (v) { return Number(v.toFixed(6)); }))).sort(function (a, b) { return a - b; });
      // Find closest row y to targetY
      let closestY = uy[0];
      let minDist = Math.abs(uy[0] - targetY);
      for (let i = 1; i < uy.length; i++) {
        const d = Math.abs(uy[i] - targetY);
        if (d < minDist) { minDist = d; closestY = uy[i]; }
      }
      const band = uy.length > 1 ? Math.max((yMax - yMin) / (2.0 * Math.sqrt(yArr.length)), Math.abs(uy[1] - uy[0]) * 0.45) : (yMax - yMin) * 0.1;

      const pts = [];
      for (let i = 0; i < xArr.length; i++) {
        if (Math.abs(yArr[i] - closestY) <= band) {
          pts.push([xArr[i], zArr[i]]);
        }
      }
      pts.sort(function (a, b) { return a[0] - b[0]; });
      const xOut = new Float64Array(pts.length);
      const zOut = new Float64Array(pts.length);
      for (let i = 0; i < pts.length; i++) {
        xOut[i] = pts[i][0];
        zOut[i] = pts[i][1];
      }
      return { x: xOut, y: zOut, sliceY: closestY };
    },

    /**
     * Numerical mapped solid angle on regular 2D grid (steradians).
     * Returns null if data is not a regular grid.
     */
    calculateMappedSolidAngle: function (xArr, yArr, powerArr, unit, isRegularGrid) {
      if (!isRegularGrid || xArr.length < 4) return null;
      const ux = Array.from(new Set(Array.from(xArr).map(function (v) { return Number(v.toFixed(6)); }))).sort(function (a, b) { return a - b; });
      const uy = Array.from(new Set(Array.from(yArr).map(function (v) { return Number(v.toFixed(6)); }))).sort(function (a, b) { return a - b; });
      if (ux.length < 2 || uy.length < 2) return null;
      const dxRad = BeamEngine.unitToRad(Math.abs(ux[1] - ux[0]), unit);
      const dyRad = BeamEngine.unitToRad(Math.abs(uy[1] - uy[0]), unit);
      const dOmega = dxRad * dyRad;
      let peak = -Infinity;
      let minVal = Infinity;
      for (let i = 0; i < powerArr.length; i++) {
        if (powerArr[i] > peak) peak = powerArr[i];
        if (powerArr[i] < minVal) minVal = powerArr[i];
      }
      const netPeak = peak - Math.max(0, minVal);
      if (netPeak <= 0) return null;
      let sum = 0.0;
      for (let i = 0; i < powerArr.length; i++) {
        const pn = Math.max(0.0, (powerArr[i] - Math.max(0, minVal)) / netPeak);
        sum += pn;
      }
      return sum * dOmega;
    }
  };

  window.BeamEngine = BeamEngine;
})(typeof window !== 'undefined' ? window : this);
