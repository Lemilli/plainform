"""Sample forms for the demo account."""

import uuid
from dataclasses import dataclass, field
from datetime import timedelta

from django.utils import timezone

from accounts.models import User
from forms.models import Form
from forms.publishing import publish

NAMESPACE = uuid.UUID("7d0c3c5e-6f0e-4f43-9a55-3b1f6f0a7c21")


def stable_id(*parts) -> str:
    return str(uuid.uuid5(NAMESPACE, "/".join(str(part) for part in parts)))


def text(value: str) -> dict:
    return {"type": "paragraph", "content": [{"type": "text", "text": value}]}


@dataclass
class Question:
    key: str  # names the question in `answers` below
    kind: str
    title: str
    required: bool = False
    options: list[str] = field(default_factory=list)
    placeholder: str = ""


@dataclass
class SampleForm:
    key: str
    title: str
    intro: str
    questions: list[Question]
    days_old: int
    is_published: bool = True
    is_open: bool = True
    # (days ago, answers by question key); choices are written as labels
    responses: list[tuple[float, dict]] = field(default_factory=list)

    def question_id(self, question: Question) -> str:
        return stable_id(self.key, question.key)

    def option_id(self, question: Question, label: str) -> str:
        return stable_id(self.key, question.key, label)

    def document(self) -> dict:
        blocks = [text(self.intro)]
        for question in self.questions:
            attrs = {
                "id": self.question_id(question),
                "kind": question.kind,
                "required": question.required,
                "placeholder": question.placeholder,
                "options": [
                    {"id": self.option_id(question, label), "label": label}
                    for label in question.options
                ],
            }
            title = [{"type": "text", "text": question.title}]
            blocks.append({"type": "question", "attrs": attrs, "content": title})
        return {"type": "doc", "content": blocks}

    def answers(self, by_key: dict) -> dict:
        answers = {}
        for question in self.questions:
            if question.key not in by_key:
                continue
            value = by_key[question.key]
            if question.kind == "single_choice":
                value = self.option_id(question, value)
            elif question.kind == "checkboxes":
                value = [self.option_id(question, label) for label in value]
            answers[self.question_id(question)] = value
        return answers


SAMPLE_FORMS = [
    SampleForm(
        key="glaze-order",
        title="Glaze order",
        intro="Tell us which glazes you need. We place the studio order on the first of the month.",
        days_old=9,
        is_published=False,
        questions=[
            Question("name", "short_text", "Your name", required=True),
            Question(
                "glazes",
                "checkboxes",
                "Which glazes would you like?",
                required=True,
                options=["Celadon", "Tenmoku", "Matte white", "Cobalt blue"],
            ),
            Question("jars", "number", "How many jars in total?", placeholder="2"),
        ],
    ),
    SampleForm(
        key="open-day",
        title="Summer open day RSVP",
        intro="Join us for demonstrations, tea and cake in the studio garden.",
        days_old=40,
        is_open=False,
        questions=[
            Question("name", "short_text", "Your name", required=True),
            Question(
                "coming",
                "single_choice",
                "Will you come?",
                required=True,
                options=["Yes", "Maybe", "No"],
            ),
            Question("guests", "number", "How many guests will you bring?"),
            Question("notes", "long_text", "Anything we should know?"),
        ],
        responses=[
            (36, {"name": "Leila Haddad", "coming": "Yes", "guests": 2}),
            (35.4, {"name": "Tom Becker", "coming": "Yes", "guests": 0}),
            (33.2, {"name": "Grace Okafor", "coming": "Maybe", "notes": "I may arrive late."}),
            (31.7, {"name": "Ivan Petrov", "coming": "No"}),
            (
                30.1,
                {
                    "name": "Rosa Martins",
                    "coming": "Yes",
                    "guests": 3,
                    "notes": "One wheelchair user in our group.",
                },
            ),
        ],
    ),
    SampleForm(
        key="pottery-feedback",
        title="Pottery workshop feedback",
        intro="Thanks for joining us on Saturday. This takes about two minutes.",
        days_old=7,
        questions=[
            Question("name", "short_text", "What's your name?"),
            Question("email", "email", "Your email", required=True, placeholder="name@example.com"),
            Question(
                "source",
                "single_choice",
                "How did you hear about us?",
                required=True,
                options=["A friend", "Instagram", "Walked past the studio"],
            ),
            Question(
                "next",
                "checkboxes",
                "What would you like to try next?",
                options=["Wheel throwing", "Glazing", "Hand building"],
            ),
            Question("attended", "number", "How many workshops have you attended?"),
            Question("return", "date", "When would you like to come back?"),
            Question("better", "long_text", "Anything we could do better?"),
        ],
        responses=[
            (
                6.8,
                {
                    "name": "Maya Lindqvist",
                    "email": "maya@example.com",
                    "source": "Instagram",
                    "next": ["Wheel throwing", "Glazing"],
                    "attended": 1,
                    "return": "2027-02-06",
                    "better": "A little more time at the wheel, please. Two hours went by so fast.",
                },
            ),
            (
                6.5,
                {
                    "name": "Daniel Osei",
                    "email": "daniel.osei@example.com",
                    "source": "A friend",
                    "next": ["Hand building"],
                    "attended": 3,
                    "return": "2027-01-23",
                },
            ),
            (
                6.1,
                {
                    "email": "hello.june@example.com",
                    "source": "Walked past the studio",
                    "attended": 1,
                    "better": "The entrance was hard to find. A sign on the street would help.",
                },
            ),
            (
                5.3,
                {
                    "name": "Priya Raman",
                    "email": "priya@example.com",
                    "source": "Instagram",
                    "next": ["Wheel throwing", "Glazing", "Hand building"],
                    "attended": 5,
                    "return": "2027-01-16",
                    "better": "Nothing at all, I loved it.",
                },
            ),
            (
                4.6,
                {
                    "name": "Lukas Weber",
                    "email": "lukas.weber@example.com",
                    "source": "A friend",
                    "next": ["Glazing"],
                    "attended": 2,
                },
            ),
            (
                3.2,
                {
                    "name": "Chloé Martin",
                    "email": "chloe.martin@example.com",
                    "source": "Walked past the studio",
                    "next": ["Wheel throwing"],
                    "attended": 1,
                    "return": "2027-03-13",
                    "better": "Could you offer an evening class during the week?",
                },
            ),
            (
                1.9,
                {
                    "name": "Sam Whitfield",
                    "email": "sam.w@example.com",
                    "source": "A friend",
                    "attended": 8,
                    "return": "2027-01-30",
                    "better": "Bigger aprons, please.",
                },
            ),
            (
                0.4,
                {
                    "name": "Aiko Tanaka",
                    "email": "aiko@example.com",
                    "source": "Instagram",
                    "next": ["Glazing", "Hand building"],
                    "attended": 2,
                    "return": "2027-02-20",
                    "better": "Please share the glaze recipes after class.",
                },
            ),
        ],
    ),
]


def sample_form_id(user: User, sample: SampleForm) -> str:
    """Fixed per user, so that a renamed or edited sample form is still recognised."""
    return stable_id(user.id, sample.key)


def create_sample_form(user: User, sample: SampleForm) -> Form:
    """The caller must open a transaction."""
    now = timezone.now()
    made_at = now - timedelta(days=sample.days_old)
    form = Form.objects.create(
        id=sample_form_id(user, sample),
        owner=user,
        title=sample.title,
        draft_doc=sample.document(),
        is_open=sample.is_open,
        created_at=made_at,
        updated_at=made_at,
    )
    if sample.is_published:
        version = publish(form)
        form.versions.update(published_at=made_at)
        for number, (days_ago, answers) in enumerate(sample.responses):
            form.submissions.create(
                version=version,
                token=stable_id(form.id, number),
                answers=sample.answers(answers),
                submitted_at=now - timedelta(days=days_ago),
            )
    return form
