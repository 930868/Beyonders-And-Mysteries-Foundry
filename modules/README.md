# Module layout

## Actors

- `actor/models/` contains actor data models.
- `actor/features/` contains reusable rules and behavior, grouped by domain: `combat`, `integrity`, `inventory`, `mysticism`, `powers`, `progression`, `rolls`, and `social`.
- `actor/*Sheet.js` contains the actor sheet controller and connects page actions to those feature modules.

## Items and shared systems

- `item/sheets/` contains item sheet controllers.
- `models/` contains item data models and shared model helpers.
- `rolls/` contains the general roll flow, roll math, and extended roll handling.
- `sheets/` contains shared sheet UI helpers such as scroll and fold state.

## Templates

- Actor page shells live in `templates/actor/<actor-type>/sheet.hbs`.
- Each actor page lives in `templates/actor/<actor-type>/sections/` and is registered in that sheet controller's `PARTS.form.templates` list.
- Item sheets live in `templates/item/<item-type>/sheet.hbs`; their paths are registered by the matching controller in `item/sheets/`.

When moving a module or template, update its imports and its registration path in `main.js` or the matching sheet controller.
