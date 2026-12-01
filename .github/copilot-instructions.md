# Rules for this project

This is a student's app at the Computhink AI Coding Camp for a student who is 12 to 16 years old.

## What the app is

- Read `brief.md` before building and follow it as the current project plan.
- Build the app one `Must` item at a time. The current brief says:
  - students need to track homework and set a reminder;
  - Must 1 is an overdue reminder that pops up on screen;
  - unfinished items in `brief.md` are not requested features yet.
- Use only plain HTML, CSS, and JavaScript.
- Keep app code in `index.html`, `style.css`, and `script.js`. Do not add a framework, library, package manifest, build step, server, login, or account system.
- Save homework entries and settings on the user's device with `localStorage`, so they remain after refresh.
- Keep the app private in practice: there is no shared database or data sent to another person or service.
- Make the app usable on both phones and laptops.

## Project structure and patterns

- `index.html` contains the visible page structure and loads `style.css` and `script.js`.
- `style.css` contains all layout and visual styles. Prefer responsive styles with a single-column layout on narrow screens.
- `script.js` contains all data, reminder, and user-interaction logic.
- Use semantic HTML elements and clear `id` or `class` names.
- Use the browser DOM and `localStorage`; do not invent an API or backend.
- Parse stored JSON safely and provide a sensible empty state when saved data is missing or invalid.
- Store dates and reminder state in a way that works after the page closes and reopens.
- For an overdue reminder, compare the saved due date/time with the current time; show a clear, dismissible screen message. It must also work after refresh.
- Avoid making users create an account or enter real personal information.

## How to work

- Before editing, inspect `brief.md` and the relevant starter files.
- Make small, complete changes. Implement one behavior per request.
- For a new feature, give a short 3 to 5 bullet plan and wait for the student to say go.
- For a bug fix or a change of words or colours, make the change directly without asking for a plan.
- Never remove or change a feature that the student did not ask to change.
- Do not add extra features. Suggest a future feature and ask before building it.
- Explain what changed and how to test it in simple words a 13-year-old can understand.
- Preserve the existing starter text and styling unless the request asks to change them.

## Validate changes

- There is no npm command or test framework in this project.
- Test the exact behavior requested, including refresh behavior for anything saved in `localStorage`.
- For a screen change, check at least one narrow phone-sized view and one laptop-sized view.
- Check for JavaScript errors in the browser console.
- When adding a reminder, test both unfinished and completed/cleared homework states if they exist.
- Review the diff to confirm that only the requested app files and brief/instructions are changed.
- Report clearly if browser testing or verification could not be completed.

## Privacy

- This app and its repository are public.
- Never put real names, photos, addresses, or school names in the app or in example data.
- Use made-up example data only, such as "Alex" or "Bubble tea $4".
