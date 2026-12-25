from rest_framework import authentication
from rest_framework.exceptions import PermissionDenied

from config.errors import ApiError


class SessionAuthentication(authentication.SessionAuthentication):
    def authenticate_header(self, request):
        return "Session"  # makes DRF answer 401 instead of 403 when logged out

    def enforce_csrf(self, request):
        try:
            super().enforce_csrf(request)
        except PermissionDenied as error:
            raise ApiError(403, "csrf_failed", "Please reload the page and try again.") from error


class CsrfAlwaysAuthentication(SessionAuthentication):
    """Checks CSRF for logged-out visitors too, which DRF does not do."""

    def authenticate(self, request):
        self.enforce_csrf(request)
        return super().authenticate(request)
