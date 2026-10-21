/**
 * beam-engine.js - Rigorous geometric analyzer and mathematical models
 * for radio-telescope single-dish beam patterns.
 * 
 * Part of beamplot v2.0.0
 */

(function (window) {
  'use strict';

  const C_LIGHT = 299792458.0; // m/s
  const LN2 = Math.LN2;
  const SQRT_LN2_2 = Math.sqrt(2.0 * LN2); // sqrt(2 * ln(2)) ≈ 1.17741
  const FWHM_FACTOR = 2.0 * SQRT_LN2_2;   // 2 * sqrt(2 * ln(2)) ≈ 2.354820045

  const BeamEngine = {
    C_LIGHT: C_LIGHT,

    /**
     * Convert FWHM to Gaussian sigma: sigma = FWHM / (2 * sqrt(2 * ln(2)))
     */
    fwhmToSigma: function (fwhm) {
      if (fwhm <= 0) return 1e-9;
      return fwhm / FWHM_FACTOR;
    },

    /**
     * Convert Gaussian sigma to FWHM: FWHM = 2 * sqrt(2 * ln(2)) * sigma
     */
    sigmaToFwhm: function (sigma) {
      return FWHM_FACTOR * sigma;
    },

    /**
     * Normalized linear power to decibels (dB):
     * P_dB = 10 * log10(P / P_peak)
     */
    powerToDb: function (power, peakPower = 1.0, floorDb = -50.0) {
      const peak = peakPower > 0 ? peakPower : 1.0;
      const ratio = Math.max(power / peak, 1e-12);
      const db = 10.0 * Math.log10(ratio);
      return Math.max(db, floorDb);
    },

    /**
     * Decibels (dB) to normalized linear power:
     * P = 10^(P_dB / 10)
     */
    dbToPower: function (db) {
      return Math.pow(10.0, db / 10.0);
    },

    /**
     * Normalized electric field to decibels (dB):
     * E_dB = 20 * log10(|E| / |E|_peak)
     */
    fieldToDb: function (field, peakField = 1.0, floorDb = -50.0) {
      const peak = peakField > 0 ? peakField : 1.0;
      const ratio = Math.max(Math.abs(field) / peak, 1e-12);
      const db = 20.0 * Math.log10(ratio);
      return Math.max(db, floorDb);
    },

    /**
     * 1D Gaussian beam power profile:
     * P(x) = A * exp(-0.5 * ((x - x0) / sigma)^2) + baseline
     */
    gaussian1D: function (x, amplitude, center, fwhm, baseline = 0.0) {
      const sigma = BeamEngine.fwhmToSigma(fwhm);
      const z = (x - center) / sigma;
      return amplitude * Math.exp(-0.5 * z * z) + baseline;
    },

    /**
     * Bessel function J1(x) approximation via Abramowitz & Stegun (Section 9.4).
     * High precision for x >= 0.
     */
    besselJ1: function (x) {
      const ax = Math.abs(x);
      if (ax < 3.75) {
        const y = (x / 3.75) * (x / 3.75);
        const ans = x * (0.5 + y * (-0.56249985 + y * (0.21093573 + y * (-0.03954289 + y * (0.00443319 - y * 0.00031761)))));
        return ans;
      } else {
        const y = 3.75 / ax;
        const f0 = 0.79788456 + y * (-0.00000077 + y * (-0.00552740 + y * (0.00009512 + y * (0.00137237 - y * 0.00072805))));
        const theta0 = ax - 2.35619449 + y * (0.04166397 + y * (-0.00003954 + y * (-0.00262573 + y * (0.00054125 - y * 0.00029333))));
        const ans = (1.0 / Math.sqrt(ax)) * f0 * Math.cos(theta0);
        return x < 0 ? -ans : ans;
      }
    },

    /**
     * Airy disk diffraction power pattern for uniformly illuminated circular aperture:
     * P(theta) = A * [ 2 * J1(u) / u ]^2
     * where u = (pi * D / lambda) * sin(theta)
     * theta in radians.
     */
    airyDiskPower: function (thetaRad, amplitude, D, lambdaWave) {
      if (D <= 0 || lambdaWave <= 0) return amplitude;
      const sinTheta = Math.sin(thetaRad);
      const u = (Math.PI * D / lambdaWave) * sinTheta;
      if (Math.abs(u) < 1e-6) {
        // Limit as u -> 0 is 2 * (1/2) = 1, so 1^2 = 1
        return amplitude;
      }
      const j1Val = BeamEngine.besselJ1(u);
      const ratio = 2.0 * j1Val / u;
      return amplitude * ratio * ratio;
    },

    /**
     * Theoretical Half-Power Beamwidth (HPBW) for uniformly illuminated circular aperture:
     * HPBW ≈ 1.028 * lambda / D (radians)
     * For tapered illumination (typical parabolic dish ~ -10dB to -12dB edge taper):
     * HPBW ≈ 1.22 * lambda / D (radians)
     */
    theoreticalHpbwRad: function (D, lambdaWave, taperFactor = 1.22) {
      if (D <= 0) return 0;
      return taperFactor * (lambdaWave / D);
    },

    /**
     * First Null Beamwidth (FNBW) for uniform circular aperture:
     * FNBW = 2 * arcsin(1.21966 * lambda / D) ≈ 2.44 * lambda / D
     */
    theoreticalFnbwRad: function (D, lambdaWave) {
      if (D <= 0) return 0;
      const arg = 1.21966989 * (lambdaWave / D);
      return 2.0 * (arg < 1.0 ? Math.asin(arg) : Math.PI / 2);
    },

    /**
     * 2D Elliptical Gaussian beam model:
     * PA is in degrees, defined counterclockwise from X axis (or North if Y is North).
     */
    ellipticalGaussian2D: function (x, y, amp, cx, cy, majFwhm, minFwhm, paDeg, baseline = 0.0) {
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
      return amp * Math.exp(expTerm) + baseline;
    },

    /**
     * Beam solid angle for an elliptical Gaussian beam:
     * Omega_G = (pi / (4 * ln(2))) * theta_maj * theta_min ≈ 1.13309 * theta_maj * theta_min
     * theta in radians -> Omega in steradians.
     */
    gaussianSolidAngle: function (majorFwhmRad, minorFwhmRad) {
      return (Math.PI / (4.0 * LN2)) * majorFwhmRad * minorFwhmRad;
    },

    /**
     * Peak directivity from beam solid angle:
     * D0 = 4 * pi / Omega_A
     * Gain in dBi: 10 * log10(D0)
     */
    directivity: function (solidAngleSr) {
      if (solidAngleSr <= 0) return { d0: 0, dBi: 0 };
      const d0 = (4.0 * Math.PI) / solidAngleSr;
      const dBi = 10.0 * Math.log10(d0);
      return { d0: d0, dBi: dBi };
    },

    /**
     * Source deconvolution under Gaussian assumption:
     * theta_beam = sqrt(theta_obs^2 - theta_src^2)
     */
    deconvolveGaussianSource: function (obsFwhm, srcFwhm) {
      if (obsFwhm <= srcFwhm) {
        return {
          valid: false,
          state: 'NOT_EVALUABLE',
          error: 'Tamaño observado (' + obsFwhm.toFixed(2) + ') <= tamaño aparente de la fuente (' + srcFwhm.toFixed(2) + '). No es evaluable bajo modelo gaussiano.'
        };
      }
      const beamFwhm = Math.sqrt(obsFwhm * obsFwhm - srcFwhm * srcFwhm);
      const broadeningRatio = obsFwhm / beamFwhm;
      return {
        valid: true,
        state: 'EVALUABLE',
        beamFwhm: beamFwhm,
        broadeningRatio: broadeningRatio,
        sourceContributionPct: ((obsFwhm - beamFwhm) / obsFwhm) * 100.0
      };
    },

    /**
     * Check if PA is degenerate (circular beam within measurement error):
     */
    checkPaDegeneracy: function (majorFwhm, minorFwhm, majorErr = 0.0, minorErr = 0.0) {
      const diff = Math.abs(majorFwhm - minorFwhm);
      const tol = (majorErr > 0 && minorErr > 0) ? (majorErr + minorErr) : 0.01 * majorFwhm;
      return diff <= tol;
    },

    /**
     * Check map completeness: maximum distance from center in FWHM units
     */
    checkMapCompleteness: function (spanX, spanY, majorFwhm, minorFwhm) {
      const rFwhm = Math.max(spanX / (2.0 * majorFwhm), spanY / (2.0 * minorFwhm));
      if (rFwhm < 1.0) {
        return { state: 'NOT_EVALUABLE', maxR: rFwhm, message: 'El mapa cubre menos de 1.0 FWHM desde el centro.' };
      } else if (rFwhm < 1.5) {
        return { state: 'EVALUABLE_WITH_LIMITATIONS', maxR: rFwhm, message: 'El mapa cubre menos de 1.5 FWHM. Métricas de lóbulos secundarios no confiables.' };
      } else {
        return { state: 'EVALUABLE', maxR: rFwhm, message: 'Cobertura adecuada (>= 1.5 FWHM).' };
      }
    },

    /**
     * Nonlinear 1D Gaussian Fit using iterative Nelder-Mead / Powell step:
     * Estimates [amplitude, center, fwhm, baseline]
     */
    fitGaussian1D: function (xArr, yArr) {
      const n = xArr.length;
      if (n < 4) return null;

      // 1. Initial parameter estimates
      let yMin = Infinity, yMax = -Infinity;
      let maxIdx = 0;
      for (let i = 0; i < n; i++) {
        if (yArr[i] < yMin) yMin = yArr[i];
        if (yArr[i] > yMax) {
          yMax = yArr[i];
          maxIdx = i;
        }
      }

      const initAmp = Math.max(yMax - yMin, 1e-6);
      const initBaseline = Math.max(yMin, 0.0);
      const initCenter = xArr[maxIdx];

      // Estimate FWHM from half-max points
      const halfLevel = initBaseline + 0.5 * initAmp;
      let leftX = xArr[0], rightX = xArr[n - 1];
      for (let i = maxIdx; i >= 0; i--) {
        if (yArr[i] <= halfLevel) {
          leftX = xArr[i];
          break;
        }
      }
      for (let i = maxIdx; i < n; i++) {
        if (yArr[i] <= halfLevel) {
          rightX = xArr[i];
          break;
        }
      }
      const rawSpan = Math.abs(rightX - leftX);
      const totalSpan = Math.abs(xArr[n - 1] - xArr[0]);
      const initFwhm = rawSpan > 0 ? rawSpan : totalSpan / 4.0;

      let p = [initAmp, initCenter, initFwhm, initBaseline];

      // Cost function (Sum of squared residuals)
      function cost(params) {
        const amp = Math.max(params[0], 0);
        const c = params[1];
        const f = Math.max(params[2], 1e-4);
        const bg = params[3];
        const sig = BeamEngine.fwhmToSigma(f);

        let ss = 0.0;
        for (let i = 0; i < n; i++) {
          const z = (xArr[i] - c) / sig;
          const pred = amp * Math.exp(-0.5 * z * z) + bg;
          const diff = yArr[i] - pred;
          ss += diff * diff;
        }
        return ss;
      }

      // Simple robust coordinate search optimization
      let stepSizes = [initAmp * 0.1, initFwhm * 0.05, initFwhm * 0.1, Math.max(initBaseline, 0.1) * 0.1];
      let bestCost = cost(p);

      for (let iter = 0; iter < 120; iter++) {
        let improved = false;
        for (let dim = 0; dim < 4; dim++) {
          const orig = p[dim];
          const step = stepSizes[dim];

          // Forward step
          p[dim] = orig + step;
          let cPlus = cost(p);
          if (cPlus < bestCost) {
            bestCost = cPlus;
            improved = true;
            continue;
          }

          // Backward step
          p[dim] = orig - step;
          let cMinus = cost(p);
          if (cMinus < bestCost) {
            bestCost = cMinus;
            improved = true;
            continue;
          }

          // Restore
          p[dim] = orig;
        }

        if (!improved) {
          for (let dim = 0; dim < 4; dim++) {
            stepSizes[dim] *= 0.5;
          }
          if (stepSizes[2] < 1e-5) break;
        }
      }

      // Compute statistics and goodness of fit
      const fitAmp = Math.max(p[0], 0);
      const fitCenter = p[1];
      const fitFwhm = Math.max(p[2], 1e-4);
      const fitBaseline = p[3];

      let ssTot = 0.0, ssRes = 0.0;
      let yMean = 0.0;
      for (let i = 0; i < n; i++) yMean += yArr[i];
      yMean /= n;

      const residuals = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const pred = BeamEngine.gaussian1D(xArr[i], fitAmp, fitCenter, fitFwhm, fitBaseline);
        residuals[i] = yArr[i] - pred;
        ssRes += residuals[i] * residuals[i];
        ssTot += (yArr[i] - yMean) * (yArr[i] - yMean);
      }

      const rSquared = ssTot > 0 ? Math.max(0.0, 1.0 - (ssRes / ssTot)) : 1.0;
      const rmsResidual = Math.sqrt(ssRes / n);

      return {
        amplitude: fitAmp,
        center: fitCenter,
        fwhm: fitFwhm,
        baseline: fitBaseline,
        peak: fitAmp + fitBaseline,
        rSquared: rSquared,
        rmsResidual: rmsResidual,
        residuals: residuals
      };
    },

    /**
     * Measure first sidelobe peak and level (SLL in dB) from 1D data or model
     */
    measureSidelobes: function (xArr, yArr, center, fwhm) {
      const n = xArr.length;
      let peakMain = 0.0;
      for (let i = 0; i < n; i++) {
        if (yArr[i] > peakMain) peakMain = yArr[i];
      }

      // Look outside the main lobe: |x - center| > 0.8 * fwhm
      let maxLobeVal = -Infinity;
      let maxLobeX = null;

      for (let i = 1; i < n - 1; i++) {
        const dist = Math.abs(xArr[i] - center);
        if (dist >= 0.75 * fwhm) {
          // Check local peak
          if (yArr[i] > yArr[i - 1] && yArr[i] > yArr[i + 1]) {
            if (yArr[i] > maxLobeVal) {
              maxLobeVal = yArr[i];
              maxLobeX = xArr[i];
            }
          }
        }
      }

      if (maxLobeVal <= 0 || maxLobeVal === -Infinity) {
        return { hasSidelobe: false, sllDb: null, lobeX: null };
      }

      const sllDb = 10.0 * Math.log10(maxLobeVal / peakMain);
      return {
        hasSidelobe: true,
        sllDb: sllDb,
        lobeX: maxLobeX,
        lobePower: maxLobeVal
      };
    }
  };

  window.BeamEngine = BeamEngine;
})(typeof window !== 'undefined' ? window : this);
