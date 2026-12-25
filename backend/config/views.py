from django.conf import settings
from django.http import FileResponse, HttpResponse, JsonResponse


def health(request):
    """Used by uptime checks. Must not touch the database, so that it can sleep."""
    return JsonResponse({"ok": True})


def spa(request):
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponse("The frontend is not built. Use the Vite dev server.", status=404)
    response = FileResponse(index.open("rb"), content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response
