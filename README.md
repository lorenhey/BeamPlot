# BeamPlot

[![Deploy BeamPlot to GitHub Pages](https://github.com/lorenhey/BeamPlot/actions/workflows/deploy.yml/badge.svg)](https://github.com/lorenhey/BeamPlot/actions/workflows/deploy.yml)
[![Web App](https://img.shields.io/badge/web-GitHub%20Pages-004499.svg)](https://lorenhey.github.io/BeamPlot/)
[![Python Version](https://img.shields.io/badge/python-3.9%2B-333333.svg)](https://www.python.org/)
[![License: CC0-1.0](https://img.shields.io/badge/License-CC0%201.0-333333.svg)](https://creativecommons.org/publicdomain/zero/1.0/)

**BeamPlot** es una herramienta técnica para visualizar, medir, modelar y documentar patrones de radiación (*primary beam* / *single-dish power pattern*) de radiotelescopios de plato simple.

> *Dado un corte 1D (`offset, response`) o un mapa 2D (`x, y, response`), BeamPlot permite medir centro, HPBW/FWHM, elipticidad, ángulo de posición, cobertura del mapa, residuales y ángulo sólido sin asumir un haz ideal.*

Aplicación web estática: [https://lorenhey.github.io/BeamPlot/](https://lorenhey.github.io/BeamPlot/) (HTML, CSS y JavaScript puros, sin CDNs externos ni dependencias de backend).

---

## Alcance y criterios físicos

- **Primary beam vs. synthesized beam:** BeamPlot está orientado a patrones de antena *single-dish* y al *primary beam* de elementos individuales. No analiza *dirty beams* ni haces sintetizados interferométricos.
- **Potencia vs. campo eléctrico:** distingue explícitamente mediciones de potencia (`10 log10(P / P_max)`) de amplitud de campo eléctrico (`20 log10(|E| / |E|_max)`), preservando `-3.0103 dB` como nivel de media potencia (HPBW).
- **Datos crudos, normalizados y dB:** mantiene separados los modos `RAW`, `NORMALIZED (P / P_max)` y `dB relativo al pico`.
- **Honestidad geométrica:**
  - Un corte 1D informa `UNKNOWN` para relación axial, ángulo de posición (PA) y ángulo sólido.
  - En el límite circular (`|θ_maj - θ_min|` dentro de la tolerancia o incerteza), el ángulo de posición se reporta como `UNDEFINED (límite circular)`.
  - Los contornos 2D no se trazan por debajo del piso de ruido estimado.
  - Si un mapa 2D cubre menos de `1.0 FWHM` desde el centro se marca `NOT_EVALUABLE`; por debajo de `1.5 FWHM`, `EVALUABLE_WITH_LIMITATIONS`.
  - En desconvolución cuadrática de fuentes extendidas (`θ_beam = sqrt(θ_obs² - θ_src²)`), si `θ_obs <= θ_src` el resultado se reporta estrictamente como `NOT_EVALUABLE`.

---

## Fundamento matemático

1. **Apertura circular uniforme (disco de Airy):**
   - `P(θ) = P_0 * [2 * J_1(u) / u]^2`, con `u = (π * D / λ) * sin(θ)`.
   - Ancho a mitad de potencia (iluminación uniforme): `HPBW_uniforme ≈ 1.029 * (λ / D) rad`.
   - Primer nulo: `FNBW ≈ 2.44 * (λ / D) rad`; primer lóbulo lateral: `-17.57 dB`.
   - En reflectores parabólicos reales con ahusamiento de borde (*edge taper* típico de `-10` a `-12 dB`), el ancho suele desplazarse hacia `~1.15–1.25 * λ / D`, por lo que `1.22 λ/D` no se asume como constante universal.
2. **Modelo gaussiano elíptico 2D:**
   - `P(x, y) = A * exp(-0.5 * [(x'/σ_maj)^2 + (y'/σ_min)^2]) + B`, con `FWHM = 2 * sqrt(2 * ln 2) * σ ≈ 2.354820045 * σ` y `θ_maj >= θ_min`.
3. **Ángulo sólido del haz (`Ω_A`) y directividad ideal:**
   - Aproximación gaussiana: `Ω_G = (π / (4 * ln 2)) * θ_maj * θ_min ≈ 1.13309 * θ_maj * θ_min [sr]`.
   - Cota ideal de lóbulo principal: `D_0,ideal = 4π / Ω_G`, `G_dBi = 10 * log10(D_0,ideal)` (evaluada únicamente con cobertura 2D suficiente e informada como aproximación ideal sin *spillover*).
4. **Desconvolución cuadrática de fuentes extendidas:**
   - `θ_beam = sqrt(θ_obs^2 - θ_src^2)` bajo aproximación gaussiana equivalente para `θ_obs > θ_src`.

---

## Aplicación web (`index.html`)

La interfaz web permite trabajar directamente en el navegador sin instalación:

- **Carga de archivos propios (CSV / TSV / TXT):** admite tablas 1D (`offset,response`) y 2D (`x,y,response`, regulares o dispersas), pegado directo de tablas y descarga de un archivo CSV de ejemplo.
- **Vistas de salida:** tabla de mediciones y gráficos vectoriales SVG/Canvas monocromos, reporte en texto plano (`TXT`) y `BeamPassport` en `JSON` descargable.
- **Calculadora de desconvolución:** evaluación cuadrática de calibradores extendidos (p. ej. tránsito solar de `32 arcmin`) con diagrama geométrico y detección explícita de casos `NOT_EVALUABLE`.
- **Catálogo de modelos de referencia:** parámetros nominales publicados para Effelsberg 100 m, Parkes 64 m, FAST 500 m, Arecibo 305 m, parabólica amateur 3 m, bocina piramidal HI y tránsito solar con antena de 15 m.

---

## Paquete Python (CLI y biblioteca)

### Instalación local

```bash
git clone https://github.com/lorenhey/BeamPlot.git
cd BeamPlot
python -m venv .venv
source .venv/bin/activate  # En Windows: .venv\Scripts\activate
pip install -e .
```

### Tests unitarios

```bash
python -m pytest
```

### Comandos CLI

```bash
# Demostración sintética
beamplot demo

# Ajuste de corte angular 1D desde CSV (columnas: offset,response)
beamplot fit-cut observacion.csv
```

---

## Catálogo de modelos de referencia

| Instrumento | Diámetro (D) | Frecuencia (ν) | HPBW mayor | HPBW menor | SLL nominal | Eficiencia (η_A) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Effelsberg 100 m | 100.00 m | 1.420 GHz | 9.00 arcmin | 8.90 arcmin | -16.2 dB | 65% |
| Parkes 64 m | 64.00 m | 1.400 GHz | 14.10 arcmin | 13.90 arcmin | -14.5 dB | 60% |
| FAST 500 m (activa) | 300.00 m | 1.400 GHz | 2.90 arcmin | 2.85 arcmin | -18.0 dB | 68% |
| Arecibo 305 m (efectiva) | 221.00 m | 1.420 GHz | 3.20 arcmin | 3.15 arcmin | -13.5 dB | 55% |
| Parabólica amateur 3 m | 3.00 m | 1.420 GHz | 4.80 deg | 4.30 deg | -13.2 dB | 50% |
| Bocina piramidal HI | 0.55 m | 1.420 GHz | 28.50 deg | 22.00 deg | -22.0 dB | 78% |
| Tránsito solar 15 m | 15.00 m | 1.420 GHz | 34.50 arcmin | 34.20 arcmin | -15.0 dB | 58% |

---

## Licencia — Dominio Público (CC0 1.0 Universal)

Toda la obra original de este repositorio (código fuente Python, tests, aplicación web HTML/CSS/JS, ejemplos sintéticos y documentación) se dedica al **dominio público** bajo [Public Domain — CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). El texto legal íntegro figura en el archivo [LICENSE](LICENSE).

Este repositorio no embebe bibliotecas ni activos de terceros. Las dependencias externas declaradas en `pyproject.toml` (`numpy`, `scipy`, `astropy`, `pydantic`, `rich`, `typer` y las opcionales `pyside6`, `pyqtgraph`, `pytest`) se instalan por separado y conservan sus licencias originales.
