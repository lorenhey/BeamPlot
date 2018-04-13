"""Modelos analíticos de haz (gaussiana 1D/2D y disco de Airy) / Analytical beam models (1D/2D Gaussian and Airy disk)."""

import numpy as np
from scipy.special import j1
from beamplot.core.math import gaussian_sigma_from_fwhm

def gaussian_1d(x, amplitude, center, fwhm, baseline=0.0):
    sigma = gaussian_sigma_from_fwhm(fwhm)
    return amplitude * np.exp(-0.5 * ((x - center) / sigma)**2) + baseline

def elliptical_gaussian_2d(x, y, amplitude, center_x, center_y, major_fwhm, minor_fwhm, pa_deg, baseline=0.0):
    """
    Elliptical Gaussian beam model.
    PA is measured in degrees. We define PA such that PA=0 means the major axis is along the Y axis (North).
    Or, standard math convention: PA is counterclockwise from X-axis. 
    Let's stick to standard math: PA is CCW from X-axis. 
    """
    pa_rad = np.radians(pa_deg)
    
    # Rotate coordinates.
    # To align the major axis with the X axis in the rotated frame:
    cos_pa = np.cos(pa_rad)
    sin_pa = np.sin(pa_rad)
    
    x_shift = x - center_x
    y_shift = y - center_y
    
    x_prime = x_shift * cos_pa + y_shift * sin_pa
    y_prime = -x_shift * sin_pa + y_shift * cos_pa
    
    sigma_maj = gaussian_sigma_from_fwhm(major_fwhm)
    sigma_min = gaussian_sigma_from_fwhm(minor_fwhm)
    
    return amplitude * np.exp(-0.5 * ((x_prime / sigma_maj)**2 + (y_prime / sigma_min)**2)) + baseline

def airy_disk_power(theta, amplitude, D, lambda_wave):
    """
    Power pattern for a uniformly illuminated circular aperture.
    P(theta) = amplitude * [2 * J1(x) / x]^2
    where x = (pi * D / lambda) * sin(theta)
    theta is in radians.
    """
    # To avoid division by zero at theta = 0
    x = (np.pi * D / lambda_wave) * np.sin(theta)
    # P(0) = amplitude
    response = np.ones_like(theta) * amplitude
    mask = x != 0
    response[mask] = amplitude * (2.0 * j1(x[mask]) / x[mask])**2
    return response

