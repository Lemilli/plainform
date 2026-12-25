from django.conf import settings
from django.http import FileResponse, HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt

from config.errors import error_body


def health(request):
    """Used by uptime checks. Must not touch the database, so that it can sleep."""
    return JsonResponse({"ok": True})


@csrf_exempt
def api_not_found(request):
    return JsonResponse(error_body("not_found", "Not found."), status=404)


def csrf_failure(request, reason=""):
    return JsonResponse(error_body("csrf_failed", "Please reload the page."), status=403)


def server_error(request):
    return JsonResponse(error_body("server_error", "Something went wrong."), status=500)


def spa(request):
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponse("The frontend is not built. Use the Vite dev server.", status=404)
    response = FileResponse(index.open("rb"), content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response
