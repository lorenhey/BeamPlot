"""Lectura de archivos CSV y FITS de patrones de haz / CSV and FITS readers for beam patterns."""

import numpy as np
import hashlib
from astropy.io import fits
from astropy.table import Table
from beamplot.core.data import BeamCut, BeamMap, ResponseType, UnitType

def compute_hash(filepath: str) -> str:
    sha256 = hashlib.sha256()
    with open(filepath, 'rb') as f:
        while chunk := f.read(8192):
            sha256.update(chunk)
    return sha256.hexdigest()

def read_beam_cut_csv(filepath: str) -> BeamCut:
    data = np.genfromtxt(filepath, delimiter=',', names=True)
    if 'offset' in data.dtype.names and 'response' in data.dtype.names:
        return BeamCut(
            offset=data['offset'],
            response=data['response'],
            metadata={"hash": compute_hash(filepath), "filename": filepath}
        )
    else:
        raise ValueError("El CSV debe contener las columnas 'offset' y 'response'. / CSV must contain 'offset' and 'response' columns.")

def read_beam_map_fits(filepath: str) -> BeamMap:
    with fits.open(filepath) as hdul:
        # Simplistic FITS reader for primary HDU
        data = hdul[0].data
        header = hdul[0].header
        
        # Assuming 2D image
        ny, nx = data.shape
        # Very basic coordinate generation, in reality should use astropy.wcs
        x = np.arange(nx)
        y = np.arange(ny)
        xv, yv = np.meshgrid(x, y)
        
        # We need to map pixels to degrees if WCS is present
        # For v1 fallback to pixels if no WCS
        
        return BeamMap(
            x_offset=xv,
            y_offset=yv,
            response=data,
            unit=UnitType.PIXEL,
            metadata={"hash": compute_hash(filepath), "filename": filepath, "header": dict(header)}
        )
