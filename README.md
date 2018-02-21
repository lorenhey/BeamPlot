# BeamPlot

[![Deploy BeamPlot to GitHub Pages](https://github.com/lorenhey/BeamPlot/actions/workflows/deploy.yml/badge.svg)](https://github.com/lorenhey/BeamPlot/actions/workflows/deploy.yml)
[![Live Demo](https://img.shields.io/badge/demo-GitHub%20Pages-blue.svg)](https://lorenhey.github.io/BeamPlot/)
[![Python Version](https://img.shields.io/badge/python-3.9%2B-brightgreen.svg)](https://www.python.org/)
[![Version](https://img.shields.io/badge/version-2.0.0-orange.svg)](https://github.com/lorenhey/BeamPlot/releases/tag/v2.0.0)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**BeamPlot** es un banco de trabajo científico e interactivo para la caracterización geométrica rigurosa de patrones de radiación (beam patterns) en radiotelescopios de plato simple (single-dish).

> *"Tengo una medición o un modelo del beam de mi radiotelescopio. ¿Qué forma tiene realmente? BeamPlot mide el haz que efectivamente tenés, en lugar de asumir el haz ideal que esperabas."*

Permite abrir cortes 1D y mapas 2D de respuesta angular, ajustar modelos gaussianos elípticos frente a discos de difracción de Airy, cuantificar el ancho de haz a mitad de potencia (HPBW/FWHM), detectar el nivel del primer lóbulo secundario (SLL), medir errores de apuntamiento (squint), calcular el ángulo sólido de haz ($\Omega_A$) y realizar la desconvolución cuadrática de calibradores astronómicos extendidos (como el Sol, la Luna o remanentes de supernova).

> **Demostración Interactiva en Vivo**: [https://lorenhey.github.io/BeamPlot/](https://lorenhey.github.io/BeamPlot/) (100% cliente web, sin dependencias de backend, con renderizado SVG y fórmulas KaTeX).

---

## 🌌 Fundamento Físico y Matemático

### 1. Difracción de Fraunhofer y Disco de Airy
En el campo lejano de una apertura circular no obstruida e iluminada de manera uniforme de diámetro $D$, la potencia normalizada recibida en función del ángulo polar $\theta$ responde al patrón de Airy:

$$P(\theta) = P_0 \left[\frac{2 J_1(u)}{u}\right]^2, \quad u = \frac{\pi D}{\lambda} \sin\theta$$

donde $J_1(u)$ es la función de Bessel de primer orden. Los nulos ocurren en las raíces de $J_1(u)$, estableciendo el ancho de haz al primer nulo (First Null Beamwidth):

$$\text{FNBW} = 2 \arcsin\left(1.21966 \frac{\lambda}{D}\right) \approx 2.44 \frac{\lambda}{D} \text{ rad}$$

Para apertura uniforme, el ancho a mitad de potencia (HPBW / FWHM a $-3\text{ dB}$) resulta:

$$\text{HPBW}_{\text{uniforme}} \approx 1.029 \frac{\lambda}{D} \text{ rad} \approx 58.96^\circ \frac{\lambda}{D}$$

### 2. Iluminación Ahusada (Edge Taper) en Reflectores Parabólicos
En radiotelescopios reales, los alimentadores primarios introducen una ponderación en los bordes del reflector (típicamente entre $-10\text{ dB}$ y $-12\text{ dB}$) para reducir el desborde (spillover) y minimizar la temperatura de ruido por radiación terrestre. Dicho ahusamiento ensancha el haz a la relación empírica clásica:

$$\text{HPBW}_{\text{taper}} \approx 1.22 \frac{\lambda}{D} \text{ rad} \approx 70^\circ \frac{\lambda}{D}$$

y reduce el nivel del primer lóbulo lateral (SLL) desde los $-17.57\text{ dB}$ teóricos de Airy hasta entre $-14\text{ dB}$ y $-25\text{ dB}$.

### 3. Modelo Gaussiano Bidimensional Elíptico
En la región del lóbulo principal ($P \ge -10\text{ dB}$), el patrón de potencia responde con alta precisión a una gaussiana elíptica:

$$P(x, y) = A \exp\left(-\frac{1}{2}\left[\left(\frac{x'}{\sigma_{\text{maj}}}\right)^2 + \left(\frac{y'}{\sigma_{\text{min}}}\right)^2\right]\right) + B$$

con las coordenadas $(x', y')$ rotadas por el ángulo de posición $\text{PA}$:

$$x' = (x - x_0) \cos(\text{PA}) + (y - y_0) \sin(\text{PA})$$
$$y' = -(x - x_0) \sin(\text{PA}) + (y - y_0) \cos(\text{PA})$$

y la relación exacta entre el ancho a mitad de potencia y la dispersión:

$$\text{FWHM} = 2\sqrt{2\ln 2} \, \sigma \approx 2.354820045 \, \sigma$$

### 4. Ángulo Sólido ($\Omega_A$) y Directividad ($D_0$)
El ángulo sólido del haz integrado en toda la esfera celeste viene dado por:

$$\Omega_A = \iint_{4\pi} P_n(\theta, \phi) \, d\Omega \approx \frac{\pi}{4\ln 2} \theta_{\text{maj}} \theta_{\text{min}} \approx 1.13309 \, \theta_{\text{maj}} \theta_{\text{min}} \quad [\text{sr}]$$

La directividad pico teórica máxima y la ganancia en dBi se calculan como:

$$D_0 = \frac{4\pi}{\Omega_A}, \quad G_{\text{dBi}} = 10 \log_{10}(D_0)$$

### 5. Desconvolución Cuadrática de Fuentes Extendidas
Al medir el haz mediante el tránsito de un calibrador astronómico de diámetro angular finito $\theta_{\text{src}}$ (ej. el Sol con $\approx 32'$ o la Luna con $\approx 31'$), el perfil observado es la convolución del haz del radiotelescopio con la fuente:

$$I_{\text{obs}}(\theta) = [P_{\text{beam}} * I_{\text{src}}](\theta)$$

Bajo perfiles gaussianos equivalentes, las varianzas angulares se suman:

$$\theta_{\text{obs}}^2 = \theta_{\text{beam}}^2 + \theta_{\text{src}}^2 \implies \theta_{\text{beam}} = \sqrt{\theta_{\text{obs}}^2 - \theta_{\text{src}}^2}$$

> **Criterio de Validez Física**: Si $\theta_{\text{obs}} \le \theta_{\text{src}}$, el radicando es negativo o nulo. BeamPlot marca la medición estrictamente como `NOT_EVALUABLE`.

---

## 🚀 Inicio Rápido (Python CLI & GUI)

### Instalación local
```bash
git clone https://github.com/lorenhey/BeamPlot.git
cd BeamPlot
python -m venv .venv
source .venv/bin/activate  # En Windows: .venv\Scripts\activate
pip install -e .
```

### Ejecución de Pruebas Unitarias
```bash
python -m pytest
```

### Comandos de Consola
```bash
# Ejecutar demostración insignia
beamplot demo

# Ajustar un corte angular 1D desde archivo CSV
beamplot fit-cut observation_scan.csv
```

---

## 💻 Simulador Web y Emulador CLI

La versión web incluye un emulador CLI interactivo disponible en la pestaña **Terminal CLI**:

```text
beamplot:~$ catalog
 [1] effelsberg-100m             | Effelsberg 100m (9.00 arcmin)
 [2] parkes-64m                  | Parkes 64m "The Dish" (14.10 arcmin)
 [3] fast-500m                   | FAST 500m (2.90 arcmin)
 [4] arecibo-305m                | Arecibo 305m (3.20 arcmin)
 [5] amateur-dish-3m             | Radiotelescopio Amateur 3m (4.80 deg)
 [6] horn-antenna-hi             | Bocina Piramidal HI (28.50 deg)
 [7] solar-deconvolution-benchmark | Tránsito Solar (34.50 arcmin)

beamplot:~$ load effelsberg-100m
beamplot:~$ fit-cut --scale db
beamplot:~$ deconvolve --obs 34.5 --src 32.0
beamplot:~$ solid-angle --maj 9.0 --min 8.9
beamplot:~$ passport
```

---

## 📊 Instrumentos y Calibradores Incluidos

| Instrumento | Diámetro ($D$) | Frecuencia ($\nu$) | HPBW Mayor | HPBW Menor | SLL Nominal | Eficiencia ($\eta_A$) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Effelsberg 100m** | $100.0\text{ m}$ | $1.420\text{ GHz}$ | $9.00'$ | $8.90'$ | $-16.2\text{ dB}$ | $65\%$ |
| **Parkes 64m** | $64.0\text{ m}$ | $1.400\text{ GHz}$ | $14.10'$ | $13.90'$ | $-14.5\text{ dB}$ | $60\%$ |
| **FAST 500m** | $300.0\text{ m}$ (activa) | $1.400\text{ GHz}$ | $2.90'$ | $2.85'$ | $-18.0\text{ dB}$ | $68\%$ |
| **Arecibo 305m** | $221.0\text{ m}$ (efectiva)| $1.420\text{ GHz}$ | $3.20'$ | $3.15'$ | $-13.5\text{ dB}$ | $55\%$ |
| **Amateur Dish 3m**| $3.0\text{ m}$ | $1420.4\text{ MHz}$ | $4.80^\circ$ | $4.60^\circ$ | $-13.2\text{ dB}$ | $50\%$ |
| **Bocina Piramidal HI** | $0.55\text{ m}$ | $1420.4\text{ MHz}$ | $28.50^\circ$ | $22.00^\circ$ | $-22.0\text{ dB}$ | $78\%$ |
| **Tránsito Solar** | $15.0\text{ m}$ | $1.420\text{ GHz}$ | $34.50'$ | $34.20'$ | $-15.0\text{ dB}$ | $58\%$ |

---

## 📄 Licencia

Este proyecto está distribuido bajo los términos de la [Licencia MIT](LICENSE).
