# BeamPlot

BeamPlot is a lightweight scientific workbench for measured radio-telescope beam patterns. Open a beam cut or map, measure its center and width, inspect sidelobes and residuals, compare frequencies or configurations, and export a reproducible beam characterization.

It measures the beam you actually have, rather than assuming the beam you expected.

## Motivation
> Tengo una medición o un modelo del beam de mi radiotelescopio. ¿Qué forma tiene realmente?

BeamPlot transforms raw angular scans (offset_x, offset_y, response) into a physical, traceable, and reproducible description of the beam. It distinguishes between primary beams and synthesized beams, and between power response and electric field, providing geometric certainty for telescope analysis without the bloat of full electromagnetic simulators.

## Features
- **1D Cut & Cross-Scan**: Drag and drop RA/Dec scans to fit baselines, locate the peak, and measure FWHM and center offsets.
- **2D Map Analysis**: Extract elliptical Gaussian parameters (major/minor axes, PA) and analyze residuals.
- **Source Deconvolution**: Understand if you are measuring the telescope beam or the convolution with an extended source (e.g., the Sun).
- **Map Completeness**: Explicitly checks if the map is large enough to claim knowledge of total solid angle or sidelobes.
- **Frequency Morphing**: See how your beam scales with wavelength.
- **Beam Passport**: Generate a comprehensive JSON/Markdown/PDF passport of the beam.

## Installation
\\\ash
pip install .
\\\

## Quick Start
\\\ash
beamplot demo
beamplot map beam.fits
\\\

## Documentation
- What is a Telescope Beam?
- Power vs Field Patterns
- Gaussian and Uniform Circular Aperture Models
- Solid Angle calculations

(See the docs folder for more information).

