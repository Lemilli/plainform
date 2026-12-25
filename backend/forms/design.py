"""How a form looks. Only names are stored: the interface defines the colours and fonts."""

from config.errors import ApiError

DESIGN_CHOICES = {
    "accent": ("green", "blue", "violet", "rose", "orange", "ink"),
    "background": ("white", "sand", "mint", "sky", "blush", "night"),
    "font": ("plain", "serif", "rounded", "mono"),
    "layout": ("page", "steps"),
}


DEFAULT_DESIGN = {"accent": "green", "background": "white", "font": "plain", "layout": "page"}


def default_design() -> dict:
    return dict(DEFAULT_DESIGN)


def clean_design(raw) -> dict:
    """Returns the design, or raises a 422 error unless it has exactly the known keys."""
    if not isinstance(raw, dict) or raw.keys() != DESIGN_CHOICES.keys():
        raise _invalid(f"A design needs exactly these settings: {', '.join(DESIGN_CHOICES)}.")
    for name, choices in DESIGN_CHOICES.items():
        if raw[name] not in choices:
            raise _invalid(f"The {name} of the design must be one of: {', '.join(choices)}.")
    return raw


def _invalid(message: str) -> ApiError:
    return ApiError(422, "invalid_design", message)
