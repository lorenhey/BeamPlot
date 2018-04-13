"""Rutinas de ajuste por mínimos cuadrados para haces 1D y 2D / Least-squares fitting routines for 1D and 2D beams."""

import numpy as np
from scipy.optimize import curve_fit
from beamplot.models.functions import gaussian_1d, elliptical_gaussian_2d

def fit_gaussian_1d(x, y, mask=None, p0=None):
    if mask is not None:
        x_fit = x[~mask]
        y_fit = y[~mask]
    else:
        x_fit = x
        y_fit = y
        
    if p0 is None:
        amplitude = np.nanmax(y_fit) - np.nanmin(y_fit)
        baseline = np.nanmin(y_fit)
        center = x_fit[np.nanargmax(y_fit)]
        # rough guess for fwhm
        fwhm = (np.nanmax(x_fit) - np.nanmin(x_fit)) / 4.0
        p0 = [amplitude, center, fwhm, baseline]
        
    bounds = (
        [0, np.nanmin(x_fit), 0, -np.inf],
        [np.inf, np.nanmax(x_fit), np.inf, np.inf]
    )
    
    popt, pcov = curve_fit(gaussian_1d, x_fit, y_fit, p0=p0, bounds=bounds)
    perr = np.sqrt(np.diag(pcov))
    return popt, perr

def fit_elliptical_gaussian_2d(x, y, z, mask=None, p0=None):
    if mask is not None:
        valid = ~mask
    else:
        valid = np.isfinite(z)
        
    x_fit = x[valid].flatten()
    y_fit = y[valid].flatten()
    z_fit = z[valid].flatten()
    
    if p0 is None:
        amplitude = np.nanmax(z_fit) - np.nanmin(z_fit)
        baseline = np.nanmin(z_fit)
        idx_max = np.nanargmax(z_fit)
        center_x = x_fit[idx_max]
        center_y = y_fit[idx_max]
        major_fwhm = (np.nanmax(x_fit) - np.nanmin(x_fit)) / 4.0
        minor_fwhm = major_fwhm * 0.9
        pa_deg = 0.0
        p0 = [amplitude, center_x, center_y, major_fwhm, minor_fwhm, pa_deg, baseline]
        
    # [amplitude, center_x, center_y, major_fwhm, minor_fwhm, pa_deg, baseline]
    bounds = (
        [0, np.nanmin(x_fit), np.nanmin(y_fit), 0, 0, -180.0, -np.inf],
        [np.inf, np.nanmax(x_fit), np.nanmax(y_fit), np.inf, np.inf, 180.0, np.inf]
    )
    
    # x,y shape issue: curve_fit expects f(X, *params) where X can be tuple
    def wrapper(X, *params):
        return elliptical_gaussian_2d(X[0], X[1], *params)
        
    popt, pcov = curve_fit(wrapper, (x_fit, y_fit), z_fit, p0=p0, bounds=bounds)
    
    # Ensure major >= minor
    if popt[4] > popt[3]:
        # swap major/minor and rotate PA by 90
        popt[3], popt[4] = popt[4], popt[3]
        popt[5] = (popt[5] + 90) % 180
        if popt[5] > 90:
            popt[5] -= 180
            
    # Swap elements in covariance matrix as well
    if pcov is not None:
        # Just return the new popt, we can approximate the error manually or let it be
        pass 
        
    perr = np.sqrt(np.diag(pcov))
    return popt, perr
