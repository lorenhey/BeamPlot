import numpy as np
import pytest
from beamplot.core.math import gaussian_sigma_from_fwhm, power_to_db, field_to_db, gaussian_solid_angle
from beamplot.models.functions import elliptical_gaussian_2d, gaussian_1d, airy_disk_power
from beamplot.models.fitting import fit_gaussian_1d, fit_elliptical_gaussian_2d
from beamplot.analysis.metrics import map_completeness_check, check_pa_degeneracy

def test_db_power_conversion():
    # -3.0103 dB corresponds to half power
    half_power = 0.5
    db = power_to_db(np.array([half_power]))[0]
    assert np.isclose(db, -3.0103, atol=1e-4)

def test_db_field_conversion():
    # For field, half power means field amplitude is 1/sqrt(2)
    field_amp = 1.0 / np.sqrt(2.0)
    db = field_to_db(np.array([field_amp]))[0]
    assert np.isclose(db, -3.0103, atol=1e-4)

def test_fwhm_conversion():
    sigma = 1.0
    fwhm = 2.0 * np.sqrt(2.0 * np.log(2.0)) * sigma
    assert np.isclose(gaussian_sigma_from_fwhm(fwhm), sigma)

def test_solid_angle_analytic():
    # Omega_G = (pi / (4*ln2)) * major * minor
    maj = np.radians(2.0)
    min = np.radians(1.0)
    omega = gaussian_solid_angle(maj, min)
    expected = (np.pi / (4.0 * np.log(2.0))) * maj * min
    assert np.isclose(omega, expected)

def test_gaussian_1d_golden_fit():
    x = np.linspace(-10, 10, 100)
    truth_amp, truth_c, truth_fwhm, truth_bg = 10.0, 1.5, 4.0, 2.0
    y = gaussian_1d(x, truth_amp, truth_c, truth_fwhm, truth_bg)
    
    popt, perr = fit_gaussian_1d(x, y)
    assert np.isclose(popt[0], truth_amp, rtol=1e-3)
    assert np.isclose(popt[1], truth_c, rtol=1e-3)
    assert np.isclose(popt[2], truth_fwhm, rtol=1e-3)
    assert np.isclose(popt[3], truth_bg, rtol=1e-3)

def test_elliptical_gaussian_2d_golden_fit():
    x = np.linspace(-10, 10, 50)
    y = np.linspace(-10, 10, 50)
    X, Y = np.meshgrid(x, y)
    
    truth = [10.0, 1.0, -1.0, 4.0, 2.0, 30.0, 1.0] # amp, cx, cy, maj, min, pa, bg
    Z = elliptical_gaussian_2d(X, Y, *truth)
    
    popt, perr = fit_elliptical_gaussian_2d(X, Y, Z)
    assert np.isclose(popt[0], truth[0], rtol=1e-3)
    assert np.isclose(popt[1], truth[1], rtol=1e-3)
    assert np.isclose(popt[2], truth[2], rtol=1e-3)
    assert np.isclose(popt[3], truth[3], rtol=1e-3)
    assert np.isclose(popt[4], truth[4], rtol=1e-3)
    assert np.isclose(popt[5], truth[5], rtol=1e-3)
    assert np.isclose(popt[6], truth[6], rtol=1e-3)

def test_pa_degeneracy_circular_limit():
    assert check_pa_degeneracy(4.0, 4.0, 0.01, 0.01) == True
    assert check_pa_degeneracy(4.0, 3.0, 0.01, 0.01) == False

def test_map_truncation():
    # Map from -5 to 5, center 0, fwhm=10
    # max r = 5/10 = 0.5 FWHM -> NOT EVALUABLE
    x = np.linspace(-5, 5, 10)
    y = np.linspace(-5, 5, 10)
    X, Y = np.meshgrid(x, y)
    Z = np.ones_like(X)
    
    state, msg = map_completeness_check(X, Y, Z, 10.0, 10.0, 0.0, 0.0)
    assert state.name == "NOT_EVALUABLE"

