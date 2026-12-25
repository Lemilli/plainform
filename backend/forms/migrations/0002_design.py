from django.db import migrations, models

import forms.design


class Migration(migrations.Migration):

    dependencies = [
        ('forms', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='form',
            name='design',
            field=models.JSONField(default=forms.design.default_design),
        ),
        migrations.AddField(
            model_name='formversion',
            name='design',
            field=models.JSONField(default=forms.design.default_design),
        ),
    ]
