/**
 * beam-catalog.js - Benchmark single-dish radio telescopes, horn antennas,
 * and calibrator transit datasets.
 * 
 * Part of beamplot v2.0.0
 */

(function (window) {
  'use strict';

  const BeamCatalog = [
    {
      id: 'effelsberg-100m',
      name: 'Effelsberg 100m (Alemania)',
      organization: 'Max-Planck-Institut für Radioastronomie (MPIfR)',
      diameterM: 100.0,
      frequencyHz: 1.420e9, // 1.42 GHz (HI Line)
      wavelengthM: 0.2111,
      unit: 'arcmin',
      unitMultiplierToDeg: 1.0 / 60.0,
      nominalMajorFwhm: 9.0, // arcmin
      nominalMinorFwhm: 8.9, // arcmin
      paDeg: 15.0,
      pointingOffset: { x: 0.12, y: -0.08 }, // arcmin
      nominalSllDb: -16.2,
      apertureEfficiency: 0.65,
      noiseSigma: 0.015,
      description: 'El radiotelescopio totalmente orientable de 100 metros de Effelsberg. Patrón medido en banda L (21 cm), con excelente simetría circular y bajo nivel de lóbulos secundarios.'
    },
    {
      id: 'parkes-64m',
      name: 'Parkes 64m "The Dish" (Australia)',
      organization: 'CSIRO Space & Astronomy',
      diameterM: 64.0,
      frequencyHz: 1.400e9,
      wavelengthM: 0.2141,
      unit: 'arcmin',
      unitMultiplierToDeg: 1.0 / 60.0,
      nominalMajorFwhm: 14.1, // arcmin
      nominalMinorFwhm: 13.9,
      paDeg: 42.0,
      pointingOffset: { x: -0.25, y: 0.18 },
      nominalSllDb: -14.5,
      apertureEfficiency: 0.60,
      noiseSigma: 0.02,
      description: 'El histórico reflector de 64 m de Parkes en Nueva Gales del Sur. Descubridor de la mayoría de los púlsares conocidos y fundamental para cartografía de la línea de hidrógeno Galáctica.'
    },
    {
      id: 'fast-500m',
      name: 'FAST 500m (Tianyan, China)',
      organization: 'National Astronomical Observatories, CAS',
      diameterM: 300.0, // Illuminated aperture
      frequencyHz: 1.400e9,
      wavelengthM: 0.2141,
      unit: 'arcmin',
      unitMultiplierToDeg: 1.0 / 60.0,
      nominalMajorFwhm: 2.9, // arcmin
      nominalMinorFwhm: 2.85,
      paDeg: 8.0,
      pointingOffset: { x: 0.04, y: 0.02 },
      nominalSllDb: -18.0,
      apertureEfficiency: 0.68,
      noiseSigma: 0.01,
      description: 'Five-hundred-meter Aperture Spherical radio Telescope (FAST). Apertura activa iluminada de 300 m formada por una parábola dinámica dentro de la cuenca esférica.'
    },
    {
      id: 'arecibo-305m',
      name: 'Arecibo 305m (Puerto Rico, Legado)',
      organization: 'NAIC / NSF (1963-2020)',
      diameterM: 221.0, // Effective aperture
      frequencyHz: 1.420e9,
      wavelengthM: 0.2111,
      unit: 'arcmin',
      unitMultiplierToDeg: 1.0 / 60.0,
      nominalMajorFwhm: 3.2, // arcmin
      nominalMinorFwhm: 3.15,
      paDeg: 0.0,
      pointingOffset: { x: -0.05, y: -0.03 },
      nominalSllDb: -13.5,
      apertureEfficiency: 0.55,
      noiseSigma: 0.018,
      description: 'Patrón de referencia histórica del reflector esférico de 305 metros con corrección óptica de cúpula gregoriana. Base fundamental de la radioastronomía pulsar y radar planetario.'
    },
    {
      id: 'amateur-dish-3m',
      name: 'Radiotelescopio Amateur 3m (L-Band)',
      organization: 'Estación de Radioastronomía Amateur / Docente',
      diameterM: 3.0,
      frequencyHz: 1.4204e9, // 1420.4 MHz
      wavelengthM: 0.21106,
      unit: 'deg',
      unitMultiplierToDeg: 1.0,
      nominalMajorFwhm: 4.8, // deg
      nominalMinorFwhm: 4.6, // deg
      paDeg: 60.0,
      pointingOffset: { x: 0.35, y: -0.22 },
      nominalSllDb: -13.2,
      apertureEfficiency: 0.50,
      noiseSigma: 0.035,
      description: 'Antena parabólica de 3 metros típica de universidades y proyectos aficionados para detección de la línea HI de 21 cm. Muestra asimetrías y squint de apuntamiento típicos de alimentador desplazado.'
    },
    {
      id: 'horn-antenna-hi',
      name: 'Bocina Piramidal HI (Horn Antenna)',
      organization: 'Instrumento de Calibración Absoluta',
      diameterM: 0.55, // Equivalent dimension
      frequencyHz: 1.4204e9,
      wavelengthM: 0.21106,
      unit: 'deg',
      unitMultiplierToDeg: 1.0,
      nominalMajorFwhm: 28.5, // deg
      nominalMinorFwhm: 22.0, // deg (Plano E vs Plano H)
      paDeg: 90.0,
      pointingOffset: { x: 0.0, y: 0.0 },
      nominalSllDb: -22.0,
      apertureEfficiency: 0.78,
      noiseSigma: 0.02,
      description: 'Bocina rectangular piramidal de bocanada metálica. Notable diferencia entre los anchos de haz de plano E y plano H, con lóbulos secundarios ultra bajos y calibración de ganancia absoluta.'
    },
    {
      id: 'solar-deconvolution-benchmark',
      name: 'Calibración con Tránsito Solar (Desconvolución)',
      organization: 'Caso de Estudio Físico',
      diameterM: 15.0,
      frequencyHz: 1.420e9,
      wavelengthM: 0.2111,
      unit: 'arcmin',
      unitMultiplierToDeg: 1.0 / 60.0,
      nominalMajorFwhm: 34.5, // Arcmin observado convolucionado
      nominalMinorFwhm: 34.2,
      sourceDiameterFwhm: 32.0, // Diámetro aparente del Sol en radio (32 arcmin)
      paDeg: 0.0,
      pointingOffset: { x: 0.0, y: 0.0 },
      nominalSllDb: -15.0,
      apertureEfficiency: 0.58,
      noiseSigma: 0.025,
      description: 'Observación del Sol durante un escaneo en ascensión recta. El diámetro solar de 32 arcmin ensancha el haz medido a 34.5 arcmin. La desconvolución gaussiana extrae el verdadero haz intrínseco de 12.9 arcmin.'
    }
  ];

  window.BeamCatalog = BeamCatalog;
})(typeof window !== 'undefined' ? window : this);
