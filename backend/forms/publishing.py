from django.utils import timezone

from forms.documents import check_publishable, list_questions
from forms.models import Form, FormVersion


def publish(form: Form) -> FormVersion:
    """Freezes the draft as a new version. The caller must hold a lock on the form."""
    check_publishable(form.draft_doc)
    latest = form.versions.order_by("-number").values_list("number", flat=True).first()
    form.current_version = form.versions.create(
        number=(latest or 0) + 1,
        title=form.title,
        doc=form.draft_doc,
        design=form.design,
        questions=list_questions(form.draft_doc),
        published_at=timezone.now(),
    )
    form.save(update_fields=["current_version"])
    return form.current_version
