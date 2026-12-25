"""Keeps each owner's pictures within the limits and deletes the ones no form uses."""

from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Func, JSONField, Sum
from django.utils import timezone

from accounts.models import User
from forms.models import FormVersion, Image

MAX_IMAGES = 100
MAX_TOTAL_BYTES = 50 * 1024 * 1024
# Long enough to finish an edit, or to undo one.
UNUSED_IMAGE_LIFETIME = timedelta(hours=1)


class ImageLimitReached(Exception):
    pass


class ImageIds(Func):
    """The picture of every block in a document. PostgreSQL reads it, so no document is loaded."""

    template = "jsonb_path_query(%(expressions)s, '$.content[*].attrs.image_id')"
    output_field = JSONField()
    set_returning = True


def store_image(owner: User, content: bytes, content_type: str, size: tuple[int, int]) -> Image:
    with transaction.atomic():
        # Uploads of one owner wait for each other, so that together they cannot pass the limits.
        User.objects.select_for_update(no_key=True).get(id=owner.id)
        # Only when it is needed: an unused picture can still come back with "undo".
        if not has_room(owner, content):
            delete_unused_images(owner)
        if has_room(owner, content):
            return owner.images.create(
                content=content,
                content_type=content_type,
                width=size[0],
                height=size[1],
                size=len(content),
            )
    raise ImageLimitReached  # outside the transaction, which keeps the clean-up


def has_room(owner: User, content: bytes) -> bool:
    used = owner.images.aggregate(count=Count("id"), size=Sum("size", default=0))
    return used["count"] < MAX_IMAGES and used["size"] + len(content) <= MAX_TOTAL_BYTES


def delete_unused_images(owner: User) -> None:
    old = owner.images.filter(created_at__lt=timezone.now() - UNUSED_IMAGE_LIFETIME)
    old_ids = {str(image_id) for image_id in old.values_list("id", flat=True)}
    if old_ids:
        old.filter(id__in=old_ids - used_image_ids(owner)).delete()


def used_image_ids(owner: User) -> set[str]:
    """Every picture in the drafts and in all versions, older ones included."""
    used = set()
    versions = FormVersion.objects.filter(form__owner=owner)
    for saved, doc in ((owner.forms, "draft_doc"), (versions, "doc")):
        used.update(saved.values_list(ImageIds(doc), flat=True))
        for cover, logo in saved.values_list("design__cover", "design__logo"):
            used.update((cover, logo))
    return used
