"""How a form looks. Only names are stored: the interface defines the colours and fonts."""

from config.errors import ApiError
from forms.documents import is_uuid

DESIGN_CHOICES = {
    "accent": ("green", "blue", "violet", "rose", "orange", "ink"),
    "background": ("white", "sand", "mint", "sky", "blush", "night"),
    "font": ("plain", "serif", "rounded", "mono"),
    "layout": ("page", "steps"),
}
PICTURES = ("cover", "logo")  # optional, stored as the id of an uploaded picture


DEFAULT_DESIGN = {"accent": "green", "background": "white", "font": "plain", "layout": "page"}


def default_design() -> dict:
    return dict(DEFAULT_DESIGN)


def clean_design(raw) -> dict:
    """Returns the design without unset pictures, or raises a 422 error."""
    if not isinstance(raw, dict) or raw.keys() - PICTURES != DESIGN_CHOICES.keys():
        raise _invalid(f"A design needs exactly these settings: {', '.join(DESIGN_CHOICES)}.")
    for name, choices in DESIGN_CHOICES.items():
        if raw[name] not in choices:
            raise _invalid(f"The {name} of the design must be one of: {', '.join(choices)}.")
    clean = {name: raw[name] for name in DESIGN_CHOICES}
    for name in PICTURES:
        image_id = raw.get(name)
        if image_id is None:
            continue
        if not is_uuid(image_id):
            raise _invalid(f"The {name} of the design must be an uploaded picture.")
        clean[name] = image_id
    return clean


def _invalid(message: str) -> ApiError:
    return ApiError(422, "invalid_design", message)
