import numpy as np

def power_to_db(power: np.ndarray, peak_power: float = 1.0) -> np.ndarray:
    """
    Convert normalized power to dB.
    P_dB = 10 * log10(P / P_max)
    """
    # Avoid log(0)
    power_safe = np.where(power > 0, power, 1e-15)
    return 10.0 * np.log10(power_safe / peak_power)

def field_to_db(field_amplitude: np.ndarray, peak_field: float = 1.0) -> np.ndarray:
    """
    Convert normalized electric field amplitude to dB.
    E_dB = 20 * log10(|E| / |E|_max)
    """
    field_safe = np.where(np.abs(field_amplitude) > 0, np.abs(field_amplitude), 1e-15)
    return 20.0 * np.log10(field_safe / peak_field)

def get_normalized_power(response: np.ndarray, response_type: str) -> np.ndarray:
    if response_type == 'power':
        peak = np.nanmax(response)
        return response / peak if peak > 0 else response
    elif response_type == 'electric_field':
        power = np.abs(response)**2
        peak = np.nanmax(power)
        return power / peak if peak > 0 else power
    else:
        raise ValueError("Invalid response type")

def gaussian_fwhm_from_sigma(sigma: float) -> float:
    """
    FWHM = 2 * sqrt(2 * ln(2)) * sigma
    """
    return 2.0 * np.sqrt(2.0 * np.log(2.0)) * sigma

def gaussian_sigma_from_fwhm(fwhm: float) -> float:
    return fwhm / (2.0 * np.sqrt(2.0 * np.log(2.0)))

def gaussian_solid_angle(major_fwhm_rad: float, minor_fwhm_rad: float) -> float:
    """
    Omega_G = (pi / (4 * ln(2))) * theta_maj * theta_min
    """
    return (np.pi / (4.0 * np.log(2.0))) * major_fwhm_rad * minor_fwhm_rad

def deconvolve_gaussian_source(observed_fwhm: float, source_fwhm: float) -> float:
    """
    Deconvolve a Gaussian source from an observed Gaussian beam.
    theta_beam = sqrt(theta_obs^2 - theta_src^2)
    """
    if observed_fwhm <= source_fwhm:
        raise ValueError("NOT EVALUABLE under Gaussian deconvolution assumption")
    return np.sqrt(observed_fwhm**2 - source_fwhm**2)
