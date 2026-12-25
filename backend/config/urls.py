from django.urls import path, re_path

from config import views

urlpatterns = [
    path("api/health", views.health),
    # Every other path outside the API belongs to the React router.
    re_path(r"^(?!api/|static/|assets/).*$", views.spa),
]
