from django.urls import path

from accounts import views

urlpatterns = [
    path("me", views.MeView.as_view()),
    path("signup", views.SignupView.as_view()),
    path("login", views.LoginView.as_view()),
    path("demo", views.DemoLoginView.as_view()),
    path("logout", views.LogoutView.as_view()),
]
