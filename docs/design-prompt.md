Design the full interface for Plainform (working name), a web app where you build a form by typing it like a document, publish it, share a link and read the responses. It is a simplified take on Tally.

## Who uses it
- **Owners** run small businesses, courses or events. They want a form ready in a few minutes and are not technical.
- **Respondents** open a link, usually on a phone, and have no account.

## Direction
- The page is the product. The editor should feel like writing on a clean page, with controls appearing only when needed.
- The form in the editor and the published form look the same: same type, spacing and fields.
- Make it calm, precise and friendly, with its own identity. Do not reuse Tally's logo, its asterisk, its blue, or the Inter font.
- Use one accent colour, for the main action, focus and selected answers. Pick one or two typefaces from Google Fonts.
- Avoid gradients, decorative illustrations, oversized rounded cards and marketing sections.
- Light theme only. Text contrast meets WCAG AA, focus is always visible, and touch targets on the public form are at least 44px.

## Screens
Design desktop at 1440px. Also design the public form, login and forms list at 390px.

**1. Log in and sign up.** Email and password. One sentence says what the product does. Log in also has a "Try the demo account" button. Show a wrong-password error.

**2. My forms.** A list with title, status (Draft, Published, Closed), number of responses and last edited. A "New form" button. A row menu with Copy link, Close form or Reopen form, and Delete. Also show the empty state for a new user and the delete confirmation.

**3. Editor.** This is the most important screen.
- Top bar: back to My forms, form title, Edit and Responses tabs, save status, Preview, Share, Publish.
- Page: a large title, then blocks in a column about 700px wide, ending with a Submit button that is inactive here.
- Blocks: text, headings 1 to 3, divider, and seven question types: Short answer, Long answer, Multiple choice, Checkboxes, Number, Email, Date.
- A question is one block: an editable title, a "required" toggle beside it, and the answer field below. Typing in the answer field sets its placeholder. Choice questions list editable options and an "Add option" row.

Show these states:
- a new, empty form with a hint about typing `/`
- a filled form
- the `/` menu open and filtered, grouped into Questions and Text, with one item highlighted
- a hovered block with `+` and a drag handle in the left margin
- a block being dragged, with a line showing where it will land
- the handle menu: Required, Turn into, Duplicate, Delete
- the text toolbar: bold, italic, underline, link
- save status: Saving, Saved, Couldn't save (with Retry)
- published with unpublished changes, where the button reads "Publish changes"
- a failed publish, with the problem marked on its block: "Add a title to this question"
- a notice that the form was changed in another tab, with a Reload button

**4. Preview.** The public form with a slim bar: "Preview. Answers aren't saved." and "Back to editor".

**5. Share.** A small dialog that opens after publishing and from the Share button. It has the link, Copy link (with a copied state), Open form, and a switch for accepting responses.

**6. Responses.** A table with a submitted date and one column per question. Long answers are cut to one line. Clicking a row opens the full response in a side panel with Delete. There is a "Download CSV" button and paging. Columns for removed questions are marked "Removed". Also show the empty state, which offers Copy link.

**7. Public form.** One column, no app navigation, and a small "Made with Plainform" at the bottom. Show it empty, partly filled with focus and selected answers visible, with errors under fields, while submitting, and after a failed submission with the answers kept. Then show the thank-you page, the closed form ("This form is closed") and the not-found page.

## Sample content
Use this form everywhere, so the screens tell one story.

**Pottery workshop feedback**
Thanks for joining us on Saturday. This takes about two minutes.
1. What's your name? (Short answer)
2. Your email (Email, required)
3. How did you hear about us? (Multiple choice, required: A friend, Instagram, Walked past the studio)
4. What would you like to try next? (Checkboxes: Wheel throwing, Glazing, Hand building)
5. How many workshops have you attended? (Number)
6. When would you like to come back? (Date)
7. Anything we could do better? (Long answer)

Write realistic answers from six invented people for the responses table. Other forms in the list: "Summer open day RSVP" (Closed, 48 responses) and "Glaze order" (Draft).

## Wording
Use short, plain English in sentence case. Buttons name the action. Errors say what to do next.

## What to deliver
We will rebuild this in React with plain CSS, so please provide:
1. Every screen and state above as HTML and CSS, with a clear name for each.
2. One set of CSS variables for colours, type sizes, spacing, corner radius, borders and shadows. The screens must use only these.
3. A component sheet with default, hover, focus, disabled and error states: buttons, text field, long answer field, option, checkbox, date field, menu, dialog, switch, status label, table row, side panel, notice.
4. Lucide icons only, each listed by name.

Start with the filled editor and the public form at 390px. They set the style for the rest.
