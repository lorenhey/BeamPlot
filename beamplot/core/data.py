"""Estructuras de datos Pydantic para cortes, mapas y pasaportes de haz / Pydantic data models for beam cuts, maps, and passports."""

import numpy as np
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Union, Tuple
from enum import Enum

class ResponseType(str, Enum):
    POWER = "power"
    ELECTRIC_FIELD = "electric_field"

class UnitType(str, Enum):
    DEGREE = "deg"
    RADIAN = "rad"
    ARCMIN = "arcmin"
    ARCSEC = "arcsec"
    PIXEL = "pixel"

class InterpolationType(str, Enum):
    RAW = "raw"
    GRIDDED = "gridded"
    
class MetricState(str, Enum):
    EVALUABLE = "EVALUABLE"
    EVALUABLE_WITH_LIMITATIONS = "EVALUABLE_WITH_LIMITATIONS"
    NOT_EVALUABLE = "NOT_EVALUABLE"
    UNKNOWN = "UNKNOWN"

class BeamCut(BaseModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    offset: np.ndarray
    response: np.ndarray
    response_type: ResponseType = ResponseType.POWER
    unit: UnitType = UnitType.DEGREE
    frequency_hz: Optional[float] = None
    polarization: Optional[str] = None
    mask: Optional[np.ndarray] = None
    uncertainty: Optional[np.ndarray] = None
    metadata: Dict = Field(default_factory=dict)

class BeamMap(BaseModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    x_offset: np.ndarray
    y_offset: np.ndarray
    response: np.ndarray
    response_type: ResponseType = ResponseType.POWER
    unit: UnitType = UnitType.DEGREE
    interpolation: InterpolationType = InterpolationType.RAW
    frequency_hz: Optional[float] = None
    polarization: Optional[str] = None
    mask: Optional[np.ndarray] = None
    uncertainty: Optional[np.ndarray] = None
    metadata: Dict = Field(default_factory=dict)

class BeamMeasurement(BaseModel):
    model_config = ConfigDict(arbitrary_types_allowed=True)
    model_name: str
    major_fwhm: float
    minor_fwhm: float
    major_fwhm_err: Optional[float] = None
    minor_fwhm_err: Optional[float] = None
    axis_ratio: float
    position_angle: Optional[float] = None # Optional because circular beam has undefined PA
    center_x: float
    center_y: float
    center_err_x: Optional[float] = None
    center_err_y: Optional[float] = None
    peak_sidelobe_db: Optional[float] = None
    sidelobe_state: MetricState = MetricState.UNKNOWN
    gaussian_solid_angle_sr: float
    mapped_solid_angle_sr: float
    solid_angle_state: MetricState = MetricState.UNKNOWN
    map_completeness_warning: Optional[str] = None

class BeamPassport(BaseModel):
    session_id: str
    date_analyzed: str
    source_hash: str
    dataset_name: str
    frequency_hz: Optional[float]
    polarization: Optional[str]
    measurements: BeamMeasurement
    metadata: Dict = Field(default_factory=dict)
