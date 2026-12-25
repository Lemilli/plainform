from rest_framework.exceptions import APIException


class ApiError(APIException):
    def __init__(self, status: int, code: str, message: str, errors: dict | None = None):
        super().__init__(message, code)
        self.status_code = status
        self.code = code
        self.message = message
        self.errors = errors


def error_body(code: str, message: str, errors: dict | None = None) -> dict:
    body = {"code": code, "message": message}
    if errors:
        body["errors"] = errors
    return body
