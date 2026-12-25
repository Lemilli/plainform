"""Endpoints for respondents. They ignore the session, so they need no CSRF token."""

import uuid

from django.shortcuts import get_object_or_404
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from config.errors import ApiError
from config.throttling import AddressRateThrottle
from forms.answers import check_answers
from forms.models import Form, Submission


def published_form(public_id: str) -> Form:
    forms = Form.objects.select_related("current_version").defer("draft_doc")
    return get_object_or_404(forms, public_id=public_id, current_version__isnull=False)


def parse_uuid(value) -> uuid.UUID | None:
    try:
        return uuid.UUID(value) if isinstance(value, str) else None
    except ValueError:
        return None


class PublicFormView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, public_id):
        form = published_form(public_id)
        version = form.current_version
        if not form.is_open:
            body = {"status": "closed", "title": version.title, "design": version.design}
            return Response(body)
        return Response(
            {
                "status": "open",
                "version_id": version.id,
                "title": version.title,
                "doc": version.doc,
                "design": version.design,
            }
        )


class SubmissionView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [AddressRateThrottle]
    throttle_scope = "submission"
    max_body_bytes = 100 * 1024

    def post(self, request, public_id):
        data = request.data
        form = published_form(public_id)
        if data.get("website"):  # hidden field that only bots fill in
            return Response({"ok": True}, status=201)

        token = parse_uuid(data.get("token"))
        if token is None:
            raise ApiError(400, "invalid_request", "Send a UUID as the token.")
        # Before the other checks: a retry must succeed even if the form was closed in between.
        if form.submissions.filter(token=token).exists():
            return Response({"ok": True})
        if not form.is_open:
            raise ApiError(410, "form_closed", "This form is closed.")

        version = form.versions.filter(id=parse_uuid(data.get("version_id"))).first()
        if version is None or not isinstance(data.get("answers"), dict):
            raise ApiError(422, "invalid_answers", "Please reload the page and try again.")
        answers, errors = check_answers(version.questions, data["answers"])
        if errors:
            raise ApiError(422, "invalid_answers", "Some answers need attention.", errors)

        # Relies on the unique constraint when the same token arrives twice at once.
        _, created = Submission.objects.get_or_create(
            form=form, token=token, defaults={"version": version, "answers": answers}
        )
        return Response({"ok": True}, status=201 if created else 200)
