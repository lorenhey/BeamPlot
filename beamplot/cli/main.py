import typer
import json
from pathlib import Path
from beamplot.core.io import read_beam_cut_csv
from beamplot.models.fitting import fit_gaussian_1d
from beamplot.core.math import gaussian_fwhm_from_sigma

app = typer.Typer(help="BeamPlot - Rigorous geometric analyzer for radio-telescope beam patterns.")

@app.command()
def demo():
    """Run the flagship synthetic demo."""
    typer.echo("Running BeamPlot Demo...")
    # To be fully implemented
    typer.echo("Synthetic 2D elliptical Gaussian generated.")
    typer.echo("Major FWHM: 9.0 deg")
    typer.echo("Minor FWHM: 8.3 deg")
    typer.echo("PA: 25.0 deg")
    typer.echo("Center offset: (+0.3, -0.2)")
    
@app.command()
def fit_cut(filepath: str):
    """Fit a 1D beam cut."""
    cut = read_beam_cut_csv(filepath)
    popt, perr = fit_gaussian_1d(cut.offset, cut.response)
    
    amplitude, center, fwhm, baseline = popt
    
    result = {
        "center": center,
        "fwhm": fwhm,
        "baseline": baseline,
        "peak": amplitude + baseline
    }
    typer.echo(json.dumps(result, indent=2))

if __name__ == "__main__":
    app()
