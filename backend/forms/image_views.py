from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework.parsers import BaseParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from config.errors import ApiError
from config.throttling import AddressRateThrottle
from forms.image_files import READERS, InvalidImage, image_size
from forms.images import ImageLimitReached, store_image
from forms.models import Image

MAX_IMAGE_BYTES = 2 * 1024 * 1024

IMAGE_HEADERS = {
    "Cache-Control": "public, max-age=31536000, immutable",
    # Browsers must not take the file for anything else than a picture.
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
}


def picture_type(content_type: str | None) -> str:
    name = (content_type or "").split(";")[0].strip().lower()
    if name not in READERS:
        raise ApiError(415, "unsupported_media_type", "Please choose a PNG or JPEG picture.")
    return name


class PictureParser(BaseParser):
    """The body is the file itself. Takes every type, so that the errors talk about pictures."""

    media_type = "*/*"

    def parse(self, stream, media_type=None, parser_context=None):
        picture_type(media_type)
        content = stream.read(MAX_IMAGE_BYTES + 1)
        if len(content) > MAX_IMAGE_BYTES:
            raise ApiError(413, "too_large", "Please choose a picture of up to 2 MB.")
        return content


class ImageUploadView(APIView):
    parser_classes = [PictureParser]
    throttle_classes = [AddressRateThrottle]
    throttle_scope = "upload"

    def post(self, request):
        content_type = picture_type(request.content_type)
        content = request.data or b""  # an empty body never reaches the parser
        try:
            size = image_size(content, content_type)
            image = store_image(request.user, content, content_type, size)
        except InvalidImage as error:
            raise ApiError(422, "invalid_image", str(error)) from error
        except ImageLimitReached as error:
            message = "You have no room for more pictures. Remove some from your forms first."
            raise ApiError(409, "image_limit", message) from error
        body = {"id": image.id, "width": image.width, "height": image.height}
        return Response(body, status=201)


class ImageView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def perform_content_negotiation(self, request, force=False):
        # Errors are JSON, but a browser may well ask for pictures only.
        return super().perform_content_negotiation(request, force=True)

    def get(self, request, image_id):
        image = get_object_or_404(Image.objects.only("content", "content_type"), id=image_id)
        return HttpResponse(
            bytes(image.content), content_type=image.content_type, headers=IMAGE_HEADERS
        )
