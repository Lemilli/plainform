from django.urls import path

from forms import image_views, public_views, response_views, views

urlpatterns = [
    path("forms", views.FormListView.as_view()),
    path("forms/<uuid:form_id>", views.FormView.as_view()),
    path("forms/<uuid:form_id>/publish", views.PublishView.as_view()),
    path("forms/<uuid:form_id>/availability", views.AvailabilityView.as_view()),
    path("forms/<uuid:form_id>/seen", response_views.SeenView.as_view()),
    path("forms/<uuid:form_id>/responses", response_views.ResponseListView.as_view()),
    path("forms/<uuid:form_id>/summary", response_views.SummaryView.as_view()),
    path("forms/<uuid:form_id>/responses.csv", response_views.ResponseCsvView.as_view()),
    path(
        "forms/<uuid:form_id>/responses/<uuid:response_id>", response_views.ResponseView.as_view()
    ),
    path("images", image_views.ImageUploadView.as_view()),
    path("images/<uuid:image_id>", image_views.ImageView.as_view()),
    path("public/forms/<str:public_id>", public_views.PublicFormView.as_view()),
    path("public/forms/<str:public_id>/submissions", public_views.SubmissionView.as_view()),
]
