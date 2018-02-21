import numpy as np
import pytest
from beamplot.core.math import (
    deconvolve_gaussian_source,
    gaussian_solid_angle,
    power_to_db,
    field_to_db,
    gaussian_sigma_from_fwhm,
    gaussian_fwhm_from_sigma,
)
from beamplot.models.functions import (
    gaussian_1d,
    elliptical_gaussian_2d,
    airy_disk_power,
)
from beamplot.models.fitting import fit_gaussian_1d, fit_elliptical_gaussian_2d
from beamplot.analysis.metrics import (
    map_completeness_check,
    check_pa_degeneracy,
    calculate_mapped_solid_angle,
)

def test_deconvolve_gaussian_source_valid():
    # Observed 10.0 arcmin, Source 6.0 arcmin -> Beam should be sqrt(100 - 36) = 8.0 arcmin
    obs_fwhm = 10.0
    src_fwhm = 6.0
    beam_fwhm = deconvolve_gaussian_source(obs_fwhm, src_fwhm)
    assert np.isclose(beam_fwhm, 8.0)

def test_deconvolve_gaussian_source_invalid():
    # If source is larger or equal to observed, raise ValueError
    with pytest.raises(ValueError):
        deconvolve_gaussian_source(5.0, 5.0)

    with pytest.raises(ValueError):
        deconvolve_gaussian_source(4.0, 5.0)

def test_airy_disk_center_peak():
    # Peak response at theta = 0 should equal amplitude
    theta = np.linspace(-0.1, 0.1, 101)
    amp = 5.0
    d = 100.0  # 100m telescope
    lambda_wave = 0.211  # 21.1 cm
    response = airy_disk_power(theta, amp, d, lambda_wave)
    # Peak at 0
    center_val = airy_disk_power(np.array([0.0]), amp, d, lambda_wave)[0]
    assert np.isclose(center_val, amp)
    assert np.isclose(np.max(response), amp)

def test_airy_disk_first_sidelobe_ratio():
    # For a circular uniform aperture, first sidelobe is at x ≈ 5.136, power ≈ 0.0175 (-17.57 dB wrt peak in 1D power)
    # or in Airy formula (2*J1(x)/x)^2 ≈ 0.01747 (-17.58 dB)
    # Let's verify peak to sidelobe ratio is roughly -17.5 dB
    d = 10.0
    lambda_wave = 0.2
    # First null is at sin(theta) = 1.22 * lambda / D
    theta_null = np.arcsin(1.22 * lambda_wave / d)
    # Sidelobe peak is around 1.63 * lambda / D
    theta_lobe = np.arcsin(1.63 * lambda_wave / d)
    
    val_null = airy_disk_power(np.array([theta_null]), 1.0, d, lambda_wave)[0]
    val_lobe = airy_disk_power(np.array([theta_lobe]), 1.0, d, lambda_wave)[0]
    
    assert val_null < 1e-3
    lobe_db = 10.0 * np.log10(val_lobe)
    assert -20.0 < lobe_db < -15.0

def test_mapped_solid_angle_regular_grid():
    # Test numerical integration of a simple 2D Gaussian
    x = np.linspace(-5, 5, 101)
    y = np.linspace(-5, 5, 101)
    X, Y = np.meshgrid(x, y)
    maj_fwhm = 2.0
    min_fwhm = 2.0
    Z = elliptical_gaussian_2d(X, Y, amplitude=1.0, center_x=0.0, center_y=0.0,
                               major_fwhm=maj_fwhm, minor_fwhm=min_fwhm, pa_deg=0.0, baseline=0.0)
    
    omega_mapped = calculate_mapped_solid_angle(X, Y, Z, unit_in_radians=True)
    omega_analytic = gaussian_solid_angle(maj_fwhm, min_fwhm)
    # Grid should approximate analytic formula within 2%
    assert np.isclose(omega_mapped, omega_analytic, rtol=0.02)
