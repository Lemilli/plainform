import os

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import User
from forms.demo import SAMPLE_FORMS, create_sample_form, sample_form_id
from forms.models import Form


class Command(BaseCommand):
    help = "Creates the demo account and any missing sample form. Safe to run on every start."

    @transaction.atomic
    def handle(self, *args, **options):
        email = settings.DEMO_EMAIL
        password = os.environ.get("DEMO_PASSWORD", "")
        if not email or not password:
            self.stdout.write("DEMO_EMAIL or DEMO_PASSWORD is not set. Skipping the demo account.")
            return

        user = User.objects.filter(email=email).first()
        if user is None:
            user = User.objects.create_user(email, password)
        elif not user.check_password(password):
            user.set_password(password)
            user.save(update_fields=["password"])

        for sample in SAMPLE_FORMS:
            if not Form.objects.filter(id=sample_form_id(user, sample)).exists():
                create_sample_form(user, sample)
                self.stdout.write(f"Created the sample form '{sample.title}'.")
        self.stdout.write("The demo account is ready.")
