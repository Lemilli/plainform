from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.middleware.csrf import get_token
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.authentication import CsrfAlwaysAuthentication
from accounts.models import User
from config.errors import ApiError
from config.throttling import AddressRateThrottle

EMAIL_TAKEN = "An account with this email already exists."


def user_body(user: User) -> dict:
    return {"id": user.id, "email": user.email}


def demo_user() -> User | None:
    if not settings.DEMO_EMAIL:
        return None
    return User.objects.filter(email=settings.DEMO_EMAIL, is_active=True).first()


def text_field(data: dict, name: str) -> str:
    value = data.get(name)
    return value if isinstance(value, str) else ""


class MeView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        get_token(request._request)  # sets the CSRF cookie
        user = request.user
        return Response(
            {
                "user": user_body(user) if user.is_authenticated else None,
                "demo_available": demo_user() is not None,
            }
        )


class SignupView(APIView):
    authentication_classes = [CsrfAlwaysAuthentication]
    permission_classes = [AllowAny]
    throttle_classes = [AddressRateThrottle]
    throttle_scope = "signup"

    def post(self, request):
        email = text_field(request.data, "email").strip().lower()
        password = text_field(request.data, "password")
        errors = signup_errors(email, password)
        if errors:
            raise invalid_input(errors)
        try:
            with transaction.atomic():
                user = User.objects.create_user(email, password)
        except IntegrityError as error:
            raise invalid_input({"email": EMAIL_TAKEN}) from error
        login(request._request, user)
        return Response({"user": user_body(user)}, status=201)


class LoginView(APIView):
    authentication_classes = [CsrfAlwaysAuthentication]
    permission_classes = [AllowAny]
    throttle_classes = [AddressRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        user = authenticate(
            request._request,
            username=text_field(request.data, "email"),
            password=text_field(request.data, "password"),
        )
        if user is None:
            raise ApiError(400, "invalid_credentials", "The email or password is incorrect.")
        login(request._request, user)
        return Response({"user": user_body(user)})


class DemoLoginView(APIView):
    authentication_classes = [CsrfAlwaysAuthentication]
    permission_classes = [AllowAny]
    throttle_classes = [AddressRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        user = demo_user()
        if user is None:
            raise NotFound
        login(request._request, user)
        return Response({"user": user_body(user)})


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        logout(request._request)
        return Response(status=204)


def signup_errors(email: str, password: str) -> dict[str, str]:
    errors = {}
    try:
        validate_email(email)
        if len(email) > User._meta.get_field("email").max_length:
            raise ValidationError("too long")
    except ValidationError:
        errors["email"] = "Please enter a valid email."
    else:
        if User.objects.filter(email=email).exists():
            errors["email"] = EMAIL_TAKEN
    try:
        validate_password(password)
    except ValidationError as error:
        errors["password"] = error.messages[0]
    return errors


def invalid_input(errors: dict[str, str]) -> ApiError:
    return ApiError(422, "invalid_input", "Please check your details.", errors)
