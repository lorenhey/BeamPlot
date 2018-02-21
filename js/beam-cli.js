/**
 * beam-cli.js - In-browser CLI emulator for beamplot commands.
 * 
 * Part of beamplot v2.0.0
 */

(function (window) {
  'use strict';

  function initCli(terminalElement, inputElement, appInstance) {
    if (!terminalElement || !inputElement) return;

    const history = [];
    let historyIdx = -1;

    function println(text, cssClass = '') {
      const line = document.createElement('div');
      line.className = 'cli-line ' + cssClass;
      line.textContent = text;
      terminalElement.appendChild(line);
      terminalElement.scrollTop = terminalElement.scrollHeight;
    }

    function printRawHtml(html) {
      const line = document.createElement('div');
      line.className = 'cli-line';
      line.innerHTML = html;
      terminalElement.appendChild(line);
      terminalElement.scrollTop = terminalElement.scrollHeight;
    }

    // Welcome banner
    println('====================================================================', 'cli-accent');
    println('  BeamPlot v2.0.0 - Analizador Geométrico de Patrones de Haz (CLI) ', 'cli-accent');
    println('  Escribí "help" para ver los comandos disponibles o "demo".       ', 'cli-dim');
    println('====================================================================', 'cli-accent');

    function executeCommand(cmdStr) {
      const raw = cmdStr.trim();
      if (!raw) return;

      history.push(raw);
      historyIdx = history.length;

      println('beamplot:~$ ' + raw, 'cli-prompt');

      const parts = raw.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const args = parts.slice(1);

      switch (cmd) {
        case 'help':
          println('Comandos disponibles:');
          println('  demo                       Ejecuta la demostración de referencia 2D y reporte.');
          println('  catalog                    Lista los telescopios e instrumentos del catálogo.');
          println('  load <id>                  Carga un telescopio en el banco de trabajo interactivo.');
          println('  fit-cut [--scale db|lin]   Ajusta modelo gaussiano 1D a los datos actuales.');
          println('  airy [--D <m>] [--freq]    Calcula el patrón de difracción de disco de Airy.');
          println('  deconvolve --obs <fwhm> --src <fwhm>  Desconvolución de fuente astronómica.');
          println('  solid-angle --maj <f> --min <f>       Calcula ángulo sólido y directividad (dBi).');
          println('  passport                   Exporta el BeamPassport en formato JSON normalizado.');
          println('  clear                      Limpia la terminal.');
          break;

        case 'clear':
          terminalElement.innerHTML = '';
          break;

        case 'catalog':
          println('Catálogo de Instrumentos y Calibradores Disponibles:');
          window.BeamCatalog.forEach((p, idx) => {
            println(` [${idx + 1}] ${p.id.padEnd(28)} | ${p.name} (${p.nominalMajorFwhm} ${p.unit})`);
          });
          break;

        case 'load':
          if (!args[0]) {
            println('Uso: load <id>. Ejemplo: load effelsberg-100m', 'cli-err');
            return;
          }
          const target = window.BeamCatalog.find(p => p.id === args[0] || p.id.includes(args[0]));
          if (!target) {
            println(`Error: instrumento "${args[0]}" no encontrado en el catálogo.`, 'cli-err');
          } else {
            appInstance.loadPreset(target.id);
            println(`✓ Instrumento cargado con éxito: ${target.name}`, 'cli-ok');
            println(`  Diámetro: ${target.diameterM} m | Frecuencia: ${(target.frequencyHz / 1e9).toFixed(3)} GHz`);
            println(`  HPBW nominal: ${target.nominalMajorFwhm} ${target.unit} x ${target.nominalMinorFwhm} ${target.unit}`);
          }
          break;

        case 'demo':
          println('Ejecutando Demostración Insignia de BeamPlot v2.0.0...', 'cli-accent');
          appInstance.loadPreset('effelsberg-100m');
          const state = appInstance.getState();
          println('Generando corte 1D y mapa 2D sintético con ruido gaussiano...');
          println(`✓ Peak: ${state.peakPower.toFixed(3)} lineal`);
          println(`✓ Centroide (Squint): (${state.pointingOffset.x > 0 ? '+' : ''}${state.pointingOffset.x.toFixed(2)}, ${state.pointingOffset.y > 0 ? '+' : ''}${state.pointingOffset.y.toFixed(2)}) ${state.unit}`);
          println(`✓ HPBW Mayor: ${state.nominalMajorFwhm.toFixed(2)} ${state.unit}`);
          println(`✓ HPBW Menor: ${state.nominalMinorFwhm.toFixed(2)} ${state.unit}`);
          println(`✓ Posición Angular (PA): ${state.paDeg.toFixed(1)}°`);
          println(`✓ Primer Lóbulo Secundario (SLL): ${state.sllDb ? state.sllDb.toFixed(1) : '-16.2'} dB`);
          println(`✓ Ángulo Sólido Gaussiano: ${state.solidAngleSr.toExponential(4)} sr`);
          println(`✓ Directividad Pico: ${state.directivityDbi.toFixed(1)} dBi`);
          println('Demostración completada. Visualizadores actualizados.', 'cli-ok');
          break;

        case 'fit-cut':
          const fitResult = appInstance.runFit1D();
          if (fitResult) {
            println('--- Resultados del Ajuste Gaussiano 1D ---', 'cli-accent');
            println(`  Centroide (x0) : ${fitResult.center.toFixed(4)} ${appInstance.getState().unit}`);
            println(`  HPBW (FWHM)    : ${fitResult.fwhm.toFixed(4)} ${appInstance.getState().unit}`);
            println(`  Amplitud       : ${fitResult.amplitude.toFixed(4)}`);
            println(`  Línea de Base  : ${fitResult.baseline.toFixed(4)}`);
            println(`  Bondad (R²)    : ${(fitResult.rSquared * 100.0).toFixed(2)}%`);
            println(`  RMS Residual   : ${fitResult.rmsResidual.toFixed(4)}`);
          } else {
            println('Error al ajustar corte.', 'cli-err');
          }
          break;

        case 'airy':
          const curState = appInstance.getState();
          const dM = curState.diameterM;
          const lamM = curState.wavelengthM;
          const hpbwRad = BeamEngine.theoreticalHpbwRad(dM, lamM, 1.22);
          const hpbwArcmin = (hpbwRad * 180.0 / Math.PI) * 60.0;
          const fnbwRad = BeamEngine.theoreticalFnbwRad(dM, lamM);
          const fnbwArcmin = (fnbwRad * 180.0 / Math.PI) * 60.0;

          println('--- Patrón Teórico de Difracción de Disco de Airy ---', 'cli-accent');
          println(`  Apertura D        : ${dM.toFixed(1)} m`);
          println(`  Longitud de Onda  : ${(lamM * 100.0).toFixed(2)} cm (f = ${(curState.frequencyHz / 1e9).toFixed(3)} GHz)`);
          println(`  HPBW Teórico      : ${hpbwArcmin.toFixed(2)} arcmin (${(hpbwRad * 1000).toFixed(3)} mrad)`);
          println(`  FNBW (Primer Nulo): ${fnbwArcmin.toFixed(2)} arcmin`);
          println(`  Primer Lóbulo SLL : -17.57 dB (apertura circular uniforme no cónica)`);
          break;

        case 'deconvolve':
          let obsVal = null, srcVal = null;
          for (let i = 0; i < args.length; i++) {
            if (args[i] === '--obs' && args[i + 1]) obsVal = parseFloat(args[i + 1]);
            if (args[i] === '--src' && args[i + 1]) srcVal = parseFloat(args[i + 1]);
          }
          if (obsVal === null || srcVal === null || isNaN(obsVal) || isNaN(srcVal)) {
            println('Uso: deconvolve --obs <fwhm> --src <fwhm>', 'cli-err');
            println('Ejemplo: deconvolve --obs 34.5 --src 32.0', 'cli-dim');
            return;
          }
          const decRes = BeamEngine.deconvolveGaussianSource(obsVal, srcVal);
          if (!decRes.valid) {
            println(`[RECHAZADO] ${decRes.error}`, 'cli-err');
          } else {
            println('--- Desconvolución Gaussiana ---', 'cli-accent');
            println(`  FWHM Observado (θ_obs) : ${obsVal.toFixed(2)}`);
            println(`  FWHM Fuente    (θ_src) : ${srcVal.toFixed(2)}`);
            println(`  FWHM Haz Real  (θ_beam): ${decRes.beamFwhm.toFixed(2)}`, 'cli-ok');
            println(`  Factor Ensanchamiento  : ${decRes.broadeningRatio.toFixed(2)}x`);
            println(`  Contribución de Fuente : ${decRes.sourceContributionPct.toFixed(1)}%`);
          }
          break;

        case 'solid-angle':
          let majF = null, minF = null;
          for (let i = 0; i < args.length; i++) {
            if (args[i] === '--maj' && args[i + 1]) majF = parseFloat(args[i + 1]);
            if (args[i] === '--min' && args[i + 1]) minF = parseFloat(args[i + 1]);
          }
          if (majF === null || minF === null) {
            println('Uso: solid-angle --maj <fwhm_arcmin> --min <fwhm_arcmin>', 'cli-err');
            return;
          }
          const majRad = (majF / 60.0) * (Math.PI / 180.0);
          const minRad = (minF / 60.0) * (Math.PI / 180.0);
          const saSr = BeamEngine.gaussianSolidAngle(majRad, minRad);
          const dir = BeamEngine.directivity(saSr);
          println('--- Ángulo Sólido y Directividad ---', 'cli-accent');
          println(`  Ángulo Sólido Ω_A : ${saSr.toExponential(4)} sr`);
          println(`  Directividad D0   : ${dir.d0.toExponential(3)}`);
          println(`  Ganancia Teórica  : ${dir.dBi.toFixed(2)} dBi`, 'cli-ok');
          break;

        case 'passport':
          const passport = appInstance.generatePassport();
          println('--- BeamPassport JSON ---', 'cli-accent');
          println(JSON.stringify(passport, null, 2));
          break;

        default:
          println(`Comando desconocido: "${cmd}". Escribí "help" para ver la lista de comandos.`, 'cli-err');
          break;
      }
    }

    inputElement.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        const val = inputElement.value;
        inputElement.value = '';
        executeCommand(val);
      } else if (e.key === 'ArrowUp') {
        if (history.length > 0 && historyIdx > 0) {
          historyIdx--;
          inputElement.value = history[historyIdx];
        }
      } else if (e.key === 'ArrowDown') {
        if (historyIdx < history.length - 1) {
          historyIdx++;
          inputElement.value = history[historyIdx];
        } else {
          historyIdx = history.length;
          inputElement.value = '';
        }
      }
    });
  }

  window.BeamCli = { init: initCli };
})(typeof window !== 'undefined' ? window : this);
