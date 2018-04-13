"""Exportación de BeamPassport a JSON y Markdown / BeamPassport export to JSON and Markdown."""

import json
from beamplot.core.data import BeamPassport


def export_passport_json(passport: BeamPassport, filepath: str):
    """Exporta un BeamPassport a JSON / Export a BeamPassport to JSON."""
    with open(filepath, "w", encoding="utf-8") as f:
        # dict() or model_dump() depending on pydantic version
        data = passport.dict() if hasattr(passport, "dict") else passport.model_dump()
        json.dump(data, f, indent=2)


def export_passport_markdown(passport: BeamPassport, filepath: str, lang: str = "es"):
    """Exporta un BeamPassport a Markdown (es|en) / Export a BeamPassport to Markdown (es|en)."""
    m = passport.measurements
    if lang.lower() == "en":
        md = "# Beam Passport\n\n"
        md += f"**Dataset:** {passport.dataset_name}\n"
        md += f"**Analyzed:** {passport.date_analyzed}\n"
        md += f"**Hash:** {passport.source_hash}\n\n"

        md += "## Measurements\n"
        md += f"- **Model:** {m.model_name}\n"
        md += f"- **Major FWHM:** {m.major_fwhm:.3f}°\n"
        md += f"- **Minor FWHM:** {m.minor_fwhm:.3f}°\n"
        md += f"- **Axis Ratio:** {m.axis_ratio:.3f}\n"
        if m.position_angle is not None:
            md += f"- **Position Angle:** {m.position_angle:.1f}°\n"
        else:
            md += "- **Position Angle:** UNDEFINED (Circular limit)\n"

        md += f"- **Center:** ({m.center_x:.3f}°, {m.center_y:.3f}°)\n"
        md += f"- **Gaussian Solid Angle:** {m.gaussian_solid_angle_sr:.6f} sr\n"
        md += f"- **Mapped Solid Angle:** {m.mapped_solid_angle_sr:.6f} sr\n"

        if m.map_completeness_warning:
            md += f"\n> **Limitation:** {m.map_completeness_warning}\n"
    else:
        md = "# Pasaporte de haz (BeamPassport)\n\n"
        md += f"**Conjunto de datos:** {passport.dataset_name}\n"
        md += f"**Analizado:** {passport.date_analyzed}\n"
        md += f"**Hash:** {passport.source_hash}\n\n"

        md += "## Mediciones\n"
        md += f"- **Modelo:** {m.model_name}\n"
        md += f"- **FWHM mayor:** {m.major_fwhm:.3f}°\n"
        md += f"- **FWHM menor:** {m.minor_fwhm:.3f}°\n"
        md += f"- **Relación axial:** {m.axis_ratio:.3f}\n"
        if m.position_angle is not None:
            md += f"- **Ángulo de posición:** {m.position_angle:.1f}°\n"
        else:
            md += "- **Ángulo de posición:** UNDEFINED (límite circular)\n"

        md += f"- **Centro:** ({m.center_x:.3f}°, {m.center_y:.3f}°)\n"
        md += f"- **Ángulo sólido gaussiano:** {m.gaussian_solid_angle_sr:.6f} sr\n"
        md += f"- **Ángulo sólido mapeado:** {m.mapped_solid_angle_sr:.6f} sr\n"

        if m.map_completeness_warning:
            md += f"\n> **Limitación:** {m.map_completeness_warning}\n"

    with open(filepath, "w", encoding="utf-8") as f:
        f.write(md)
