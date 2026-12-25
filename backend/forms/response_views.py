from django.core.paginator import Paginator
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.http import content_disposition_header
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from forms.responses import ResponseTable, csv_filename, csv_lines
from forms.summary import summarise

PAGE_SIZE = 50


def own_form(request, form_id):
    return get_object_or_404(request.user.forms.defer("draft_doc"), id=form_id)


def newest_first(form, table: ResponseTable):
    # Leaves out answers to a version published after the table was built.
    submissions = form.submissions.filter(version__in=table.questions)
    return submissions.order_by("-submitted_at", "id")


class ResponseListView(APIView):
    def get(self, request, form_id):
        form = own_form(request, form_id)
        table = ResponseTable(form)
        # An unknown page falls back to the first page, and one past the end to the last.
        paginator = Paginator(newest_first(form, table), PAGE_SIZE)
        page = paginator.get_page(request.query_params.get("page"))
        items = [
            {
                "id": submission.id,
                "submitted_at": submission.submitted_at,
                "answers": table.answers(submission),
            }
            for submission in page
        ]
        return Response(
            {
                "columns": table.columns,
                "items": items,
                "total": paginator.count,
                "page": page.number,
                "page_size": PAGE_SIZE,
            }
        )


class SummaryView(APIView):
    def get(self, request, form_id):
        form = own_form(request, form_id)
        table = ResponseTable(form)
        submissions = newest_first(form, table).values_list("version_id", "answers")
        return Response(summarise(table, submissions.iterator(chunk_size=500)))


class SeenView(APIView):
    def post(self, request, form_id):
        forms = request.user.forms.filter(id=form_id)
        if not forms.update(responses_seen_at=timezone.now()):
            raise NotFound
        return Response(status=204)


class ResponseView(APIView):
    def delete(self, request, form_id, response_id):
        form = own_form(request, form_id)
        get_object_or_404(form.submissions, id=response_id).delete()
        return Response(status=204)


class ResponseCsvView(APIView):
    def perform_content_negotiation(self, request, force=False):
        # Errors are JSON, but a client may well ask for text/csv only.
        return super().perform_content_negotiation(request, force=True)

    def get(self, request, form_id):
        form = own_form(request, form_id)
        table = ResponseTable(form)
        lines = csv_lines(table, newest_first(form, table).iterator(chunk_size=500))
        filename = content_disposition_header(True, csv_filename(form.title))
        return StreamingHttpResponse(
            lines,
            content_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": filename},
        )
