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
    low_label: str = ""
    high_label: str = ""
    # (key of an earlier rating or scale, the values that show this question)
    show_if: tuple[str, list[str]] | None = None


@dataclass
class SampleForm:
    key: str
    title: str
    intro: str
    questions: list[Question]
    days_old: int
    design: dict
    is_published: bool = True
    is_open: bool = True
    # (days ago, answers by question key); choices are written as labels
    responses: list[tuple[float, dict]] = field(default_factory=list)
    new_responses: int = 0  # how many of the newest ones the owner has not seen yet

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
            for name in ("low_label", "high_label"):
                if label := getattr(question, name):
                    attrs[name] = label
            if question.show_if:
                source_key, values = question.show_if
                attrs["show_if"] = {
                    "question_id": stable_id(self.key, source_key),
                    "any_of": values,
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
            if question.kind in ("single_choice", "dropdown"):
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
        design={"accent": "blue", "background": "white", "font": "plain", "layout": "page"},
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
            Question(
                "firing",
                "dropdown",
                "Which firing are they for?",
                options=["Earthenware", "Mid-range stoneware", "High-fire stoneware", "Raku"],
            ),
        ],
    ),
    SampleForm(
        key="open-day",
        title="Summer open day RSVP",
        intro="Join us for demonstrations, tea and cake in the studio garden.",
        days_old=40,
        design={"accent": "orange", "background": "blush", "font": "rounded", "layout": "steps"},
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
            Question(
                "experience",
                "scale",
                "How much pottery have you done before?",
                low_label="None at all",
                high_label="I do it every week",
            ),
            Question("notes", "long_text", "Anything we should know?"),
        ],
        responses=[
            (36, {"name": "Leila Haddad", "coming": "Yes", "guests": 2, "experience": 3}),
            (35.4, {"name": "Tom Becker", "coming": "Yes", "guests": 0, "experience": 8}),
            (
                33.2,
                {
                    "name": "Grace Okafor",
                    "coming": "Maybe",
                    "experience": 0,
                    "notes": "I may arrive late.",
                },
            ),
            (31.7, {"name": "Ivan Petrov", "coming": "No"}),
            (
                30.1,
                {
                    "name": "Rosa Martins",
                    "coming": "Yes",
                    "guests": 3,
                    "experience": 3,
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
        design={"accent": "green", "background": "sand", "font": "serif", "layout": "page"},
        questions=[
            Question("name", "short_text", "What's your name?"),
            Question("email", "email", "Your email", required=True, placeholder="name@example.com"),
            Question("rating", "rating", "How was the workshop?", required=True),
            Question("wrong", "long_text", "What went wrong?", show_if=("rating", ["1", "2", "3"])),
            Question(
                "enjoyed",
                "long_text",
                "What did you enjoy most?",
                show_if=("rating", ["4", "5"]),
            ),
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
        new_responses=3,
        responses=[
            (
                6.8,
                {
                    "name": "Maya Lindqvist",
                    "email": "maya@example.com",
                    "rating": 5,
                    "enjoyed": "My first bowl that did not collapse!",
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
                    "rating": 5,
                    "enjoyed": "The calm atmosphere in the studio.",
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
                    "rating": 3,
                    "source": "Walked past the studio",
                    "attended": 1,
                    "wrong": "The entrance was hard to find, so I missed the start.",
                    "better": "A sign on the street would help.",
                },
            ),
            (
                5.7,
                {
                    "name": "Elena Rossi",
                    "email": "elena.rossi@example.com",
                    "rating": 4,
                    "enjoyed": "Watching the demonstration at the start.",
                    "source": "A friend",
                    "next": ["Wheel throwing"],
                    "attended": 1,
                    "better": "More photos of the finished pieces would be nice.",
                },
            ),
            (
                5.3,
                {
                    "name": "Priya Raman",
                    "email": "priya@example.com",
                    "rating": 5,
                    "enjoyed": "Trying three techniques in one afternoon.",
                    "source": "Instagram",
                    "next": ["Wheel throwing", "Glazing", "Hand building"],
                    "attended": 5,
                    "return": "2027-01-16",
                    "better": "Nothing at all, I loved it.",
                },
            ),
            (
                4.9,
                {
                    "email": "noor.k@example.com",
                    "rating": 2,
                    "source": "Instagram",
                    "attended": 1,
                    "wrong": "The group was too big, so I waited a long time for a wheel.",
                    "better": "Smaller groups, please.",
                },
            ),
            (
                4.6,
                {
                    "name": "Lukas Weber",
                    "email": "lukas.weber@example.com",
                    "rating": 4,
                    "source": "A friend",
                    "next": ["Glazing"],
                    "attended": 2,
                },
            ),
            (
                3.9,
                {
                    "name": "Ben Carter",
                    "email": "ben.carter@example.com",
                    "rating": 5,
                    "enjoyed": "Throwing on the wheel, as always.",
                    "source": "A friend",
                    "next": ["Wheel throwing", "Hand building"],
                    "attended": 4,
                    "return": "2027-01-16",
                },
            ),
            (
                3.2,
                {
                    "name": "Chloé Martin",
                    "email": "chloe.martin@example.com",
                    "rating": 4,
                    "enjoyed": "Everyone was so patient with beginners.",
                    "source": "Walked past the studio",
                    "next": ["Wheel throwing"],
                    "attended": 1,
                    "return": "2027-03-13",
                    "better": "Could you offer an evening class during the week?",
                },
            ),
            (
                2.8,
                {
                    "name": "Hana Suzuki",
                    "email": "hana@example.com",
                    "rating": 4,
                    "source": "Instagram",
                    "next": ["Glazing"],
                    "attended": 2,
                    "return": "2027-02-27",
                },
            ),
            (
                2.3,
                {
                    "name": "Marcus Lee",
                    "email": "marcus.lee@example.com",
                    "rating": 5,
                    "enjoyed": "The teacher explained every step twice.",
                    "source": "A friend",
                    "next": ["Wheel throwing"],
                    "attended": 1,
                    "better": "Great teacher. Could we get a kiln tour next time?",
                },
            ),
            (
                1.9,
                {
                    "name": "Sam Whitfield",
                    "email": "sam.w@example.com",
                    "rating": 5,
                    "enjoyed": "Meeting the other regulars again.",
                    "source": "A friend",
                    "attended": 8,
                    "return": "2027-01-30",
                    "better": "Bigger aprons, please.",
                },
            ),
            (
                1.1,
                {
                    "name": "Ines Moreau",
                    "email": "ines.moreau@example.com",
                    "rating": 3,
                    "source": "Instagram",
                    "next": ["Wheel throwing", "Glazing"],
                    "attended": 1,
                    "return": "2027-03-06",
                    "wrong": "It was cold near the door, and the clay got too stiff to shape.",
                    "better": "A heater next to the door.",
                },
            ),
            (
                0.4,
                {
                    "name": "Aiko Tanaka",
                    "email": "aiko@example.com",
                    "rating": 5,
                    "enjoyed": "Mixing my own glaze.",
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
        design=sample.design,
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
        ages = sorted(days_ago for days_ago, _ in sample.responses)
        form.responses_seen_at = now - timedelta(days=ages[sample.new_responses])
        form.save(update_fields=["responses_seen_at"])
    return form
