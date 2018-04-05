/**
 * beam-app.js - Application controller for BeamPlot.
 * Handles real CSV/TSV file loading (1D cuts and 2D maps), reference models,
 * view switching (Table & Plots / Plain Text / JSON), deconvolution lab, and exports.
 *
 * Dedicated to the Public Domain under CC0 1.0 Universal.
 */

(function (window) {
  'use strict';

  class BeamApp {
    constructor() {
      this.activeSection = 'tab-workbench';
      this.activeView = 'visual'; // 'visual' | 'text' | 'json'
      this.sourceKind = 'reference'; // 'reference' | 'file'
      this.dataDimension = '2d'; // '1d' | '2d'
      this.currentPresetId = 'effelsberg-100m';
      this.noiseSeed = 4201;

      this.displayScale = 'db'; // 'db' | 'normalized' | 'raw'
      this.responseType = 'power'; // 'power' | 'electric_field'
      this.colormap = 'autoGray';
      this.themePref = 'system'; // 'system' | 'dark' | 'light'
      this.resolvedTheme = 'light';
      this.showFit = true;
      this.showAiry = true;

      this.uploadedData = null; // Parsed file record when sourceKind === 'file'

      this.state = {
        name: 'Effelsberg 100 m (banda L, 21 cm)',
        filename: null,
        diameterM: 100.0,
        frequencyHz: 1.420e9,
        wavelengthM: 0.2111,
        unit: 'arcmin',
        nominalMajorFwhm: 9.0,
        nominalMinorFwhm: 8.9,
        paDeg: 15.0,
        pointingOffset: { x: 0.12, y: -0.08 },
        noiseSigma: 0.008,
        baseline: 0.002,
        nominalSllDb: -16.2,
        // Deconvolution calculator state
        obsFwhm: 34.5,
        srcFwhm: 32.0,
        deconvUnit: 'arcmin'
      };

      this.analysis = null;
      this.cutData = null;
      this.mapData = null;
    }

    init() {
      this.bindDOMElements();
      this.initTheme();
      this.populateCatalogTable();
      this.populateSidebarExamples();
      this.bindEvents();
      this.loadPreset(this.currentPresetId);
      this.updateDeconvolutionLab();
      this.handleInitialHash();
    }

    initTheme() {
      let pref = 'system';
      try {
        const saved = localStorage.getItem('beamplot-theme');
        if (saved === 'system' || saved === 'dark' || saved === 'light') pref = saved;
      } catch (e) {}
      this.applyTheme(pref, false);

      if (window.matchMedia) {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onSystemChange = () => {
          if (this.themePref === 'system') {
            this.applyTheme('system', true);
          }
        };
        if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
        else if (mq.addListener) mq.addListener(onSystemChange);
      }
    }

    applyTheme(pref, rerender) {
      const normalized = (pref === 'dark' || pref === 'light') ? pref : 'system';
      this.themePref = normalized;
      try {
        localStorage.setItem('beamplot-theme', normalized);
      } catch (e) {}

      const sysDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      const resolved = normalized === 'system' ? (sysDark ? 'dark' : 'light') : normalized;
      this.resolvedTheme = resolved;

      document.documentElement.setAttribute('data-theme-pref', normalized);
      document.documentElement.setAttribute('data-resolved-theme', resolved);

      if (this.dom && this.dom.themeBtns) {
        this.dom.themeBtns.forEach((btn) => {
          const isActive = btn.dataset.theme === normalized;
          btn.classList.toggle('active', isActive);
          btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
      }

      if (rerender) {
        this.renderPlots();
        this.updateDeconvolutionLab();
      }
    }

    bindDOMElements() {
      this.dom = {
        // Navigation & views
        navLinks: document.querySelectorAll('.nav-link[data-target]'),
        sections: document.querySelectorAll('.section-panel'),
        themeBtns: document.querySelectorAll('.theme-btn[data-theme]'),
        viewLinks: document.querySelectorAll('.view-link[data-view]'),
        viewVisual: document.getElementById('view-visual'),
        viewText: document.getElementById('view-text'),
        viewJson: document.getElementById('view-json'),
        plainTextPre: document.getElementById('plain-text-output'),
        jsonPre: document.getElementById('json-output'),

        // Status strip & badges
        statusStrip: document.getElementById('status-strip'),
        mapSection: document.getElementById('section-2d-map'),
        mapUnavailableNote: document.getElementById('map-unavailable-note'),
        mapCaption: document.getElementById('map-caption'),
        cutCaption: document.getElementById('cut-caption'),
        metricsTbody: document.getElementById('metrics-table-body'),

        // Plots
        cutPlot: document.getElementById('cut-plot-container'),
        residualsPlot: document.getElementById('residuals-plot-container'),
        canvas2d: document.getElementById('beam-canvas-2d'),
        deconvDiagram: document.getElementById('deconv-diagram-container'),

        // File upload & paste
        fileInput: document.getElementById('file-input'),
        fileUnitSelect: document.getElementById('file-unit-select'),
        responseTypeSelect: document.getElementById('response-type-select'),
        scaleSelect: document.getElementById('scale-select'),
        colormapSelect: document.getElementById('colormap-select'),
        pasteToggle: document.getElementById('btn-toggle-paste'),
        pastePanel: document.getElementById('paste-panel'),
        pasteTextarea: document.getElementById('paste-textarea'),
        btnParsePaste: document.getElementById('btn-parse-paste'),
        btnLoadSample1D: document.getElementById('btn-load-sample-1d'),
        btnLoadSample2D: document.getElementById('btn-load-sample-2d'),
        btnDownloadSample1D: document.getElementById('btn-download-sample-1d'),
        fileErrorBox: document.getElementById('file-error-box'),

        // Sidebar reference model controls
        examplesList: document.getElementById('reference-examples-list'),
        refFieldset: document.getElementById('ref-model-fieldset'),
        refDisabledNote: document.getElementById('ref-disabled-note'),
        sliderMaj: document.getElementById('slider-major-fwhm'),
        sliderMin: document.getElementById('slider-minor-fwhm'),
        sliderPa: document.getElementById('slider-pa'),
        sliderSquintX: document.getElementById('slider-squint-x'),
        sliderSquintY: document.getElementById('slider-squint-y'),
        sliderNoise: document.getElementById('slider-noise'),
        sliderDiameter: document.getElementById('slider-diameter'),
        valMaj: document.getElementById('val-major-fwhm'),
        valMin: document.getElementById('val-minor-fwhm'),
        valPa: document.getElementById('val-pa'),
        valSquintX: document.getElementById('val-squint-x'),
        valSquintY: document.getElementById('val-squint-y'),
        valNoise: document.getElementById('val-noise'),
        valDiameter: document.getElementById('val-diameter'),
        checkFit: document.getElementById('check-show-fit'),
        checkAiry: document.getElementById('check-show-airy'),
        btnReset: document.getElementById('btn-reset-params'),
        btnReseed: document.getElementById('btn-reseed-noise'),

        // Exports
        btnExportSvg: document.getElementById('btn-export-svg'),
        btnExportJson: document.getElementById('btn-export-json'),
        btnExportTxt: document.getElementById('btn-export-txt'),

        // Deconvolution lab
        inputObsFwhm: document.getElementById('input-obs-fwhm'),
        inputSrcFwhm: document.getElementById('input-src-fwhm'),
        deconvUnitSelect: document.getElementById('deconv-unit-select'),
        deconvStatusStrip: document.getElementById('deconv-status-strip'),
        deconvTbody: document.getElementById('deconv-table-body'),
        deconvExampleLinks: document.querySelectorAll('.deconv-example[data-obs]'),

        // Catalog table
        catalogTbody: document.getElementById('catalog-table-body')
      };
    }

    populateSidebarExamples() {
      if (!this.dom.examplesList) return;
      this.dom.examplesList.innerHTML = '';
      window.BeamCatalog.forEach((p) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '#analisis';
        a.textContent = p.shortName;
        a.dataset.presetId = p.id;
        a.addEventListener('click', (e) => {
          e.preventDefault();
          this.loadPreset(p.id);
          this.switchSection('tab-workbench');
        });
        const meta = document.createElement('span');
        meta.className = 'rail-item-meta';
        meta.textContent = ` (${p.nominalMajorFwhm.toFixed(1)} ${p.unit})`;
        li.appendChild(a);
        li.appendChild(meta);
        this.dom.examplesList.appendChild(li);
      });
    }

    populateCatalogTable() {
      if (!this.dom.catalogTbody) return;
      this.dom.catalogTbody.innerHTML = '';
      window.BeamCatalog.forEach((p) => {
        const tr = document.createElement('tr');
        const freqGhz = (p.frequencyHz / 1e9).toFixed(3);
        const effPct = Math.round(p.apertureEfficiency * 100) + '%';
        tr.innerHTML =
          `<td><strong>${this.esc(p.shortName)}</strong><br><span class="muted">${this.esc(p.organization)}</span></td>` +
          `<td class="num">${p.diameterM.toFixed(2)} m</td>` +
          `<td class="num">${freqGhz} GHz</td>` +
          `<td class="num">${p.nominalMajorFwhm.toFixed(2)} ${this.esc(p.unit)}</td>` +
          `<td class="num">${p.nominalMinorFwhm.toFixed(2)} ${this.esc(p.unit)}</td>` +
          `<td class="num">${p.nominalSllDb.toFixed(1)} dB</td>` +
          `<td class="num">${effPct}</td>` +
          `<td><a href="#analisis" class="catalog-load-link" data-preset="${this.esc(p.id)}">Cargar</a></td>`;
        this.dom.catalogTbody.appendChild(tr);
      });

      this.dom.catalogTbody.querySelectorAll('.catalog-load-link').forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          this.loadPreset(link.dataset.preset);
          this.switchSection('tab-workbench');
        });
      });
    }

    bindEvents() {
      // Main header navigation
      this.dom.navLinks.forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          this.switchSection(link.dataset.target);
        });
      });

      // Theme toggle (Sistema / Oscuro / Claro)
      this.dom.themeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.applyTheme(btn.dataset.theme, true);
        });
      });

      // Sub-view switcher (Table & Plots | Plain Text | JSON)
      this.dom.viewLinks.forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          this.switchView(link.dataset.view);
        });
      });

      // Display options
      if (this.dom.scaleSelect) {
        this.dom.scaleSelect.addEventListener('change', (e) => {
          this.displayScale = e.target.value;
          this.renderAll();
        });
      }
      if (this.dom.responseTypeSelect) {
        this.dom.responseTypeSelect.addEventListener('change', (e) => {
          this.responseType = e.target.value;
          this.recomputeAndRender();
        });
      }
      if (this.dom.colormapSelect) {
        this.dom.colormapSelect.addEventListener('change', (e) => {
          this.colormap = e.target.value;
          this.renderAll();
        });
      }
      if (this.dom.fileUnitSelect) {
        this.dom.fileUnitSelect.addEventListener('change', (e) => {
          this.state.unit = e.target.value;
          if (this.uploadedData) {
            this.uploadedData.unit = e.target.value;
          }
          this.recomputeAndRender();
        });
      }
      if (this.dom.checkFit) {
        this.dom.checkFit.addEventListener('change', (e) => {
          this.showFit = e.target.checked;
          this.renderAll();
        });
      }
      if (this.dom.checkAiry) {
        this.dom.checkAiry.addEventListener('change', (e) => {
          this.showAiry = e.target.checked;
          this.renderAll();
        });
      }

      // File upload
      if (this.dom.fileInput) {
        this.dom.fileInput.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            this.loadFromCsvText(String(reader.result || ''), file.name);
          };
          reader.onerror = () => {
            this.showFileError('No se pudo leer el archivo seleccionado.');
          };
          reader.readAsText(file);
        });
      }

      // Paste CSV toggle & parse
      if (this.dom.pasteToggle && this.dom.pastePanel) {
        this.dom.pasteToggle.addEventListener('click', (e) => {
          e.preventDefault();
          const hidden = this.dom.pastePanel.hasAttribute('hidden');
          if (hidden) this.dom.pastePanel.removeAttribute('hidden');
          else this.dom.pastePanel.setAttribute('hidden', '');
        });
      }
      if (this.dom.btnParsePaste) {
        this.dom.btnParsePaste.addEventListener('click', () => {
          const txt = this.dom.pasteTextarea ? this.dom.pasteTextarea.value : '';
          this.loadFromCsvText(txt, 'datos_pegados.csv');
        });
      }

      // Sample CSV loaders & download
      if (this.dom.btnLoadSample1D) {
        this.dom.btnLoadSample1D.addEventListener('click', (e) => {
          e.preventDefault();
          this.loadFromCsvText(window.BeamSampleData.generateSample1DCsv(), 'ejemplo_corte_1d.csv');
        });
      }
      if (this.dom.btnLoadSample2D) {
        this.dom.btnLoadSample2D.addEventListener('click', (e) => {
          e.preventDefault();
          this.loadFromCsvText(window.BeamSampleData.generateSample2DCsv(), 'ejemplo_mapa_2d.csv');
        });
      }
      if (this.dom.btnDownloadSample1D) {
        this.dom.btnDownloadSample1D.addEventListener('click', (e) => {
          e.preventDefault();
          this.triggerDownload(window.BeamSampleData.generateSample1DCsv(), 'beamplot_sample_1d.csv', 'text/csv;charset=utf-8');
        });
      }

      // Reference model sliders
      const sliders = [
        { el: this.dom.sliderMaj, prop: 'nominalMajorFwhm', valEl: this.dom.valMaj, fmt: (v) => v.toFixed(2) + ' ' + this.state.unit },
        { el: this.dom.sliderMin, prop: 'nominalMinorFwhm', valEl: this.dom.valMin, fmt: (v) => v.toFixed(2) + ' ' + this.state.unit },
        { el: this.dom.sliderPa, prop: 'paDeg', valEl: this.dom.valPa, fmt: (v) => v.toFixed(1) + '°' },
        { el: this.dom.sliderSquintX, subProp: 'x', prop: 'pointingOffset', valEl: this.dom.valSquintX, fmt: (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + ' ' + this.state.unit },
        { el: this.dom.sliderSquintY, subProp: 'y', prop: 'pointingOffset', valEl: this.dom.valSquintY, fmt: (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + ' ' + this.state.unit },
        { el: this.dom.sliderNoise, prop: 'noiseSigma', valEl: this.dom.valNoise, fmt: (v) => v.toFixed(3) },
        { el: this.dom.sliderDiameter, prop: 'diameterM', valEl: this.dom.valDiameter, fmt: (v) => v.toFixed(1) + ' m' }
      ];

      sliders.forEach((s) => {
        if (!s.el) return;
        s.el.addEventListener('input', (e) => {
          if (this.sourceKind !== 'reference') return;
          const num = parseFloat(e.target.value);
          if (s.subProp) this.state[s.prop][s.subProp] = num;
          else this.state[s.prop] = num;

          if (s.prop === 'nominalMajorFwhm' && this.state.nominalMajorFwhm < this.state.nominalMinorFwhm) {
            this.state.nominalMinorFwhm = this.state.nominalMajorFwhm;
            if (this.dom.sliderMin) this.dom.sliderMin.value = this.state.nominalMinorFwhm;
          }
          if (s.prop === 'nominalMinorFwhm' && this.state.nominalMinorFwhm > this.state.nominalMajorFwhm) {
            this.state.nominalMajorFwhm = this.state.nominalMinorFwhm;
            if (this.dom.sliderMaj) this.dom.sliderMaj.value = this.state.nominalMajorFwhm;
          }
          this.syncSliderLabels();
          this.recomputeAndRender();
        });
      });

      if (this.dom.btnReset) {
        this.dom.btnReset.addEventListener('click', () => this.loadPreset(this.currentPresetId));
      }
      if (this.dom.btnReseed) {
        this.dom.btnReseed.addEventListener('click', () => {
          this.noiseSeed = (this.noiseSeed + 7919) >>> 0;
          this.recomputeAndRender();
        });
      }

      // Exports
      if (this.dom.btnExportSvg) {
        this.dom.btnExportSvg.addEventListener('click', (e) => {
          e.preventDefault();
          this.exportCutSvg();
        });
      }
      if (this.dom.btnExportJson) {
        this.dom.btnExportJson.addEventListener('click', (e) => {
          e.preventDefault();
          this.exportJsonPassport();
        });
      }
      if (this.dom.btnExportTxt) {
        this.dom.btnExportTxt.addEventListener('click', (e) => {
          e.preventDefault();
          this.exportPlainTextReport();
        });
      }

      // Deconvolution lab
      const updateDeconv = () => {
        this.state.obsFwhm = parseFloat(this.dom.inputObsFwhm.value);
        this.state.srcFwhm = parseFloat(this.dom.inputSrcFwhm.value);
        if (this.dom.deconvUnitSelect) this.state.deconvUnit = this.dom.deconvUnitSelect.value;
        this.updateDeconvolutionLab();
      };
      if (this.dom.inputObsFwhm) this.dom.inputObsFwhm.addEventListener('input', updateDeconv);
      if (this.dom.inputSrcFwhm) this.dom.inputSrcFwhm.addEventListener('input', updateDeconv);
      if (this.dom.deconvUnitSelect) this.dom.deconvUnitSelect.addEventListener('change', updateDeconv);

      this.dom.deconvExampleLinks.forEach((link) => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          if (this.dom.inputObsFwhm) this.dom.inputObsFwhm.value = link.dataset.obs;
          if (this.dom.inputSrcFwhm) this.dom.inputSrcFwhm.value = link.dataset.src;
          if (this.dom.deconvUnitSelect && link.dataset.unit) this.dom.deconvUnitSelect.value = link.dataset.unit;
          updateDeconv();
        });
      });

      window.addEventListener('resize', () => {
        if (this.activeSection === 'tab-workbench' && this.activeView === 'visual') {
          this.renderPlots();
        } else if (this.activeSection === 'tab-deconv') {
          this.updateDeconvolutionLab();
        }
      });
    }

    handleInitialHash() {
      const hashMap = {
        '#analisis': 'tab-workbench',
        '#desconvolucion': 'tab-deconv',
        '#catalogo': 'tab-catalog',
        '#referencia': 'tab-theory'
      };
      const target = hashMap[window.location.hash];
      if (target) this.switchSection(target);
    }

    switchSection(targetId) {
      this.activeSection = targetId;
      this.dom.navLinks.forEach((l) => {
        const isActive = l.dataset.target === targetId;
        l.classList.toggle('active', isActive);
        if (isActive) l.setAttribute('aria-current', 'page');
        else l.removeAttribute('aria-current');
      });
      this.dom.sections.forEach((sec) => {
        sec.classList.toggle('active', sec.id === targetId);
      });
      if (targetId === 'tab-workbench') this.renderAll();
      if (targetId === 'tab-deconv') this.updateDeconvolutionLab();
    }

    switchView(viewName) {
      this.activeView = viewName;
      this.dom.viewLinks.forEach((l) => {
        l.classList.toggle('active', l.dataset.view === viewName);
      });
      if (this.dom.viewVisual) this.dom.viewVisual.hidden = (viewName !== 'visual');
      if (this.dom.viewText) this.dom.viewText.hidden = (viewName !== 'text');
      if (this.dom.viewJson) this.dom.viewJson.hidden = (viewName !== 'json');
      if (viewName === 'visual') this.renderPlots();
    }

    showFileError(msg) {
      if (!this.dom.fileErrorBox) return;
      if (!msg) {
        this.dom.fileErrorBox.textContent = '';
        this.dom.fileErrorBox.hidden = true;
      } else {
        this.dom.fileErrorBox.textContent = 'ERROR: ' + msg;
        this.dom.fileErrorBox.hidden = false;
      }
    }

    loadFromCsvText(text, filename) {
      this.showFileError('');
      const fallbackUnit = this.dom.fileUnitSelect ? this.dom.fileUnitSelect.value : 'deg';
      const parsed = BeamEngine.parseBeamText(text, fallbackUnit);
      if (!parsed.ok) {
        this.showFileError(parsed.error);
        return;
      }

      this.sourceKind = 'file';
      this.dataDimension = parsed.kind;
      this.uploadedData = parsed;
      this.state.name = filename;
      this.state.filename = filename;
      this.state.unit = parsed.unit;
      this.state.diameterM = null;
      this.state.frequencyHz = null;
      this.state.wavelengthM = null;
      this.state.nominalSllDb = null;

      if (this.dom.fileUnitSelect) this.dom.fileUnitSelect.value = parsed.unit;
      if (this.dom.checkAiry) {
        this.dom.checkAiry.checked = false;
        this.dom.checkAiry.disabled = true;
        this.showAiry = false;
      }
      this.setReferenceControlsEnabled(false);
      this.highlightActiveExample(null);
      this.recomputeAndRender();
    }

    loadPreset(presetId) {
      const preset = window.BeamCatalog.find((p) => p.id === presetId);
      if (!preset) return;

      this.showFileError('');
      this.sourceKind = 'reference';
      this.dataDimension = '2d';
      this.uploadedData = null;
      this.currentPresetId = preset.id;

      this.state.name = preset.name;
      this.state.filename = null;
      this.state.diameterM = preset.diameterM;
      this.state.frequencyHz = preset.frequencyHz;
      this.state.wavelengthM = preset.wavelengthM;
      this.state.unit = preset.unit;
      this.state.nominalMajorFwhm = preset.nominalMajorFwhm;
      this.state.nominalMinorFwhm = preset.nominalMinorFwhm;
      this.state.paDeg = preset.paDeg;
      this.state.pointingOffset = { x: preset.pointingOffset.x, y: preset.pointingOffset.y };
      this.state.noiseSigma = preset.noiseSigma;
      this.state.baseline = preset.baseline;
      this.state.nominalSllDb = preset.nominalSllDb;

      if (this.dom.fileUnitSelect) this.dom.fileUnitSelect.value = preset.unit;
      if (this.dom.checkAiry) {
        this.dom.checkAiry.disabled = false;
        this.dom.checkAiry.checked = true;
        this.showAiry = true;
      }

      this.setReferenceControlsEnabled(true);
      this.configureReferenceSliders(preset);
      this.syncSliderLabels();
      this.highlightActiveExample(preset.id);
      this.recomputeAndRender();
    }

    setReferenceControlsEnabled(enabled) {
      if (this.dom.refFieldset) this.dom.refFieldset.disabled = !enabled;
      if (this.dom.refDisabledNote) this.dom.refDisabledNote.hidden = enabled;
    }

    highlightActiveExample(presetId) {
      if (!this.dom.examplesList) return;
      this.dom.examplesList.querySelectorAll('a').forEach((a) => {
        a.classList.toggle('active-example', presetId !== null && a.dataset.presetId === presetId);
      });
    }

    configureReferenceSliders(preset) {
      const maj = preset.nominalMajorFwhm;
      const step = Math.max(0.01, Number((maj * 0.01).toFixed(3)));
      if (this.dom.sliderMaj) {
        this.dom.sliderMaj.min = Math.max(0.1, Number((maj * 0.2).toFixed(2)));
        this.dom.sliderMaj.max = Number((maj * 2.5).toFixed(2));
        this.dom.sliderMaj.step = step;
        this.dom.sliderMaj.value = preset.nominalMajorFwhm;
      }
      if (this.dom.sliderMin) {
        this.dom.sliderMin.min = Math.max(0.1, Number((maj * 0.2).toFixed(2)));
        this.dom.sliderMin.max = Number((maj * 2.5).toFixed(2));
        this.dom.sliderMin.step = step;
        this.dom.sliderMin.value = preset.nominalMinorFwhm;
      }
      if (this.dom.sliderPa) this.dom.sliderPa.value = preset.paDeg;
      const sqSpan = Number((maj * 0.4).toFixed(2));
      const sqStep = Math.max(0.01, Number((sqSpan * 0.02).toFixed(3)));
      if (this.dom.sliderSquintX) {
        this.dom.sliderSquintX.min = -sqSpan;
        this.dom.sliderSquintX.max = sqSpan;
        this.dom.sliderSquintX.step = sqStep;
        this.dom.sliderSquintX.value = preset.pointingOffset.x;
      }
      if (this.dom.sliderSquintY) {
        this.dom.sliderSquintY.min = -sqSpan;
        this.dom.sliderSquintY.max = sqSpan;
        this.dom.sliderSquintY.step = sqStep;
        this.dom.sliderSquintY.value = preset.pointingOffset.y;
      }
      if (this.dom.sliderNoise) this.dom.sliderNoise.value = preset.noiseSigma;
      if (this.dom.sliderDiameter) {
        this.dom.sliderDiameter.min = preset.diameterM < 5 ? 0.2 : 1;
        this.dom.sliderDiameter.max = Math.max(350, Math.ceil(preset.diameterM * 1.5));
        this.dom.sliderDiameter.step = preset.diameterM < 5 ? 0.05 : 1;
        this.dom.sliderDiameter.value = preset.diameterM;
      }
    }

    syncSliderLabels() {
      const s = this.state;
      if (this.dom.valMaj) this.dom.valMaj.textContent = `${s.nominalMajorFwhm.toFixed(2)} ${s.unit}`;
      if (this.dom.valMin) this.dom.valMin.textContent = `${s.nominalMinorFwhm.toFixed(2)} ${s.unit}`;
      if (this.dom.valPa) this.dom.valPa.textContent = `${s.paDeg.toFixed(1)}°`;
      if (this.dom.valSquintX) this.dom.valSquintX.textContent = `${s.pointingOffset.x >= 0 ? '+' : ''}${s.pointingOffset.x.toFixed(2)} ${s.unit}`;
      if (this.dom.valSquintY) this.dom.valSquintY.textContent = `${s.pointingOffset.y >= 0 ? '+' : ''}${s.pointingOffset.y.toFixed(2)} ${s.unit}`;
      if (this.dom.valNoise) this.dom.valNoise.textContent = s.noiseSigma.toFixed(3);
      if (this.dom.valDiameter) this.dom.valDiameter.textContent = s.diameterM ? `${s.diameterM.toFixed(2)} m` : 'UNKNOWN';
    }

    recomputeAndRender() {
      if (this.sourceKind === 'file' && this.uploadedData) {
        this.computeFromUploadedFile();
      } else {
        this.computeFromReferenceModel();
      }
      this.renderAll();
    }

    computeFromReferenceModel() {
      const s = this.state;
      const rng = BeamEngine.createRng(this.noiseSeed);
      const numPts = 161;
      const span = s.nominalMajorFwhm * 3.0;
      const xArr = new Float64Array(numPts);
      const yRaw = new Float64Array(numPts);
      const airyArr = new Float64Array(numPts);
      const dx = (2.0 * span) / (numPts - 1);

      for (let i = 0; i < numPts; i++) {
        const xv = -span + i * dx;
        xArr[i] = xv;
        const gPower = BeamEngine.gaussian1D(xv, 1.0, s.pointingOffset.x, s.nominalMajorFwhm, s.baseline);
        const noisyP = Math.max(1e-5, gPower + BeamEngine.gaussianNoise(rng) * s.noiseSigma);
        yRaw[i] = this.responseType === 'electric_field' ? Math.sqrt(noisyP) : noisyP;

        const thetaRad = BeamEngine.unitToRad(xv - s.pointingOffset.x, s.unit);
        airyArr[i] = BeamEngine.airyDiskPower(thetaRad, 1.0, s.diameterM, s.wavelengthM);
      }

      const yPower = BeamEngine.toLinearPower(yRaw, this.responseType);
      const fit1D = BeamEngine.fitGaussian1D(xArr, yPower);
      const fitCurve = new Float64Array(numPts);
      if (fit1D) {
        for (let i = 0; i < numPts; i++) {
          fitCurve[i] = BeamEngine.gaussian1D(xArr[i], fit1D.amplitude, fit1D.center, fit1D.fwhm, fit1D.baseline);
        }
      }

      const sidelobe = fit1D
        ? BeamEngine.measureSidelobes(xArr, yPower, fit1D.center, fit1D.fwhm, fit1D.baseline, fit1D.robustNoiseSigma, fit1D.amplitude)
        : { hasSidelobe: false, state: 'NOT_DETECTED', sllDb: null, lobeX: null };

      this.cutData = {
        x: xArr,
        yRaw: yRaw,
        yPower: yPower,
        fitCurve: fitCurve,
        airyCurve: airyArr,
        fit: fit1D,
        sidelobe: sidelobe
      };

      // Generate 2D reference grid (49x49)
      const N = 49;
      const span2D = s.nominalMajorFwhm * 2.2;
      const Z = new Float64Array(N * N);
      const xFlat = new Float64Array(N * N);
      const yFlat = new Float64Array(N * N);
      const step2D = (2.0 * span2D) / (N - 1);

      for (let j = 0; j < N; j++) {
        const yv = -span2D + j * step2D;
        for (let i = 0; i < N; i++) {
          const xv = -span2D + i * step2D;
          const idx = j * N + i;
          xFlat[idx] = xv;
          yFlat[idx] = yv;
          const pVal = BeamEngine.ellipticalGaussian2D(
            xv, yv, 1.0,
            s.pointingOffset.x, s.pointingOffset.y,
            s.nominalMajorFwhm, s.nominalMinorFwhm,
            s.paDeg, s.baseline
          );
          Z[idx] = Math.max(1e-5, pVal + BeamEngine.gaussianNoise(rng) * s.noiseSigma);
        }
      }

      const maj = s.nominalMajorFwhm;
      const min = s.nominalMinorFwhm;
      const paDegenerate = BeamEngine.checkPaDegeneracy(maj, min, 0, 0);
      const completeness = BeamEngine.checkMapCompleteness(xFlat, yFlat, s.pointingOffset.x, s.pointingOffset.y, maj, min);
      const majRad = BeamEngine.unitToRad(maj, s.unit);
      const minRad = BeamEngine.unitToRad(min, s.unit);
      const omegaG = BeamEngine.gaussianSolidAngle(majRad, minRad);
      const omegaMapped = BeamEngine.calculateMappedSolidAngle(xFlat, yFlat, Z, s.unit, true);
      const dir = completeness.state === 'EVALUABLE' ? BeamEngine.directivity(omegaG) : null;
      const contourFloorDb = BeamEngine.estimateContourFloorDb(1.0 + s.baseline, s.baseline, s.noiseSigma);

      this.mapData = {
        N: N,
        Z: Z,
        xRange: [-span2D, span2D],
        yRange: [-span2D, span2D],
        cx: s.pointingOffset.x,
        cy: s.pointingOffset.y,
        majFwhm: maj,
        minFwhm: min,
        paDeg: paDegenerate ? null : s.paDeg,
        paDegRaw: s.paDeg,
        paDegenerate: paDegenerate,
        contourFloorDb: contourFloorDb,
        displayInterpolated: false
      };

      this.analysis = {
        mode: 'MODELO DE REFERENCIA (2D + corte 1D)',
        sampleCount: numPts,
        mapSampleCount: N * N,
        skippedRows: 0,
        unit: s.unit,
        responseType: this.responseType,
        peakLocationX: fit1D ? fit1D.peakLocation : s.pointingOffset.x,
        peakLocationY: s.pointingOffset.y,
        centerX: fit1D ? fit1D.center : s.pointingOffset.x,
        centerY: s.pointingOffset.y,
        centroidX: fit1D ? fit1D.centroid : s.pointingOffset.x,
        majorFwhm: fit1D ? fit1D.fwhm : maj,
        minorFwhm: min,
        axisRatio: (fit1D ? fit1D.fwhm : maj) / Math.max(min, 1e-6),
        paDeg: paDegenerate ? null : s.paDeg,
        paDegenerate: paDegenerate,
        squintMag: Math.hypot(fit1D ? fit1D.center : s.pointingOffset.x, s.pointingOffset.y),
        sidelobe: sidelobe,
        nominalSllDb: s.nominalSllDb,
        completeness: completeness,
        gaussianSolidAngleSr: omegaG,
        mappedSolidAngleSr: omegaMapped,
        idealDirectivityDbi: dir ? dir.dBi : null,
        rSquared: fit1D ? fit1D.rSquared : null,
        rmsResidual: fit1D ? fit1D.rmsResidual : null,
        baseline: fit1D ? fit1D.baseline : s.baseline,
        displayInterpolated: false
      };
    }

    computeFromUploadedFile() {
      const up = this.uploadedData;
      const unit = up.unit;

      if (up.kind === '1d') {
        const yPower = BeamEngine.toLinearPower(up.rawResponse, this.responseType);
        const fit1D = BeamEngine.fitGaussian1D(up.x, yPower);
        const fitCurve = new Float64Array(up.x.length);
        if (fit1D) {
          for (let i = 0; i < up.x.length; i++) {
            fitCurve[i] = BeamEngine.gaussian1D(up.x[i], fit1D.amplitude, fit1D.center, fit1D.fwhm, fit1D.baseline);
          }
        }
        const sidelobe = fit1D
          ? BeamEngine.measureSidelobes(up.x, yPower, fit1D.center, fit1D.fwhm, fit1D.baseline, fit1D.robustNoiseSigma, fit1D.amplitude)
          : { hasSidelobe: false, state: 'NOT_DETECTED', sllDb: null, lobeX: null };
        const completeness = fit1D
          ? BeamEngine.checkCutCompleteness(up.x, fit1D.center, fit1D.fwhm)
          : { state: 'NOT_EVALUABLE', maxR: 0, message: 'No fue posible ajustar una gaussiana 1D.' };

        this.cutData = {
          x: up.x,
          yRaw: up.rawResponse,
          yPower: yPower,
          fitCurve: fitCurve,
          airyCurve: null,
          fit: fit1D,
          sidelobe: sidelobe
        };
        this.mapData = null;

        this.analysis = {
          mode: 'ARCHIVO 1D (BeamCut)',
          sampleCount: up.count,
          mapSampleCount: 0,
          skippedRows: up.skipped,
          unit: unit,
          responseType: this.responseType,
          peakLocationX: fit1D ? fit1D.peakLocation : null,
          peakLocationY: null,
          centerX: fit1D ? fit1D.center : null,
          centerY: null,
          centroidX: fit1D ? fit1D.centroid : null,
          majorFwhm: fit1D ? fit1D.fwhm : null,
          minorFwhm: null,
          axisRatio: null,
          paDeg: null,
          paDegenerate: false,
          squintMag: fit1D ? Math.abs(fit1D.center) : null,
          sidelobe: sidelobe,
          nominalSllDb: null,
          completeness: completeness,
          gaussianSolidAngleSr: null,
          mappedSolidAngleSr: null,
          idealDirectivityDbi: null,
          rSquared: fit1D ? fit1D.rSquared : null,
          rmsResidual: fit1D ? fit1D.rmsResidual : null,
          baseline: fit1D ? fit1D.baseline : null,
          displayInterpolated: false
        };
      } else {
        // 2D CSV map: FIT ON RAW SAMPLES FIRST (never grid before fitting)
        const zPower = BeamEngine.toLinearPower(up.rawResponse, this.responseType);
        const fit2D = BeamEngine.fitEllipticalGaussian2D(up.x, up.y, zPower);

        // Extract 1D slice through fitted y0 (or peak y) for 1D inspection
        const sliceTargetY = fit2D ? fit2D.centerY : 0.0;
        const sliceRaw = BeamEngine.extractHorizontalSlice(up.x, up.y, up.rawResponse, sliceTargetY);
        const slicePower = BeamEngine.toLinearPower(sliceRaw.y, this.responseType);
        const fit1D = BeamEngine.fitGaussian1D(sliceRaw.x, slicePower);
        const fitCurve = new Float64Array(sliceRaw.x.length);
        if (fit1D) {
          for (let i = 0; i < sliceRaw.x.length; i++) {
            fitCurve[i] = BeamEngine.gaussian1D(sliceRaw.x[i], fit1D.amplitude, fit1D.center, fit1D.fwhm, fit1D.baseline);
          }
        }
        const sidelobe = fit1D
          ? BeamEngine.measureSidelobes(sliceRaw.x, slicePower, fit1D.center, fit1D.fwhm, fit1D.baseline, fit1D.robustNoiseSigma, fit1D.amplitude)
          : { hasSidelobe: false, state: 'NOT_DETECTED', sllDb: null, lobeX: null };

        this.cutData = {
          x: sliceRaw.x,
          yRaw: sliceRaw.y,
          yPower: slicePower,
          fitCurve: fitCurve,
          airyCurve: null,
          fit: fit1D,
          sidelobe: sidelobe,
          sliceY: sliceRaw.sliceY
        };

        // Display grid (marked explicitly if scattered / interpolated)
        const gridRes = BeamEngine.grid2DForDisplay(up.x, up.y, zPower, 64);
        const completeness = fit2D
          ? BeamEngine.checkMapCompleteness(up.x, up.y, fit2D.centerX, fit2D.centerY, fit2D.majorFwhm, fit2D.minorFwhm)
          : { state: 'NOT_EVALUABLE', maxR: 0, message: 'No fue posible ajustar gaussiana elíptica 2D.' };
        const majRad = fit2D ? BeamEngine.unitToRad(fit2D.majorFwhm, unit) : 0;
        const minRad = fit2D ? BeamEngine.unitToRad(fit2D.minorFwhm, unit) : 0;
        const omegaG = fit2D ? BeamEngine.gaussianSolidAngle(majRad, minRad) : null;
        const omegaMapped = BeamEngine.calculateMappedSolidAngle(up.x, up.y, zPower, unit, up.isRegularGrid);
        const dir = (omegaG && completeness.state === 'EVALUABLE') ? BeamEngine.directivity(omegaG) : null;
        const contourFloorDb = fit2D
          ? BeamEngine.estimateContourFloorDb(fit2D.peakValue, fit2D.baseline, fit2D.rmsResidual)
          : -20.0;

        this.mapData = {
          N: gridRes.N,
          Z: gridRes.Z,
          xRange: gridRes.xRange,
          yRange: gridRes.yRange,
          cx: fit2D ? fit2D.centerX : 0.0,
          cy: fit2D ? fit2D.centerY : 0.0,
          majFwhm: fit2D ? fit2D.majorFwhm : null,
          minFwhm: fit2D ? fit2D.minorFwhm : null,
          paDeg: fit2D ? fit2D.paDeg : null,
          paDegRaw: fit2D ? fit2D.paDegRaw : 0.0,
          paDegenerate: fit2D ? fit2D.paDegenerate : true,
          contourFloorDb: contourFloorDb,
          displayInterpolated: !up.isRegularGrid
        };

        this.analysis = {
          mode: up.isRegularGrid ? 'ARCHIVO 2D (grilla regular)' : 'ARCHIVO 2D (muestras dispersas; ajuste sobre muestras crudas)',
          sampleCount: sliceRaw.x.length,
          mapSampleCount: up.count,
          skippedRows: up.skipped,
          unit: unit,
          responseType: this.responseType,
          peakLocationX: fit2D ? fit2D.peakX : null,
          peakLocationY: fit2D ? fit2D.peakY : null,
          centerX: fit2D ? fit2D.centerX : null,
          centerY: fit2D ? fit2D.centerY : null,
          centroidX: fit1D ? fit1D.centroid : null,
          majorFwhm: fit2D ? fit2D.majorFwhm : null,
          minorFwhm: fit2D ? fit2D.minorFwhm : null,
          axisRatio: fit2D ? fit2D.axisRatio : null,
          paDeg: fit2D ? fit2D.paDeg : null,
          paDegenerate: fit2D ? fit2D.paDegenerate : false,
          squintMag: fit2D ? Math.hypot(fit2D.centerX, fit2D.centerY) : null,
          sidelobe: sidelobe,
          nominalSllDb: null,
          completeness: completeness,
          gaussianSolidAngleSr: omegaG,
          mappedSolidAngleSr: omegaMapped,
          idealDirectivityDbi: dir ? dir.dBi : null,
          rSquared: fit2D ? fit2D.rSquared : null,
          rmsResidual: fit2D ? fit2D.rmsResidual : null,
          baseline: fit2D ? fit2D.baseline : null,
          displayInterpolated: !up.isRegularGrid
        };
      }
    }

    renderAll() {
      this.renderStatusStrip();
      this.renderMetricsTable();
      this.renderPlainText();
      this.renderJsonOutput();
      if (this.activeView === 'visual') {
        this.renderPlots();
      }
    }

    renderStatusStrip() {
      if (!this.dom.statusStrip || !this.analysis) return;
      const a = this.analysis;
      const comp = a.completeness;
      let prefix = 'OK:';
      let cls = 'status-ok-text';
      if (comp.state === 'NOT_EVALUABLE') {
        prefix = 'NOT_EVALUABLE:';
        cls = 'status-err-text';
      } else if (comp.state === 'EVALUABLE_WITH_LIMITATIONS') {
        prefix = 'WARN:';
        cls = 'status-warn-text';
      }

      const scaleLabel = this.displayScale === 'db'
        ? 'dB RELATIVO AL PICO'
        : (this.displayScale === 'normalized' ? 'NORMALIZADO (P / P_max)' : 'RAW (sin normalizar)');
      const respLabel = this.responseType === 'electric_field' ? 'ELECTRIC_FIELD (20 log10)' : 'POWER (10 log10)';

      this.dom.statusStrip.innerHTML =
        `<span class="${cls}">${prefix}</span> ` +
        `<strong>${this.esc(this.state.name)}</strong> — ` +
        `<span class="mono">${this.esc(a.mode)}</span> | ` +
        `Respuesta: <span class="mono">${respLabel}</span> | ` +
        `Escala: <span class="mono">${scaleLabel}</span>` +
        `<br><span class="muted">${this.esc(comp.message)}` +
        (a.skippedRows > 0 ? ` (Se omitieron ${a.skippedRows} filas no numéricas o incompletas.)` : '') +
        `</span>`;
    }

    renderMetricsTable() {
      if (!this.dom.metricsTbody || !this.analysis) return;
      const a = this.analysis;
      const u = a.unit;
      const fmtSigned = (v) => (v >= 0 ? '+' : '') + v.toFixed(3);

      const rows = [];

      // 1. Center definitions (never report "center" without definition)
      const peakStr = a.peakLocationX === null
        ? 'UNKNOWN'
        : (a.peakLocationY !== null
          ? `(${fmtSigned(a.peakLocationX)}, ${fmtSigned(a.peakLocationY)}) ${u}`
          : `${fmtSigned(a.peakLocationX)} ${u}`);
      rows.push(['Centro (pico muestreado)', peakStr, 'Muestra discreta de amplitud máxima']);

      const fitCenterStr = a.centerX === null
        ? 'UNKNOWN'
        : (a.centerY !== null
          ? `(${fmtSigned(a.centerX)}, ${fmtSigned(a.centerY)}) ${u}`
          : `${fmtSigned(a.centerX)} ${u}`);
      rows.push(['Centro (ajuste gaussiano)', fitCenterStr, 'Máximo del ajuste por mínimos cuadrados']);

      const squintStr = a.squintMag === null ? 'UNKNOWN' : `${a.squintMag.toFixed(3)} ${u}`;
      rows.push(['Desvío de boresight (0, 0)', squintStr, 'Distancia angular desde origen nominal']);

      // 2. HPBW / FWHM
      const majStr = a.majorFwhm === null ? 'UNKNOWN' : `${a.majorFwhm.toFixed(3)} ${u}`;
      rows.push([this.dataDimension === '2d' ? 'HPBW / FWHM eje mayor (-3.01 dB)' : 'HPBW / FWHM corte 1D (-3.01 dB)', majStr, 'Ancho a mitad de potencia (P = 0.5 · P_max)']);

      if (this.dataDimension === '2d') {
        rows.push(['HPBW / FWHM eje menor (-3.01 dB)', a.minorFwhm !== null ? `${a.minorFwhm.toFixed(3)} ${u}` : 'UNKNOWN', 'Eje ortogonal al eje mayor']);
        const ratioStr = a.axisRatio !== null
          ? `${a.axisRatio.toFixed(3)} (${((1.0 - 1.0 / a.axisRatio) * 100).toFixed(1)}%)`
          : 'UNKNOWN';
        rows.push(['Relación axial (θ_maj / θ_min)', ratioStr, 'Elipticidad = 1 − (θ_min / θ_maj)']);
        const paStr = a.paDegenerate
          ? 'UNDEFINED (límite circular)'
          : (a.paDeg !== null ? `${a.paDeg.toFixed(1)}°` : 'UNKNOWN');
        rows.push(['Ángulo de posición (PA)', paStr, 'CCW desde +X; indefinido si |θ_maj − θ_min| ≤ 2%']);
      } else {
        rows.push(['HPBW menor / Relación axial / PA', 'UNKNOWN (solo corte 1D)', 'Un corte 1D no determina elipticidad ni PA']);
      }

      // 3. Sidelobe
      let sllStr, sllNote;
      if (a.sidelobe && a.sidelobe.hasSidelobe) {
        sllStr = `${a.sidelobe.sllDb.toFixed(1)} dB en ${fmtSigned(a.sidelobe.lobeX)} ${u}`;
        sllNote = 'Medido sobre el corte 1D (> 4σ sobre baseline)';
      } else {
        sllStr = 'NOT_DETECTED';
        sllNote = (a.sidelobe && a.sidelobe.reason) ? a.sidelobe.reason : 'Sin lóbulo lateral por encima del ruido';
        if (a.nominalSllDb !== null) {
          sllNote += ` (ref. bibliográfica del instrumento: ${a.nominalSllDb.toFixed(1)} dB)`;
        }
      }
      rows.push(['Primer lóbulo lateral medido (SLL)', sllStr, sllNote]);

      // 4. Solid angle & Directivity
      if (this.dataDimension === '2d') {
        rows.push([
          'Ángulo sólido gaussiano (Ω_G)',
          a.gaussianSolidAngleSr ? `${a.gaussianSolidAngleSr.toExponential(4)} sr` : 'UNKNOWN',
          'Aproximación analítica (π / 4 ln 2) · θ_maj · θ_min'
        ]);
        rows.push([
          'Ángulo sólido mapeado (Ω_map)',
          a.mappedSolidAngleSr ? `${a.mappedSolidAngleSr.toExponential(4)} sr` : 'UNKNOWN (grilla irregular)',
          'Integración numérica en el área cubierta por el mapa'
        ]);
        rows.push([
          'Directividad ideal de lóbulo principal (4π / Ω_G)',
          a.idealDirectivityDbi !== null ? `${a.idealDirectivityDbi.toFixed(2)} dBi` : 'NOT_EVALUABLE',
          a.idealDirectivityDbi !== null ? 'Cota superior gaussiana (ignora spillover y lóbulos)' : 'Requiere cobertura 2D ≥ 1.5 FWHM'
        ]);
      } else {
        rows.push(['Ángulo sólido (Ω_A) y Directividad', 'UNKNOWN (solo corte 1D)', 'Requiere mapa 2D con cobertura ≥ 1.5 FWHM']);
      }

      // 5. Fit diagnostics
      rows.push([
        'Bondad de ajuste (R² / RMS)',
        a.rSquared !== null ? `R²=${a.rSquared.toFixed(4)}, RMS=${a.rmsResidual.toPrecision(3)}` : 'UNKNOWN',
        `Cobertura: ${a.completeness.maxR.toFixed(2)} FWHM (${a.completeness.state})`
      ]);
      rows.push([
        'Baseline estimado (B)',
        a.baseline !== null ? `${a.baseline.toPrecision(4)}` : 'UNKNOWN',
        'Nivel de fondo fuera del lóbulo principal (potencia lineal)'
      ]);

      this.dom.metricsTbody.innerHTML = rows.map((r) =>
        `<tr><td>${this.esc(r[0])}</td><td class="num">${this.esc(r[1])}</td><td class="muted">${this.esc(r[2])}</td></tr>`
      ).join('');
    }

    renderPlots() {
      if (this.cutData && this.dom.cutPlot) {
        BeamPlotter.render1DCut(this.dom.cutPlot, this.cutData, {
          scale: this.displayScale,
          responseType: this.responseType,
          showAiry: this.showAiry && this.sourceKind === 'reference',
          showFit: this.showFit,
          unit: this.state.unit,
          theme: this.resolvedTheme
        });
        if (this.dom.cutCaption) {
          let cap = `Corte 1D (${this.cutData.x.length} muestras, unidad: ${this.state.unit}).`;
          if (this.cutData.sliceY !== undefined) {
            cap = `Corte horizontal extraído en ΔY ≈ ${this.cutData.sliceY.toFixed(3)} ${this.state.unit} (${this.cutData.x.length} muestras).`;
          }
          if (this.sourceKind === 'reference' && this.showAiry && this.state.diameterM && this.state.wavelengthM) {
            const airyHpbwRad = BeamEngine.theoreticalHpbwRad(this.state.diameterM, this.state.wavelengthM, 1.029);
            const airyDeg = airyHpbwRad * (180.0 / Math.PI);
            const mult = BeamEngine.UNIT_TO_DEG[this.state.unit] || 1.0;
            const airyInUnit = airyDeg / mult;
            cap += ` Curva Airy punteada: apertura circular uniforme D=${this.state.diameterM} m, λ=${(this.state.wavelengthM * 100).toFixed(2)} cm (HPBW uniforme = ${airyInUnit.toFixed(2)} ${this.state.unit}).`;
          }
          this.dom.cutCaption.textContent = cap;
        }
      }

      if (this.cutData && this.cutData.fit && this.dom.residualsPlot) {
        BeamPlotter.renderResiduals(
          this.dom.residualsPlot,
          this.cutData.x,
          this.cutData.fit.residuals,
          this.cutData.fit.rmsResidual,
          { theme: this.resolvedTheme }
        );
      }

      if (this.mapData && this.dom.canvas2d) {
        if (this.dom.mapSection) this.dom.mapSection.hidden = false;
        if (this.dom.mapUnavailableNote) this.dom.mapUnavailableNote.hidden = true;
        const mapInfo = BeamPlotter.render2DMap(this.dom.canvas2d, this.mapData, {
          unit: this.state.unit,
          scale: this.displayScale === 'raw' ? 'normalized' : this.displayScale,
          colormap: this.colormap,
          theme: this.resolvedTheme
        });
        if (this.dom.mapCaption) {
          const cntText = mapInfo.drawnContours.length > 0
            ? `Isocontornos trazados sobre piso estimado (${mapInfo.contourFloorDb.toFixed(1)} dB): ${mapInfo.drawnContours.join(', ')}.`
            : `Sin contornos por encima del piso estimado (${mapInfo.contourFloorDb.toFixed(1)} dB).`;
          const interpText = this.mapData.displayInterpolated
            ? ' [DISPLAY INTERPOLATED: muestras dispersas interpoladas solo para visualización; el ajuste 2D se calculó sobre las muestras originales.]'
            : '';
          this.dom.mapCaption.textContent = cntText + ' Cruz roja (+): centro del ajuste. Ejes punteados: boresight (0, 0).' + interpText;
        }
      } else {
        if (this.dom.mapSection) this.dom.mapSection.hidden = true;
        if (this.dom.mapUnavailableNote) this.dom.mapUnavailableNote.hidden = false;
      }
    }

    buildPlainTextReport() {
      const a = this.analysis;
      if (!a) return '';
      const u = a.unit;
      const lines = [
        'BEAMPLOT REPORT (v2.0.0)',
        '========================================================================',
        `Dataset             : ${this.state.name}`,
        `Source mode         : ${a.mode}`,
        `Response type       : ${a.responseType}`,
        `Display scale       : ${this.displayScale}`,
        `Angular unit        : ${u}`,
        `Completeness state  : ${a.completeness.state} (${a.completeness.maxR.toFixed(2)} FWHM)`,
        `Completeness note   : ${a.completeness.message}`,
        '------------------------------------------------------------------------',
        `Peak location       : ${a.peakLocationX !== null ? (a.peakLocationY !== null ? `(${a.peakLocationX.toFixed(4)}, ${a.peakLocationY.toFixed(4)}) ${u}` : `${a.peakLocationX.toFixed(4)} ${u}`) : 'UNKNOWN'}`,
        `Gaussian fit center : ${a.centerX !== null ? (a.centerY !== null ? `(${a.centerX.toFixed(4)}, ${a.centerY.toFixed(4)}) ${u}` : `${a.centerX.toFixed(4)} ${u}`) : 'UNKNOWN'}`,
        `Boresight squint    : ${a.squintMag !== null ? `${a.squintMag.toFixed(4)} ${u}` : 'UNKNOWN'}`,
        `Major / 1D FWHM     : ${a.majorFwhm !== null ? `${a.majorFwhm.toFixed(4)} ${u}` : 'UNKNOWN'}`,
        `Minor FWHM          : ${a.minorFwhm !== null ? `${a.minorFwhm.toFixed(4)} ${u}` : 'UNKNOWN'}`,
        `Axis ratio          : ${a.axisRatio !== null ? a.axisRatio.toFixed(4) : 'UNKNOWN'}`,
        `Position angle (PA) : ${a.paDegenerate ? 'UNDEFINED (circular limit)' : (a.paDeg !== null ? `${a.paDeg.toFixed(2)} deg` : 'UNKNOWN')}`,
        `Measured first SLL  : ${(a.sidelobe && a.sidelobe.hasSidelobe) ? `${a.sidelobe.sllDb.toFixed(2)} dB at ${a.sidelobe.lobeX.toFixed(3)} ${u}` : 'NOT_DETECTED'}`,
        `Gaussian Omega_G    : ${a.gaussianSolidAngleSr ? `${a.gaussianSolidAngleSr.toExponential(5)} sr` : 'UNKNOWN'}`,
        `Mapped Omega_map    : ${a.mappedSolidAngleSr ? `${a.mappedSolidAngleSr.toExponential(5)} sr` : 'UNKNOWN'}`,
        `Ideal D0 (4pi/Om_G) : ${a.idealDirectivityDbi !== null ? `${a.idealDirectivityDbi.toFixed(2)} dBi (Gaussian upper bound)` : 'NOT_EVALUABLE'}`,
        `Fit R^2 / RMS / Bg  : ${a.rSquared !== null ? `${a.rSquared.toFixed(5)} / ${a.rmsResidual.toPrecision(4)} / ${a.baseline.toPrecision(4)}` : 'UNKNOWN'}`,
        '========================================================================'
      ];
      return lines.join('\n');
    }

    renderPlainText() {
      if (this.dom.plainTextPre) {
        this.dom.plainTextPre.textContent = this.buildPlainTextReport();
      }
    }

    generatePassport() {
      const s = this.state;
      const a = this.analysis;
      return {
        schema: 'beamplot.passport.v2',
        date_analyzed: new Date().toISOString(),
        dataset_name: s.name,
        source_mode: this.sourceKind,
        dimension: this.dataDimension,
        response_type: this.responseType,
        angular_unit: s.unit,
        frequency_hz: s.frequencyHz,
        wavelength_m: s.wavelengthM,
        telescope_diameter_m: s.diameterM,
        completeness: a ? a.completeness : null,
        measurements: a ? {
          model_name: this.dataDimension === '2d' ? 'elliptical_gaussian_2d' : 'gaussian_1d',
          peak_location_x: a.peakLocationX,
          peak_location_y: a.peakLocationY,
          fit_center_x: a.centerX,
          fit_center_y: a.centerY,
          boresight_squint: a.squintMag,
          major_fwhm: a.majorFwhm,
          minor_fwhm: a.minorFwhm,
          axis_ratio: a.axisRatio,
          position_angle_deg: a.paDeg,
          position_angle_state: this.dataDimension === '1d' ? 'UNKNOWN' : (a.paDegenerate ? 'UNDEFINED_CIRCULAR_LIMIT' : 'EVALUABLE'),
          measured_first_sidelobe_db: (a.sidelobe && a.sidelobe.hasSidelobe) ? a.sidelobe.sllDb : null,
          sidelobe_state: a.sidelobe ? a.sidelobe.state : 'UNKNOWN',
          gaussian_solid_angle_sr: a.gaussianSolidAngleSr,
          mapped_solid_angle_sr: a.mappedSolidAngleSr,
          ideal_gaussian_directivity_dbi: a.idealDirectivityDbi,
          goodness_of_fit_r2: a.rSquared,
          rms_residual: a.rmsResidual,
          baseline: a.baseline,
          display_interpolated: a.displayInterpolated
        } : null,
        provenance: {
          software: 'BeamPlot',
          version: '2.0.0',
          engine: 'beam-engine.js',
          license: 'CC0-1.0'
        }
      };
    }

    renderJsonOutput() {
      if (this.dom.jsonPre) {
        this.dom.jsonPre.textContent = JSON.stringify(this.generatePassport(), null, 2);
      }
    }

    updateDeconvolutionLab() {
      const obs = this.state.obsFwhm;
      const src = this.state.srcFwhm;
      const unit = this.state.deconvUnit || 'arcmin';
      const res = BeamEngine.deconvolveGaussianSource(obs, src);

      if (this.dom.deconvStatusStrip) {
        if (res.valid) {
          this.dom.deconvStatusStrip.innerHTML =
            `<span class="status-ok-text">OK:</span> Desconvolución cuadrática evaluable bajo perfil gaussiano equivalente.`;
        } else {
          this.dom.deconvStatusStrip.innerHTML =
            `<span class="status-err-text">NOT_EVALUABLE:</span> ${this.esc(res.error)}`;
        }
      }

      if (this.dom.deconvTbody) {
        const rows = res.valid
          ? [
            ['FWHM observado (θ_obs)', `${obs.toFixed(3)} ${unit}`],
            ['Diámetro aparente de la fuente (θ_src)', `${src.toFixed(3)} ${unit}`],
            ['Haz intrínseco desconvolucionado (θ_beam)', `${res.beamFwhm.toFixed(3)} ${unit}`],
            ['Factor de ensanchamiento (θ_obs / θ_beam)', `${res.broadeningRatio.toFixed(3)}×`],
            ['Fracción de ensanchamiento atribuible a la fuente', `${res.sourceContributionPct.toFixed(1)}%`],
            ['Estado', 'EVALUABLE']
          ]
          : [
            ['FWHM observado (θ_obs)', isFinite(obs) ? `${obs.toFixed(3)} ${unit}` : 'UNKNOWN'],
            ['Diámetro aparente de la fuente (θ_src)', isFinite(src) ? `${src.toFixed(3)} ${unit}` : 'UNKNOWN'],
            ['Haz intrínseco desconvolucionado (θ_beam)', 'NOT_EVALUABLE'],
            ['Factor de ensanchamiento', 'NOT_EVALUABLE'],
            ['Estado', 'NOT_EVALUABLE']
          ];
        this.dom.deconvTbody.innerHTML = rows.map((r) =>
          `<tr><td>${this.esc(r[0])}</td><td class="num">${this.esc(r[1])}</td></tr>`
        ).join('');
      }

      if (this.dom.deconvDiagram) {
        BeamPlotter.renderDeconvolutionDiagram(this.dom.deconvDiagram, obs, src, res, unit, { theme: this.resolvedTheme });
      }
    }

    exportJsonPassport() {
      const slug = (this.sourceKind === 'file' ? 'custom' : this.currentPresetId);
      this.triggerDownload(JSON.stringify(this.generatePassport(), null, 2) + '\n', `beamplot_passport_${slug}.json`, 'application/json;charset=utf-8');
    }

    exportPlainTextReport() {
      const slug = (this.sourceKind === 'file' ? 'custom' : this.currentPresetId);
      this.triggerDownload(this.buildPlainTextReport() + '\n', `beamplot_report_${slug}.txt`, 'text/plain;charset=utf-8');
    }

    exportCutSvg() {
      if (!this.dom.cutPlot) return;
      const svgEl = this.dom.cutPlot.querySelector('svg');
      if (!svgEl) return;
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgEl);
      const slug = (this.sourceKind === 'file' ? 'custom' : this.currentPresetId);
      this.triggerDownload(svgStr, `beamplot_cut_${slug}.svg`, 'image/svg+xml;charset=utf-8');
    }

    triggerDownload(content, filename, mime) {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    esc(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const app = new BeamApp();
    app.init();
    window.beamApp = app;
  });
})(typeof window !== 'undefined' ? window : this);
