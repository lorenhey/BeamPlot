import json
from beamplot.core.data import BeamPassport

def export_passport_json(passport: BeamPassport, filepath: str):
    with open(filepath, 'w') as f:
        # dict() or model_dump() depending on pydantic version
        data = passport.dict() if hasattr(passport, 'dict') else passport.model_dump()
        json.dump(data, f, indent=2)

def export_passport_markdown(passport: BeamPassport, filepath: str):
    md = f"# Beam Passport\n\n"
    md += f"**Dataset:** {passport.dataset_name}\n"
    md += f"**Analyzed:** {passport.date_analyzed}\n"
    md += f"**Hash:** {passport.source_hash}\n\n"
    
    md += f"## Measurements\n"
    m = passport.measurements
    md += f"- **Model:** {m.model_name}\n"
    md += f"- **Major FWHM:** {m.major_fwhm:.3f}°\n"
    md += f"- **Minor FWHM:** {m.minor_fwhm:.3f}°\n"
    md += f"- **Axis Ratio:** {m.axis_ratio:.3f}\n"
    if m.position_angle is not None:
        md += f"- **Position Angle:** {m.position_angle:.1f}°\n"
    else:
        md += f"- **Position Angle:** UNDEFINED (Circular limit)\n"
    
    md += f"- **Center:** ({m.center_x:.3f}°, {m.center_y:.3f}°)\n"
    md += f"- **Gaussian Solid Angle:** {m.gaussian_solid_angle_sr:.6f} sr\n"
    md += f"- **Mapped Solid Angle:** {m.mapped_solid_angle_sr:.6f} sr\n"
    
    if m.map_completeness_warning:
        md += f"\n> **Limitation:** {m.map_completeness_warning}\n"
        
    with open(filepath, 'w') as f:
        f.write(md)
