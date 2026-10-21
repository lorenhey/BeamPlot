/**
 * beam-app.js - Main Application Controller for beamplot workbench.
 * Wires real-time sliders, tabs, SVG visualizers, deconvolution lab,
 * and data exports.
 * 
 * Part of beamplot v2.0.0
 */

(function (window) {
  'use strict';

  class BeamApp {
    constructor() {
      this.currentPresetId = 'effelsberg-100m';
      this.scaleMode = 'db'; // 'db' or 'linear'
      this.colormap = 'radioCyan'; // 'radioCyan', 'inferno', 'viridis'
      this.showAiry = true;
      this.showFit = true;
      this.showContours = true;

      // Telescope / measurement state
      this.state = {
        name: 'Effelsberg 100m',
        diameterM: 100.0,
        frequencyHz: 1.420e9,
        wavelengthM: 0.2111,
        unit: 'arcmin',
        unitMultiplierToDeg: 1.0 / 60.0,
        nominalMajorFwhm: 9.0,
        nominalMinorFwhm: 8.9,
        paDeg: 15.0,
        pointingOffset: { x: 0.12, y: -0.08 },
        noiseSigma: 0.015,
        peakPower: 1.0,
        baseline: 0.02,
        sllDb: -16.2,
        solidAngleSr: 0.0,
        directivityDbi: 0.0,
        // Deconvolution state
        obsFwhm: 34.5,
        srcFwhm: 32.0,
        deconvBeamFwhm: 12.9
      };

      // Current 1D cut and 2D grid data
      this.cutData = null;
      this.gridData = null;
      this.lastFit = null;
    }

    init() {
      this.bindDOMElements();
      this.bindEvents();
      this.loadPreset(this.currentPresetId);
      this.initCli();
      this.updateDeconvolutionLab();
    }

    bindDOMElements() {
      // DOM containers
      this.dom = {
        cutPlot: document.getElementById('cut-plot-container'),
        residualsPlot: document.getElementById('residuals-plot-container'),
        canvas2d: document.getElementById('beam-canvas-2d'),
        deconvDiagram: document.getElementById('deconv-diagram-container'),
        cliTerminal: document.getElementById('cli-terminal'),
        cliInput: document.getElementById('cli-input'),

        // Sliders & inputs
        sliderMaj: document.getElementById('slider-major-fwhm'),
        sliderMin: document.getElementById('slider-minor-fwhm'),
        sliderPa: document.getElementById('slider-pa'),
        sliderSquintX: document.getElementById('slider-squint-x'),
        sliderSquintY: document.getElementById('slider-squint-y'),
        sliderNoise: document.getElementById('slider-noise'),
        sliderDiameter: document.getElementById('slider-diameter'),

        // Value displays
        valMaj: document.getElementById('val-major-fwhm'),
        valMin: document.getElementById('val-minor-fwhm'),
        valPa: document.getElementById('val-pa'),
        valSquintX: document.getElementById('val-squint-x'),
        valSquintY: document.getElementById('val-squint-y'),
        valNoise: document.getElementById('val-noise'),
        valDiameter: document.getElementById('val-diameter'),

        // Metric KPI cards
        kpiHpbw: document.getElementById('kpi-hpbw'),
        kpiEllipticity: document.getElementById('kpi-ellipticity'),
        kpiSquint: document.getElementById('kpi-squint'),
        kpiSll: document.getElementById('kpi-sll'),
        kpiSolidAngle: document.getElementById('kpi-solid-angle'),
        kpiDirectivity: document.getElementById('kpi-directivity'),

        // Selectors & toggles
        presetSelect: document.getElementById('preset-select'),
        scaleSelect: document.getElementById('scale-select'),
        colormapSelect: document.getElementById('colormap-select'),
        checkAiry: document.getElementById('check-show-airy'),
        checkFit: document.getElementById('check-show-fit'),

        // Deconvolution inputs
        inputObsFwhm: document.getElementById('input-obs-fwhm'),
        inputSrcFwhm: document.getElementById('input-src-fwhm'),
        deconvKpiBeam: document.getElementById('deconv-kpi-beam'),
        deconvKpiRatio: document.getElementById('deconv-kpi-ratio'),
        deconvKpiSrcPct: document.getElementById('deconv-kpi-src-pct'),
        deconvStatusAlert: document.getElementById('deconv-status-alert'),

        // Buttons
        btnExportJson: document.getElementById('btn-export-json'),
        btnExportSvg: document.getElementById('btn-export-svg'),
        btnReset: document.getElementById('btn-reset-params')
      };
    }

    bindEvents() {
      // Tab switching
      document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
          document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
          document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
          tab.classList.add('active');
          const targetId = tab.getAttribute('data-target');
          const targetContent = document.getElementById(targetId);
          if (targetContent) targetContent.classList.add('active');
          if (targetId === 'tab-workbench') this.render();
        });
      });

      // Preset selector
      if (this.dom.presetSelect) {
        this.dom.presetSelect.addEventListener('change', (e) => {
          this.loadPreset(e.target.value);
        });
      }

      // Scale selector
      if (this.dom.scaleSelect) {
        this.dom.scaleSelect.addEventListener('change', (e) => {
          this.scaleMode = e.target.value;
          this.render();
        });
      }

      // Colormap selector
      if (this.dom.colormapSelect) {
        this.dom.colormapSelect.addEventListener('change', (e) => {
          this.colormap = e.target.value;
          this.render();
        });
      }

      // Checkboxes
      if (this.dom.checkAiry) {
        this.dom.checkAiry.addEventListener('change', (e) => {
          this.showAiry = e.target.checked;
          this.render();
        });
      }
      if (this.dom.checkFit) {
        this.dom.checkFit.addEventListener('change', (e) => {
          this.showFit = e.target.checked;
          this.render();
        });
      }

      // Sliders with reactive recomputation
      const sliders = [
        { el: this.dom.sliderMaj, prop: 'nominalMajorFwhm', valEl: this.dom.valMaj, fmt: (v) => v.toFixed(2) },
        { el: this.dom.sliderMin, prop: 'nominalMinorFwhm', valEl: this.dom.valMin, fmt: (v) => v.toFixed(2) },
        { el: this.dom.sliderPa, prop: 'paDeg', valEl: this.dom.valPa, fmt: (v) => v.toFixed(1) + '°' },
        { el: this.dom.sliderSquintX, subProp: 'x', prop: 'pointingOffset', valEl: this.dom.valSquintX, fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(2) },
        { el: this.dom.sliderSquintY, subProp: 'y', prop: 'pointingOffset', valEl: this.dom.valSquintY, fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(2) },
        { el: this.dom.sliderNoise, prop: 'noiseSigma', valEl: this.dom.valNoise, fmt: (v) => v.toFixed(3) },
        { el: this.dom.sliderDiameter, prop: 'diameterM', valEl: this.dom.valDiameter, fmt: (v) => v.toFixed(1) + ' m' }
      ];

      sliders.forEach(s => {
        if (s.el) {
          s.el.addEventListener('input', (e) => {
            const num = parseFloat(e.target.value);
            if (s.subProp) {
              this.state[s.prop][s.subProp] = num;
            } else {
              this.state[s.prop] = num;
            }
            if (s.valEl) s.valEl.textContent = s.fmt(num);

            // If major < minor, adjust automatically
            if (s.prop === 'nominalMajorFwhm' && this.state.nominalMajorFwhm < this.state.nominalMinorFwhm) {
              this.state.nominalMinorFwhm = this.state.nominalMajorFwhm;
              if (this.dom.sliderMin) this.dom.sliderMin.value = this.state.nominalMinorFwhm;
              if (this.dom.valMin) this.dom.valMin.textContent = this.state.nominalMinorFwhm.toFixed(2);
            }

            this.computeAll();
            this.render();
          });
        }
      });

      // Deconvolution inputs
      if (this.dom.inputObsFwhm && this.dom.inputSrcFwhm) {
        const updateDeconv = () => {
          this.state.obsFwhm = parseFloat(this.dom.inputObsFwhm.value) || 0;
          this.state.srcFwhm = parseFloat(this.dom.inputSrcFwhm.value) || 0;
          this.updateDeconvolutionLab();
        };
        this.dom.inputObsFwhm.addEventListener('input', updateDeconv);
        this.dom.inputSrcFwhm.addEventListener('input', updateDeconv);
      }

      // Export Buttons
      if (this.dom.btnExportJson) {
        this.dom.btnExportJson.addEventListener('click', () => this.exportJsonPassport());
      }
      if (this.dom.btnExportSvg) {
        this.dom.btnExportSvg.addEventListener('click', () => this.exportCutSvg());
      }
      if (this.dom.btnReset) {
        this.dom.btnReset.addEventListener('click', () => this.loadPreset(this.currentPresetId));
      }

      // Responsive window resize
      window.addEventListener('resize', () => {
        this.render();
      });
    }

    loadPreset(presetId) {
      const preset = window.BeamCatalog.find(p => p.id === presetId);
      if (!preset) return;

      this.currentPresetId = preset.id;
      this.state.name = preset.name;
      this.state.diameterM = preset.diameterM;
      this.state.frequencyHz = preset.frequencyHz;
      this.state.wavelengthM = preset.wavelengthM;
      this.state.unit = preset.unit;
      this.state.unitMultiplierToDeg = preset.unitMultiplierToDeg;
      this.state.nominalMajorFwhm = preset.nominalMajorFwhm;
      this.state.nominalMinorFwhm = preset.nominalMinorFwhm;
      this.state.paDeg = preset.paDeg;
      this.state.pointingOffset = { x: preset.pointingOffset.x, y: preset.pointingOffset.y };
      this.state.noiseSigma = preset.noiseSigma;
      this.state.sllDb = preset.nominalSllDb;

      // Update slider bounds & values
      if (this.dom.presetSelect) this.dom.presetSelect.value = preset.id;
      if (this.dom.sliderMaj) {
        this.dom.sliderMaj.value = preset.nominalMajorFwhm;
        this.dom.sliderMaj.max = preset.nominalMajorFwhm * 3.0;
        this.dom.sliderMaj.step = (preset.nominalMajorFwhm * 0.01).toFixed(3);
      }
      if (this.dom.sliderMin) {
        this.dom.sliderMin.value = preset.nominalMinorFwhm;
        this.dom.sliderMin.max = preset.nominalMajorFwhm * 3.0;
        this.dom.sliderMin.step = (preset.nominalMajorFwhm * 0.01).toFixed(3);
      }
      if (this.dom.sliderPa) this.dom.sliderPa.value = preset.paDeg;
      if (this.dom.sliderSquintX) {
        const span = preset.nominalMajorFwhm * 0.4;
        this.dom.sliderSquintX.min = -span;
        this.dom.sliderSquintX.max = span;
        this.dom.sliderSquintX.step = (span * 0.02).toFixed(3);
        this.dom.sliderSquintX.value = preset.pointingOffset.x;
      }
      if (this.dom.sliderSquintY) {
        const span = preset.nominalMajorFwhm * 0.4;
        this.dom.sliderSquintY.min = -span;
        this.dom.sliderSquintY.max = span;
        this.dom.sliderSquintY.step = (span * 0.02).toFixed(3);
        this.dom.sliderSquintY.value = preset.pointingOffset.y;
      }
      if (this.dom.sliderNoise) this.dom.sliderNoise.value = preset.noiseSigma;
      if (this.dom.sliderDiameter) this.dom.sliderDiameter.value = preset.diameterM;

      // Update labels
      if (this.dom.valMaj) this.dom.valMaj.textContent = preset.nominalMajorFwhm.toFixed(2);
      if (this.dom.valMin) this.dom.valMin.textContent = preset.nominalMinorFwhm.toFixed(2);
      if (this.dom.valPa) this.dom.valPa.textContent = preset.paDeg.toFixed(1) + '°';
      if (this.dom.valSquintX) this.dom.valSquintX.textContent = (preset.pointingOffset.x > 0 ? '+' : '') + preset.pointingOffset.x.toFixed(2);
      if (this.dom.valSquintY) this.dom.valSquintY.textContent = (preset.pointingOffset.y > 0 ? '+' : '') + preset.pointingOffset.y.toFixed(2);
      if (this.dom.valNoise) this.dom.valNoise.textContent = preset.noiseSigma.toFixed(3);
      if (this.dom.valDiameter) this.dom.valDiameter.textContent = preset.diameterM.toFixed(1) + ' m';

      // Update unit labels across UI
      document.querySelectorAll('.unit-label').forEach(el => el.textContent = preset.unit);

      // Recompute and render
      this.computeAll();
      this.render();
    }

    computeAll() {
      const s = this.state;

      // 1. Compute solid angle and directivity
      const majRad = (s.nominalMajorFwhm * s.unitMultiplierToDeg) * (Math.PI / 180.0);
      const minRad = (s.nominalMinorFwhm * s.unitMultiplierToDeg) * (Math.PI / 180.0);
      s.solidAngleSr = BeamEngine.gaussianSolidAngle(majRad, minRad);
      const dir = BeamEngine.directivity(s.solidAngleSr);
      s.directivityDbi = dir.dBi;

      // 2. Generate 1D Cross-Scan Cut data
      const spanFwhm = s.nominalMajorFwhm * 3.5;
      const numPts = 160;
      const xArr = new Float64Array(numPts);
      const yArr = new Float64Array(numPts);
      const airyArr = new Float64Array(numPts);

      const dx = (2.0 * spanFwhm) / (numPts - 1);
      const startX = -spanFwhm;

      for (let i = 0; i < numPts; i++) {
        const xVal = startX + i * dx;
        xArr[i] = xVal;

        // 1D Gaussian with squint and background
        const gVal = BeamEngine.gaussian1D(xVal, 1.0, s.pointingOffset.x, s.nominalMajorFwhm, s.baseline);
        // Add random pseudo-noise
        const noise = (Math.random() - 0.5) * 2.0 * s.noiseSigma;
        yArr[i] = Math.max(0.0001, gVal + noise);

        // Theoretical Airy disk
        const xRad = (xVal * s.unitMultiplierToDeg) * (Math.PI / 180.0);
        airyArr[i] = BeamEngine.airyDiskPower(xRad, 1.0, s.diameterM, s.wavelengthM);
      }

      // 3. Perform 1D Gaussian Fit
      const fit = BeamEngine.fitGaussian1D(xArr, yArr);
      this.lastFit = fit;

      const fitCurve = new Float64Array(numPts);
      if (fit) {
        for (let i = 0; i < numPts; i++) {
          fitCurve[i] = BeamEngine.gaussian1D(xArr[i], fit.amplitude, fit.center, fit.fwhm, fit.baseline);
        }
      }

      // 4. Measure Sidelobes
      const sidelobe = BeamEngine.measureSidelobes(xArr, yArr, fit ? fit.center : s.pointingOffset.x, fit ? fit.fwhm : s.nominalMajorFwhm);

      this.cutData = {
        x: xArr,
        y: yArr,
        fitCurve: fitCurve,
        airyCurve: airyArr,
        fwhm: fit ? fit.fwhm : s.nominalMajorFwhm,
        center: fit ? fit.center : s.pointingOffset.x,
        sidelobe: sidelobe
      };

      // 5. Generate 2D Grid
      const N = 64;
      const span2D = s.nominalMajorFwhm * 2.5;
      const Z = new Float64Array(N * N);
      const step2D = (2.0 * span2D) / (N - 1);

      for (let j = 0; j < N; j++) {
        const yVal = -span2D + j * step2D;
        for (let i = 0; i < N; i++) {
          const xVal = -span2D + i * step2D;
          const val = BeamEngine.ellipticalGaussian2D(
            xVal, yVal, 1.0,
            s.pointingOffset.x, s.pointingOffset.y,
            s.nominalMajorFwhm, s.nominalMinorFwhm,
            s.paDeg, s.baseline
          );
          const noise = (Math.random() - 0.5) * 2.0 * s.noiseSigma;
          Z[j * N + i] = Math.max(0.0001, val + noise);
        }
      }

      this.gridData = {
        N: N,
        Z: Z,
        xRange: [-span2D, span2D],
        yRange: [-span2D, span2D],
        cx: s.pointingOffset.x,
        cy: s.pointingOffset.y,
        majFwhm: s.nominalMajorFwhm,
        minFwhm: s.nominalMinorFwhm,
        paDeg: s.paDeg
      };

      // Update KPI cards
      this.updateKpis();
    }

    updateKpis() {
      const s = this.state;
      const fit = this.lastFit;

      if (this.dom.kpiHpbw) {
        this.dom.kpiHpbw.textContent = `${fit ? fit.fwhm.toFixed(2) : s.nominalMajorFwhm.toFixed(2)} ${s.unit}`;
      }
      if (this.dom.kpiEllipticity) {
        const axialRatio = s.nominalMajorFwhm / Math.max(s.nominalMinorFwhm, 1e-4);
        const ellipticity = 1.0 - (1.0 / axialRatio);
        this.dom.kpiEllipticity.textContent = `${axialRatio.toFixed(3)} (${(ellipticity * 100).toFixed(1)}%)`;
      }
      if (this.dom.kpiSquint) {
        const sqMag = Math.sqrt(s.pointingOffset.x * s.pointingOffset.x + s.pointingOffset.y * s.pointingOffset.y);
        this.dom.kpiSquint.textContent = `${sqMag.toFixed(2)} ${s.unit}`;
      }
      if (this.dom.kpiSll) {
        this.dom.kpiSll.textContent = `${s.sllDb ? s.sllDb.toFixed(1) : '-16.2'} dB`;
      }
      if (this.dom.kpiSolidAngle) {
        this.dom.kpiSolidAngle.textContent = `${s.solidAngleSr.toExponential(3)} sr`;
      }
      if (this.dom.kpiDirectivity) {
        this.dom.kpiDirectivity.textContent = `${s.directivityDbi.toFixed(1)} dBi`;
      }
    }

    updateDeconvolutionLab() {
      const obs = this.state.obsFwhm;
      const src = this.state.srcFwhm;
      const unit = this.state.unit;

      const res = BeamEngine.deconvolveGaussianSource(obs, src);
      if (!res.valid) {
        if (this.dom.deconvStatusAlert) {
          this.dom.deconvStatusAlert.className = 'status-badge status-err';
          this.dom.deconvStatusAlert.textContent = res.error;
        }
        if (this.dom.deconvKpiBeam) this.dom.deconvKpiBeam.textContent = 'NO EVALUABLE';
        if (this.dom.deconvKpiRatio) this.dom.deconvKpiRatio.textContent = '--';
        if (this.dom.deconvKpiSrcPct) this.dom.deconvKpiSrcPct.textContent = '--';
      } else {
        if (this.dom.deconvStatusAlert) {
          this.dom.deconvStatusAlert.className = 'status-badge status-ok';
          this.dom.deconvStatusAlert.textContent = '✓ Desconvolución física válida y convergente.';
        }
        if (this.dom.deconvKpiBeam) this.dom.deconvKpiBeam.textContent = `${res.beamFwhm.toFixed(2)} ${unit}`;
        if (this.dom.deconvKpiRatio) this.dom.deconvKpiRatio.textContent = `${res.broadeningRatio.toFixed(2)}x`;
        if (this.dom.deconvKpiSrcPct) this.dom.deconvKpiSrcPct.textContent = `${res.sourceContributionPct.toFixed(1)}%`;

        if (this.dom.deconvDiagram) {
          BeamPlotter.renderDeconvolutionDiagram(this.dom.deconvDiagram, obs, src, res.beamFwhm, unit);
        }
      }
    }

    render() {
      if (!this.cutData || !this.gridData) return;

      // 1. Render 1D Cut SVG
      if (this.dom.cutPlot) {
        BeamPlotter.render1DCut(this.dom.cutPlot, this.cutData, {
          scale: this.scaleMode,
          showAiry: this.showAiry,
          showFit: this.showFit,
          unit: this.state.unit
        });
      }

      // 2. Render Residuals
      if (this.dom.residualsPlot && this.lastFit) {
        BeamPlotter.renderResiduals(this.dom.residualsPlot, this.cutData.x, this.lastFit.residuals, this.state.unit);
      }

      // 3. Render 2D Heatmap
      if (this.dom.canvas2d) {
        BeamPlotter.render2DMap(this.dom.canvas2d, this.gridData, {
          unit: this.state.unit,
          colormap: this.colormap,
          showContours: this.showContours
        });
      }
    }

    initCli() {
      if (window.BeamCli && this.dom.cliTerminal && this.dom.cliInput) {
        window.BeamCli.init(this.dom.cliTerminal, this.dom.cliInput, this);
      }
    }

    runFit1D() {
      this.computeAll();
      this.render();
      return this.lastFit;
    }

    getState() {
      return this.state;
    }

    generatePassport() {
      const s = this.state;
      const fit = this.lastFit;
      return {
        session_id: 'BP-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
        date_analyzed: new Date().toISOString(),
        dataset_name: s.name,
        frequency_hz: s.frequencyHz,
        wavelength_m: s.wavelengthM,
        telescope_diameter_m: s.diameterM,
        unit: s.unit,
        measurements: {
          model_name: 'elliptical_gaussian_2d',
          major_fwhm: fit ? fit.fwhm : s.nominalMajorFwhm,
          minor_fwhm: s.nominalMinorFwhm,
          axis_ratio: s.nominalMajorFwhm / Math.max(s.nominalMinorFwhm, 1e-4),
          position_angle_deg: s.paDeg,
          center_x: fit ? fit.center : s.pointingOffset.x,
          center_y: s.pointingOffset.y,
          peak_sidelobe_db: s.sllDb,
          gaussian_solid_angle_sr: s.solidAngleSr,
          directivity_dbi: s.directivityDbi,
          goodness_of_fit_r2: fit ? fit.rSquared : 1.0,
          rms_residual: fit ? fit.rmsResidual : 0.0
        },
        provenance: {
          software: 'BeamPlot',
          version: '2.0.0',
          engine: 'beam-engine.js'
        }
      };
    }

    exportJsonPassport() {
      const passport = this.generatePassport();
      const str = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(passport, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', str);
      downloadAnchor.setAttribute('download', `beamplot_passport_${this.currentPresetId}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    }

    exportCutSvg() {
      if (!this.dom.cutPlot) return;
      const svgEl = this.dom.cutPlot.querySelector('svg');
      if (!svgEl) return;
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgEl);
      const str = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', str);
      downloadAnchor.setAttribute('download', `beamplot_cut_${this.currentPresetId}.svg`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    }
  }

  // Initialize on DOM load
  document.addEventListener('DOMContentLoaded', () => {
    const app = new BeamApp();
    app.init();
    window.beamApp = app;
  });
})(typeof window !== 'undefined' ? window : this);
