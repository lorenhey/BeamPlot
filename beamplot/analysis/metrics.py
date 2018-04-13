"""Métricas de cobertura de mapa, degeneración de PA e integración de ángulo sólido / Map completeness, PA degeneracy, and solid-angle metrics."""

import numpy as np
from beamplot.core.data import MetricState


def map_completeness_check(x, y, z, fwhm_major, fwhm_minor, center_x, center_y):
    """
    Verifica si el mapa cubre el lóbulo principal y posibles lóbulos laterales (heurística: >= 1.5 FWHM) /
    Checks if the map is large enough to contain the main lobe and potential sidelobes (heuristic: >= 1.5 FWHM).
    """
    # Find max distance from center in terms of FWHM
    dx = x - center_x
    dy = y - center_y
    # simplified radial distance in "FWHM units"
    r_fwhm = np.sqrt((dx / fwhm_major) ** 2 + (dy / fwhm_minor) ** 2)
    max_r = np.nanmax(r_fwhm)

    if max_r < 1.0:
        return (
            MetricState.NOT_EVALUABLE,
            "El mapa cubre menos de 1.0 FWHM desde el centro. / Map reaches less than 1.0 FWHM from center.",
        )
    elif max_r < 1.5:
        return (
            MetricState.EVALUABLE_WITH_LIMITATIONS,
            "El mapa cubre menos de 1.5 FWHM; las métricas de lóbulos laterales pueden no ser confiables. / Map reaches less than 1.5 FWHM. Sidelobe metrics may be unreliable.",
        )
    else:
        return MetricState.EVALUABLE, None


def check_pa_degeneracy(major_fwhm, minor_fwhm, major_err, minor_err):
    """
    Verifica si el ángulo de posición (PA) es físicamente degenerado (haz circular) /
    Check if position angle (PA) is physically degenerate (circular beam).
    """
    if major_err is None or minor_err is None:
        if abs(major_fwhm - minor_fwhm) < 1e-4:
            return True
        return False

    # If they are within errors of each other
    if abs(major_fwhm - minor_fwhm) < (major_err + minor_err):
        return True
    return False


def calculate_mapped_solid_angle(x, y, z, unit_in_radians=False):
    """
    Integración numérica del ángulo sólido mapeado sobre una grilla regular /
    Numerical integration of the mapped solid angle on a regular grid.
    """
    if z.size == 0:
        return 0.0

    # Calculate dx, dy
    ux = np.unique(x)
    uy = np.unique(y)
    if len(ux) > 1 and len(uy) > 1:
        dx = np.abs(ux[1] - ux[0])
        dy = np.abs(uy[1] - uy[0])
    else:
        dx, dy = 0.0, 0.0

    pixel_area = dx * dy
    if not unit_in_radians:
        pixel_area = np.radians(dx) * np.radians(dy)

    # Sum valid pixels
    z_valid = z[np.isfinite(z)]
    # Mapped solid angle
    mapped_sa = np.sum(z_valid) * pixel_area
    return mapped_sa
