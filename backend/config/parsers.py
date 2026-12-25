import json

from rest_framework.exceptions import ParseError
from rest_framework.parsers import BaseParser

from config.errors import ApiError

DEFAULT_MAX_BODY_BYTES = 16 * 1024


class LimitedJSONParser(BaseParser):
    """Reads a JSON object, refusing bodies above the view's `max_body_bytes`."""

    media_type = "application/json"

    def parse(self, stream, media_type=None, parser_context=None):
        view = (parser_context or {}).get("view")
        limit = getattr(view, "max_body_bytes", DEFAULT_MAX_BODY_BYTES)
        body = stream.read(limit + 1)
        if len(body) > limit:
            raise ApiError(413, "too_large", "This is too large to save.")
        try:
            data = _storable(json.loads(body, parse_constant=_reject_constant))
        except (ValueError, RecursionError) as error:
            raise ParseError from error
        if not isinstance(data, dict):
            raise ParseError
        return data


def _reject_constant(name):
    raise ValueError(f"{name} is not valid JSON")


def _storable(value):
    """Removes characters PostgreSQL cannot store: NUL and unpaired surrogates."""
    if isinstance(value, str):
        return value.replace("\x00", "").encode("utf-8", "ignore").decode("utf-8")
    if isinstance(value, list):
        return [_storable(item) for item in value]
    if isinstance(value, dict):
        return {_storable(key): _storable(item) for key, item in value.items()}
    return value
