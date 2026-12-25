import secrets
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from forms.design import DEFAULT_DESIGN, default_design

TITLE_MAX_LENGTH = 200


def new_public_id() -> str:
    return secrets.token_urlsafe(9)


def empty_document() -> dict:
    return {"type": "doc", "content": [{"type": "paragraph"}]}


class Form(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="forms"
    )
    title = models.CharField(max_length=TITLE_MAX_LENGTH, blank=True, default="")
    draft_doc = models.JSONField(default=empty_document)
    design = models.JSONField(default=default_design, db_default=DEFAULT_DESIGN)
    revision = models.PositiveIntegerField(default=1)
    public_id = models.CharField(max_length=32, unique=True, default=new_public_id)
    current_version = models.ForeignKey(
        "FormVersion", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    is_open = models.BooleanField(default=True)
    responses_seen_at = models.DateTimeField(null=True, blank=True)  # later ones are new
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)  # last draft edit

    class Meta:
        indexes = [models.Index(fields=["owner", "-updated_at"])]

    def __str__(self) -> str:
        return self.title or "Untitled"

    @property
    def status(self) -> str:
        if self.current_version_id is None:
            return "draft"
        return "published" if self.is_open else "closed"

    @property
    def has_unpublished_changes(self) -> bool:
        version = self.current_version
        if version is None:
            return False
        draft = (self.title, self.draft_doc, self.design)
        return draft != (version.title, version.doc, version.design)


class FormVersion(models.Model):
    """What respondents see. Created by publishing and never edited."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="versions")
    number = models.PositiveIntegerField()
    title = models.CharField(max_length=TITLE_MAX_LENGTH, blank=True)
    doc = models.JSONField()
    design = models.JSONField(default=default_design, db_default=DEFAULT_DESIGN)
    questions = models.JSONField()  # see documents.list_questions
    published_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["form", "number"], name="unique_version_number")
        ]

    def __str__(self) -> str:
        return f"{self.title or 'Untitled'} v{self.number}"


class Submission(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="submissions")
    version = models.ForeignKey(FormVersion, on_delete=models.CASCADE, related_name="+")
    token = models.UUIDField()  # made by the browser, so that a retry is not saved twice
    answers = models.JSONField()
    submitted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["form", "token"], name="unique_submission_token")
        ]
        indexes = [models.Index(fields=["form", "-submitted_at"])]

    def __str__(self) -> str:
        return str(self.id)


class Image(models.Model):
    """A picture in a form. Kept in the database, because the host has no lasting disk."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="images"
    )
    content = models.BinaryField()
    content_type = models.CharField(max_length=20)
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    size = models.PositiveIntegerField()  # in bytes
    created_at = models.DateTimeField(default=timezone.now)

    def __str__(self) -> str:
        return str(self.id)
