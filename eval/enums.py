"""Shared vocabulary for the eval: trades, severities, item statuses and grounding values.

Values match the app's stored strings, so labels and exported items compare directly.
"""

from __future__ import annotations

from enum import StrEnum


class Trade(StrEnum):
    electrical = "electrical"
    plumbing = "plumbing"
    drywall = "drywall"
    painting = "painting"
    carpentry_millwork = "carpentry_millwork"
    doors_hardware = "doors_hardware"
    flooring = "flooring"
    windows_glazing = "windows_glazing"
    hvac = "hvac"
    appliances = "appliances"
    cleaning = "cleaning"
    general = "general"


class Severity(StrEnum):
    cosmetic = "cosmetic"
    functional = "functional"
    safety = "safety"


class ItemStatus(StrEnum):
    open = "open"
    dispatched = "dispatched"
    closed = "closed"
    needs_review = "needs_review"


class Grounding(StrEnum):
    """How the defect was located in the evidence frame.

    `cloud_box`: the cloud model boxed the defect. `pointed_only`: only the "pointed here" marker.
    `none`: no box and no marker.
    """

    cloud_box = "cloud_box"
    pointed_only = "pointed_only"
    none = "none"
