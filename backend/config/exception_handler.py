from rest_framework import exceptions
from rest_framework.views import exception_handler

from config.errors import ApiError, error_body

CODES = {
    exceptions.NotAuthenticated: ("not_authenticated", "Please log in."),
    exceptions.AuthenticationFailed: ("not_authenticated", "Please log in."),
    exceptions.PermissionDenied: ("permission_denied", "You can't do that."),
    exceptions.NotFound: ("not_found", "Not found."),
    exceptions.ParseError: ("invalid_json", "The request is not valid JSON."),
    exceptions.UnsupportedMediaType: ("unsupported_media_type", "Send the request as JSON."),
    exceptions.MethodNotAllowed: ("method_not_allowed", "This method is not allowed here."),
    exceptions.Throttled: (
        "rate_limited",
        "Too many attempts. Please wait a moment and try again.",
    ),
}


def handle_exception(exc, context):
    # DRF turns Django's Http404 and PermissionDenied into responses and sets the headers.
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, ApiError):
        response.data = error_body(exc.code, exc.message, exc.errors)
        return response
    for error_class, (code, message) in CODES.items():
        if isinstance(exc, error_class) or response.status_code == error_class.status_code:
            response.data = error_body(code, message)
            return response
    response.data = error_body("error", "Something went wrong.")
    return response
