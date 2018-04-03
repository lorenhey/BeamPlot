/**
 * beam-catalog.js - Reference single-dish radio-telescope beam parameters
 * and synthetic CSV sample generators for testing BeamPlot.
 *
 * Dedicated to the Public Domain under CC0 1.0 Universal.
 */

(function (window) {
  'use strict';

  const BeamCatalog = [
    {
      id: 'effelsberg-100m',
      name: 'Effelsberg 100 m (banda L, 21 cm)',
      shortName: 'Effelsberg 100 m',
      organization: 'MPIfR, Alemania',
      diameterM: 100.0,
      frequencyHz: 1.420e9,
      wavelengthM: 0.2111,
      unit: 'arcmin',
      nominalMajorFwhm: 9.0,
      nominalMinorFwhm: 8.9,
      paDeg: 15.0,
      pointingOffset: { x: 0.12, y: -0.08 },
      nominalSllDb: -16.2,
      apertureEfficiency: 0.65,
      noiseSigma: 0.008,
      baseline: 0.002,
      description: 'Reflector orientable de 100 m en 1.42 GHz. Lóbulo principal casi circular; sirve de referencia para evaluar degeneración de PA cuando θ_maj ≈ θ_min.'
    },
    {
      id: 'parkes-64m',
      name: 'Parkes 64 m (1.40 GHz)',
      shortName: 'Parkes 64 m',
      organization: 'CSIRO, Australia',
      diameterM: 64.0,
      frequencyHz: 1.400e9,
      wavelengthM: 0.2141,
      unit: 'arcmin',
      nominalMajorFwhm: 14.1,
      nominalMinorFwhm: 13.9,
      paDeg: 42.0,
      pointingOffset: { x: -0.25, y: 0.18 },
      nominalSllDb: -14.5,
      apertureEfficiency: 0.60,
      noiseSigma: 0.010,
      baseline: 0.002,
      description: 'Reflector parabólico de 64 m en banda L (1.40 GHz). Referencia típica de haz principal de ~14 arcmin con ligero desvío de apuntamiento.'
    },
    {
      id: 'fast-500m',
      name: 'FAST 500 m (apertura activa 300 m, 1.40 GHz)',
      shortName: 'FAST 500 m',
      organization: 'NAOC, China',
      diameterM: 300.0,
      frequencyHz: 1.400e9,
      wavelengthM: 0.2141,
      unit: 'arcmin',
      nominalMajorFwhm: 2.9,
      nominalMinorFwhm: 2.85,
      paDeg: 8.0,
      pointingOffset: { x: 0.04, y: 0.02 },
      nominalSllDb: -18.0,
      apertureEfficiency: 0.68,
      noiseSigma: 0.006,
      baseline: 0.001,
      description: 'Apertura parabólica iluminada de 300 m dentro del reflector esférico de 500 m. Haz estrecho (~2.9 arcmin) a 1.40 GHz.'
    },
    {
      id: 'arecibo-305m',
      name: 'Arecibo 305 m (apertura efectiva 221 m, legado)',
      shortName: 'Arecibo 305 m',
      organization: 'NAIC / NSF (1963-2020)',
      diameterM: 221.0,
      frequencyHz: 1.420e9,
      wavelengthM: 0.2111,
      unit: 'arcmin',
      nominalMajorFwhm: 3.2,
      nominalMinorFwhm: 3.15,
      paDeg: 0.0,
      pointingOffset: { x: -0.05, y: -0.03 },
      nominalSllDb: -13.5,
      apertureEfficiency: 0.55,
      noiseSigma: 0.010,
      baseline: 0.002,
      description: 'Referencia histórica del reflector esférico de 305 m con corrección gregoriana en banda L.'
    },
    {
      id: 'amateur-dish-3m',
      name: 'Parabólica amateur 3 m (HI 1420.4 MHz)',
      shortName: 'Parabólica 3 m',
      organization: 'Docencia / Amateur',
      diameterM: 3.0,
      frequencyHz: 1.4204e9,
      wavelengthM: 0.21106,
      unit: 'deg',
      nominalMajorFwhm: 4.8,
      nominalMinorFwhm: 4.3,
      paDeg: 32.0,
      pointingOffset: { x: 0.35, y: -0.22 },
      nominalSllDb: -13.2,
      apertureEfficiency: 0.50,
      noiseSigma: 0.015,
      baseline: 0.004,
      description: 'Plato de 3 m en línea de hidrógeno (21 cm). Presenta elipticidad medible (4.8° × 4.3°) y error de apuntamiento típico de alimentador descentrado.'
    },
    {
      id: 'horn-antenna-hi',
      name: 'Bocina piramidal HI (21 cm)',
      shortName: 'Bocina HI',
      organization: 'Calibración / Laboratorio',
      diameterM: 0.55,
      frequencyHz: 1.4204e9,
      wavelengthM: 0.21106,
      unit: 'deg',
      nominalMajorFwhm: 28.5,
      nominalMinorFwhm: 22.0,
      paDeg: 90.0,
      pointingOffset: { x: 0.0, y: 0.0 },
      nominalSllDb: -22.0,
      apertureEfficiency: 0.78,
      noiseSigma: 0.010,
      baseline: 0.002,
      description: 'Antena de bocina rectangular piramidal. Fuerte diferencia entre planos E y H (relación axial ~1.30) y lóbulos laterales muy atenuados.'
    },
    {
      id: 'solar-deconvolution-benchmark',
      name: 'Tránsito solar con antena de 15 m (calibración)',
      shortName: 'Tránsito solar 15 m',
      organization: 'Caso de calibración',
      diameterM: 15.0,
      frequencyHz: 1.420e9,
      wavelengthM: 0.2111,
      unit: 'arcmin',
      nominalMajorFwhm: 34.5,
      nominalMinorFwhm: 34.2,
      sourceDiameterFwhm: 32.0,
      paDeg: 0.0,
      pointingOffset: { x: 0.0, y: 0.0 },
      nominalSllDb: -15.0,
      apertureEfficiency: 0.58,
      noiseSigma: 0.012,
      baseline: 0.003,
      description: 'Barrido solar a 1.42 GHz (diámetro aparente del Sol ≈ 32 arcmin). El perfil medido de 34.5 arcmin se desconvoluciona a un haz intrínseco de 12.9 arcmin.'
    }
  ];

  function generateSample1DCsv() {
    const rng = window.BeamEngine.createRng(20261130);
    const lines = [
      '# BeamPlot sample 1D cross-scan (power response, deg)',
      '# Synthetic test cut: center=+0.31 deg, FWHM=8.70 deg, baseline=0.05, sidelobes at +/-13.5 deg (-16 dB)',
      'offset_deg,power'
    ];
    for (let i = 0; i <= 120; i++) {
      const x = -24.0 + (48.0 * i) / 120.0;
      const main = window.BeamEngine.gaussian1D(x, 10.0, 0.31, 8.70, 0.05);
      // Small symmetric sidelobes at +-13.5 deg (~ -16 dB -> 0.025 * 10 = 0.25)
      const slL = 0.25 * Math.exp(-0.5 * Math.pow((x - (0.31 - 13.5)) / 1.8, 2));
      const slR = 0.22 * Math.exp(-0.5 * Math.pow((x - (0.31 + 13.5)) / 1.8, 2));
      const noise = window.BeamEngine.gaussianNoise(rng) * 0.018;
      const val = Math.max(0.001, main + slL + slR + noise);
      lines.push(x.toFixed(4) + ',' + val.toFixed(6));
    }
    return lines.join('\n') + '\n';
  }

  function generateSample2DCsv() {
    const rng = window.BeamEngine.createRng(20261131);
    const lines = [
      '# BeamPlot sample 2D raster map (power response, deg)',
      '# Synthetic 2D elliptical beam: cx=+0.30, cy=-0.20, major=9.0 deg, minor=7.4 deg, PA=25 deg',
      'x_deg,y_deg,power'
    ];
    const N = 25;
    for (let j = 0; j < N; j++) {
      const y = -18.0 + (36.0 * j) / (N - 1);
      for (let i = 0; i < N; i++) {
        const x = -18.0 + (36.0 * i) / (N - 1);
        const val = window.BeamEngine.ellipticalGaussian2D(x, y, 1.0, 0.30, -0.20, 9.0, 7.4, 25.0, 0.005);
        const noise = window.BeamEngine.gaussianNoise(rng) * 0.006;
        lines.push(x.toFixed(4) + ',' + y.toFixed(4) + ',' + Math.max(0.0005, val + noise).toFixed(6));
      }
    }
    return lines.join('\n') + '\n';
  }

  window.BeamCatalog = BeamCatalog;
  window.BeamSampleData = {
    generateSample1DCsv: generateSample1DCsv,
    generateSample2DCsv: generateSample2DCsv
  };
})(typeof window !== 'undefined' ? window : this);
