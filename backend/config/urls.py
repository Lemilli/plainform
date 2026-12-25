from django.urls import include, path, re_path

from config import views

handler500 = "config.views.server_error"

urlpatterns = [
    path("api/health", views.health),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("forms.urls")),
    re_path(r"^api/", views.api_not_found),
    # Every other path outside the API belongs to the React router.
    re_path(r"^(?!api/|static/|assets/).*$", views.spa),
]
