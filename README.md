# BeamPlot

[Español](#español) · [English](#english)

---

## Español

Herramienta en Python y banco interactivo web para analizar y ajustar patrones de haz (*primary beam* / *single-dish*) de radiotelescopios de plato simple a partir de cortes 1D y mapas 2D.

### Funcionalidades

- Lectura de cortes 1D en CSV (`offset,response`) y mapas 2D en FITS o CSV (`x,y,response`).
- Conversión entre potencia (`10 log10`), amplitud de campo eléctrico (`20 log10`) y escala normalizada.
- Modelos analíticos: gaussiana 1D, gaussiana elíptica 2D y disco de Airy para apertura circular uniforme.
- Ajuste por mínimos cuadrados (`scipy.optimize.curve_fit`) para centro, FWHM/HPBW, ángulo de posición y línea de base.
- Cálculo de ángulo sólido gaussiano y ángulo sólido integrado sobre grilla regular.
- Desconvolución cuadrática de fuentes extendidas bajo aproximación gaussiana.
- Verificación de cobertura de mapa (`map_completeness_check`) y degeneración del ángulo de posición en haces circulares (`check_pa_degeneracy`).
- Exportación de resultados (`BeamPassport`) en JSON y Markdown.
- Banco interactivo web 100 % offline (`index.html`) con análisis 1D/2D, desconvolución, catálogo de referencia, cambio de idioma (`ES / EN`) y selector de tema.

### Instalación

Requiere Python 3.9 o superior.

```bash
git clone https://github.com/lorenhey/BeamPlot.git
cd BeamPlot
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -e .
```

Dependencias opcionales:

```bash
pip install -e ".[test]"   # pytest
pip install -e ".[gui]"    # PySide6, pyqtgraph
```

### Uso

#### CLI

```bash
beamplot demo
beamplot demo --lang en
beamplot fit-cut observacion.csv
```

#### Python

```python
from beamplot.core.io import read_beam_cut_csv
from beamplot.models.fitting import fit_gaussian_1d

cut = read_beam_cut_csv("observacion.csv")
popt, perr = fit_gaussian_1d(cut.offset, cut.response)
```

#### Banco interactivo web

Abrir `index.html` directamente en un navegador (funciona offline, sin dependencias externas).

### Tests

```bash
python -m pytest
```

### Estructura

- `beamplot/core/`: estructuras de datos (`Pydantic`), I/O (`CSV`/`FITS`) y conversiones matemáticas.
- `beamplot/models/`: funciones de haz (gaussiana 1D/2D, Airy) y rutinas de ajuste.
- `beamplot/analysis/`: métricas de cobertura, degeneración de PA e integración de ángulo sólido.
- `beamplot/report/`: exportación de `BeamPassport` (JSON y Markdown).
- `beamplot/cli/`: interfaz de línea de comandos (`Typer`).
- `beamplot/gui/`: interfaz de escritorio (`PySide6`).
- `index.html`, `css/`, `js/`: banco interactivo web offline (gráficos SVG/Canvas, catálogo y desconvolución).
- `tests/`: pruebas unitarias (`pytest`).

### Licencia

Dominio público — [CC0 1.0 Universal](LICENSE). Las dependencias externas declaradas en `pyproject.toml` conservan sus licencias originales.

---

## English

Python toolkit and interactive web workbench for analyzing and fitting single-dish radio-telescope beam patterns (*primary beam*) from 1D cuts and 2D maps.

### Features

- Loading of 1D cuts in CSV (`offset,response`) and 2D maps in FITS or CSV (`x,y,response`).
- Conversion between power (`10 log10`), electric field amplitude (`20 log10`), and normalized scale.
- Analytical models: 1D Gaussian, 2D elliptical Gaussian, and Airy disk for a uniformly illuminated circular aperture.
- Least-squares fitting (`scipy.optimize.curve_fit`) for beam center, FWHM/HPBW, position angle, and baseline.
- Analytical Gaussian solid angle and numerical mapped solid angle integration on regular grids.
- Quadratic extended-source deconvolution under the Gaussian approximation.
- Map coverage verification (`map_completeness_check`) and position-angle degeneracy checks for circular beams (`check_pa_degeneracy`).
- Structured export (`BeamPassport`) in JSON and Markdown.
- 100% offline interactive web workbench (`index.html`) featuring 1D/2D analysis, deconvolution lab, reference instrument catalog, `ES / EN` language switch, and theme selector.

### Installation

Requires Python 3.9 or newer.

```bash
git clone https://github.com/lorenhey/BeamPlot.git
cd BeamPlot
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -e .
```

Optional dependencies:

```bash
pip install -e ".[test]"   # pytest
pip install -e ".[gui]"    # PySide6, pyqtgraph
```

### Usage

#### CLI

```bash
beamplot demo
beamplot demo --lang en
beamplot fit-cut observacion.csv
```

#### Python

```python
from beamplot.core.io import read_beam_cut_csv
from beamplot.models.fitting import fit_gaussian_1d

cut = read_beam_cut_csv("observacion.csv")
popt, perr = fit_gaussian_1d(cut.offset, cut.response)
```

#### Interactive Web Workbench

Open `index.html` directly in a browser (works offline with zero external dependencies).

### Tests

```bash
python -m pytest
```

### Structure

- `beamplot/core/`: data structures (`Pydantic`), I/O (`CSV`/`FITS`), and mathematical conversions.
- `beamplot/models/`: beam functions (1D/2D Gaussian, Airy) and fitting routines.
- `beamplot/analysis/`: map coverage metrics, PA degeneracy check, and solid-angle integration.
- `beamplot/report/`: `BeamPassport` export (JSON and Markdown).
- `beamplot/cli/`: command-line interface (`Typer`).
- `beamplot/gui/`: desktop graphical interface (`PySide6`).
- `index.html`, `css/`, `js/`: offline interactive web workbench (SVG/Canvas plots, catalog, and deconvolution).
- `tests/`: unit tests (`pytest`).

### License

Public domain — [CC0 1.0 Universal](LICENSE). External dependencies declared in `pyproject.toml` retain their original licenses.
