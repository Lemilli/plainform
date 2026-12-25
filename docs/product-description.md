# Plainform: product description

## What it is

Plainform is a form builder for people who run small businesses, courses or events. You write a form the way you write a document, publish it and send a link. People answer on any device without an account, and you read the answers in a table or download them as CSV.

It is a simplified version of Tally.

## How it works

1. Sign up, or use the demo account.
2. Start from a blank page or a template. Type like in a document, and press `/` to add a question.
3. Choose a design: colour, background, font, and all questions on one page or one at a time.
4. Preview it, then publish it.
5. Share the link.
6. Read the responses as a table or a summary with charts, or download them.

You can keep editing after publishing. Changes stay private until you publish again, and the link stays the same.

## Which features I chose, and why

I started from one question: what does it take for someone to get a real answer from a real person? Everything on that path is in. Everything else is out.

- **A document editor instead of a panel builder.** This is what makes Tally feel different, so it got the most time. It was also the main risk, so it was built first.
- **Ten question types:** short answer, long answer, multiple choice, checkboxes, dropdown, rating, opinion scale, number, email and date. They cover most feedback, sign-up and order forms.
- **Templates.** Six ready-made forms, because an empty page is the hardest place to start.
- **Designs.** Owners pick from colours, backgrounds and fonts that work together. Every combination passes the same contrast check, so nobody can make a form that is hard to read.
- **One question at a time.** An optional layout that suits phones. It moves on after a tap and shows progress.
- **Answer summary.** Averages and charts per question, so owners see the result without a spreadsheet.
- **Preview and explicit publishing.** Nobody sees half-finished changes.
- **Responses that survive edits.** If you rename or remove a question, earlier answers stay readable. Removed questions are marked.
- **Autosave that doesn't lose work.** It retries after a lost connection, and warns you if the form changed in another tab.
- **Closing a form, deleting a response, CSV export.** Small features that owners need soon after the first answer arrives.

Before building, I used Tally as a guest and noted what to copy and what to avoid. For example, pressing Enter after a multiple choice title in Tally adds a loose line of text above the options. In Plainform it takes you to the first option. The notes are in [tally-research.md](tally-research.md).

## What I left out

- **Payments and plans**, as the assignment asked.
- **Conditional logic.** Valuable, but it needs its own editor and a lot of testing.
- **File uploads.** They need storage and protection against abuse.
- **Email verification, password reset and notifications.** They need an email provider. For now, a forgotten password can't be recovered.
- **Logos, integrations and teams.** Not needed to show that the idea works.

## Known limits

- The live version uses free hosting. After 15 quiet minutes it goes to sleep, and the next visitor waits up to a minute. The free database expires 30 days after it was created.
- Rate limits are counted per server process and start again after a restart.
- Everyone who uses the demo account shares it and can see each other's forms. The sample forms come back if they are deleted, after the next restart.

## What I would add next

1. **Email notifications and password reset**, because owners need to know when an answer arrives.
2. **Conditional logic**, the most common reason to outgrow a simple form.
3. **File uploads.**
4. **A logo and a custom thank-you page**, so a form feels like part of the business.
5. **A QR code and a way to place a form on a website.**
