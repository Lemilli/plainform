"""Endpoints for the owner. Every query starts from the forms of the logged-in user."""

from django.db import transaction
from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from config.errors import ApiError
from forms.design import clean_design
from forms.documents import MAX_DOCUMENT_BYTES, clean_document, invalid
from forms.models import TITLE_MAX_LENGTH, Form
from forms.publishing import publish

# The document plus room for the title, the design and the JSON around them.
MAX_DRAFT_BODY_BYTES = MAX_DOCUMENT_BYTES + 4 * 1024


def summary_body(form: Form) -> dict:
    return {
        "id": form.id,
        "title": form.title,
        "status": form.status,
        "public_id": form.public_id,
        "response_count": form.response_count,
        "new_response_count": form.new_response_count,
        "updated_at": form.updated_at,
    }


def detail_response(request, form_id, status: int = 200) -> Response:
    forms = with_response_counts(request.user.forms).select_related("current_version")
    form = get_object_or_404(forms, id=form_id)
    version = form.current_version
    body = {
        **summary_body(form),
        "draft_doc": form.draft_doc,
        "design": form.design,
        "revision": form.revision,
        "has_unpublished_changes": form.has_unpublished_changes,
        "published_at": version.published_at if version else None,
    }
    return Response(body, status=status)


def with_response_counts(forms):
    # Both counts share one join, so neither multiplies the rows of the other.
    is_new = Q(responses_seen_at=None) | Q(submissions__submitted_at__gt=F("responses_seen_at"))
    return forms.annotate(
        response_count=Count("submissions"),
        new_response_count=Count("submissions", filter=is_new),
    )


def lock_form(request, form_id) -> Form:
    """Makes concurrent saves and publishes of one form wait for each other."""
    return get_object_or_404(request.user.forms.select_for_update(), id=form_id)


def sent_revision(request) -> int:
    revision = request.data.get("revision")
    if type(revision) is not int:
        raise ApiError(400, "invalid_request", "Send the revision as a number.")
    return revision


def check_revision(form: Form, revision: int) -> None:
    if form.revision != revision:
        raise ApiError(409, "stale_revision", "This form was changed somewhere else.")


def is_repeated_save(form: Form, revision: int, changes: dict) -> bool:
    """True when this save already went through but its reply never reached the browser."""
    if not changes or form.revision != revision + 1:
        return False
    return all(getattr(form, name) == value for name, value in changes.items())


def sent_draft(request) -> dict:
    """The checked parts of the draft that the request contains."""
    checks = {"title": clean_title, "draft_doc": clean_document, "design": clean_design}
    return {
        name: check(request.data[name]) for name, check in checks.items() if name in request.data
    }


class FormListView(APIView):
    max_body_bytes = MAX_DRAFT_BODY_BYTES

    def get(self, request):
        forms = with_response_counts(request.user.forms).defer("draft_doc")
        items = [summary_body(form) for form in forms.order_by("-updated_at", "id")]
        return Response({"items": items})

    def post(self, request):
        form = Form.objects.create(owner=request.user, **sent_draft(request))
        return detail_response(request, form.id, status=201)


class FormView(APIView):
    max_body_bytes = MAX_DRAFT_BODY_BYTES

    def get(self, request, form_id):
        return detail_response(request, form_id)

    def patch(self, request, form_id):
        revision = sent_revision(request)
        changes = sent_draft(request)

        with transaction.atomic():
            form = lock_form(request, form_id)
            if not is_repeated_save(form, revision, changes):
                check_revision(form, revision)
                for name, value in changes.items():
                    setattr(form, name, value)
                form.revision += 1
                form.updated_at = timezone.now()
                form.save(update_fields=[*changes, "revision", "updated_at"])

        return Response(
            {
                "revision": form.revision,
                "updated_at": form.updated_at,
                "has_unpublished_changes": form.has_unpublished_changes,
            }
        )

    def delete(self, request, form_id):
        get_object_or_404(request.user.forms, id=form_id).delete()
        return Response(status=204)


class PublishView(APIView):
    def post(self, request, form_id):
        revision = sent_revision(request)
        with transaction.atomic():
            form = lock_form(request, form_id)
            check_revision(form, revision)
            publish(form)
        return detail_response(request, form_id)


class AvailabilityView(APIView):
    def post(self, request, form_id):
        is_open = request.data.get("is_open")
        if not isinstance(is_open, bool):
            raise ApiError(400, "invalid_request", "Send is_open as true or false.")
        with transaction.atomic():
            form = lock_form(request, form_id)
            if form.current_version_id is None:
                raise ApiError(409, "not_published", "Publish this form first.")
            form.is_open = is_open
            form.save(update_fields=["is_open"])
        return detail_response(request, form_id)


def clean_title(raw) -> str:
    if not isinstance(raw, str):
        raise invalid("The title must be text.")
    if len(raw) > TITLE_MAX_LENGTH:
        raise invalid(f"Please keep the title under {TITLE_MAX_LENGTH + 1} characters.")
    return raw
