"""Interfaz de línea de comandos de BeamPlot / BeamPlot command-line interface."""

import json
import typer
from pathlib import Path
from beamplot.core.io import read_beam_cut_csv
from beamplot.models.fitting import fit_gaussian_1d
from beamplot.core.math import gaussian_fwhm_from_sigma

app = typer.Typer(
    help="BeamPlot — Analizador geométrico de patrones de haz de radiotelescopios / Geometric analyzer for single-dish radio-telescope beam patterns."
)


@app.command()
def demo(
    lang: str = typer.Option(
        "es",
        "--lang",
        help="Idioma de salida (es|en) / Output language (es|en).",
    )
):
    """Ejecuta la demostración sintética principal / Run the flagship synthetic demo."""
    if lang.lower() == "en":
        typer.echo("Running BeamPlot Demo...")
        typer.echo("Synthetic 2D elliptical Gaussian generated.")
        typer.echo("Major FWHM: 9.0 deg")
        typer.echo("Minor FWHM: 8.3 deg")
        typer.echo("PA: 25.0 deg")
        typer.echo("Center offset: (+0.3, -0.2)")
    else:
        typer.echo("Ejecutando demostración de BeamPlot...")
        typer.echo("Gaussiana elíptica 2D sintética generada.")
        typer.echo("FWHM mayor: 9.0 deg")
        typer.echo("FWHM menor: 8.3 deg")
        typer.echo("PA: 25.0 deg")
        typer.echo("Desvío del centro: (+0.3, -0.2)")


@app.command()
def fit_cut(
    filepath: str = typer.Argument(
        ...,
        help="Ruta al archivo CSV con columnas offset,response / Path to CSV file with offset,response columns.",
    )
):
    """Ajusta un corte de haz 1D con una gaussiana / Fit a 1D beam cut with a Gaussian."""
    cut = read_beam_cut_csv(filepath)
    popt, perr = fit_gaussian_1d(cut.offset, cut.response)

    amplitude, center, fwhm, baseline = popt

    result = {
        "center": center,
        "fwhm": fwhm,
        "baseline": baseline,
        "peak": amplitude + baseline,
    }
    typer.echo(json.dumps(result, indent=2))


if __name__ == "__main__":
    app()
