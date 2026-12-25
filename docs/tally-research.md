# Tally research

Source: hands-on use of the guest builder at `tally.so/create` on 25 December 2026, plus Tally's public help pages.
The form was previewed but not published, so the share, submissions and closed-form notes come from the help pages, not from use.

## How the editor works

| Behaviour seen | Our decision |
|---|---|
| The title comes first. Enter starts the form. | Same |
| An empty line shows "Type '/' to insert blocks". | Same idea, our own wording |
| `/` opens a grouped list under the cursor. Typing filters it, Enter inserts. | Same |
| Inserting a question puts the cursor in its title. | Same |
| The question title is edited in place, and the input sits under it. | Same |
| Typing inside the answer field sets its placeholder. | Same |
| An asterisk next to the title toggles "required". New questions are required. | Same |
| Hovering a block shows delete, `+` and a drag handle on its left. | `+` and handle only; delete moves into the handle menu |
| The handle menu has Required, Delete, Duplicate, Turn into and more. | Those four only |
| In options, Enter adds the next one. Enter on an empty option leaves the list. | Same |
| Selecting text shows bold, italic, underline, colours and link. | Bold, italic, underline, link |
| The Submit button is always shown at the end and is inactive in the editor. | Same |

## Problems we should avoid

1. **Enter after a choice question's title adds a plain text line between the title and its options.** Typed options became loose paragraphs. In ours, Enter moves to the first option.
2. **Opening the `+` dialog and pressing Escape left an empty block behind.** It showed up as a gap in the preview. In ours, cancelling changes nothing.
3. **A title and its input are separate blocks, so other content can get between them.** In ours, a question is one block.

## Preview and filling in

- Preview looks almost identical to the editor and works fully, with a "Back to editor" button. Tally's help says preview answers are not saved.
- Errors appear under each field after pressing Submit: "Please select an option", "Please enter a value", "Please enter a valid email". Focus moves to the first problem.
- Submitting leads to a centred thank-you page.

## Owner screens (from the help pages)

- A published form has Submissions, Insights, Share and Settings tabs.
- Submissions are a table, newest first, one column per question. Each row can be opened or deleted.
- "Download CSV" appears only when there are submissions.
- A form can be closed by hand, and respondents then see a closed message.
- The pages do not say what happens to old answers when a question is edited or removed. Our contract defines this.

## Measurements

Inter font. Question title 20px/25px, weight 600. Body 16px/24px. Text colour `rgb(55, 53, 47)`. Content column 700px. Inputs about 320px wide and 36px high.
These describe proportions only. Our visual identity should be our own.

## Sources

- https://tally.so/create
- https://tally.so/help/form-submissions
- https://tally.so/help/form-settings
- https://tally.so/help/embed-your-form
- https://tally.so/help/faq
