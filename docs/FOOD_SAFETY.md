# Food safety boundaries

## Initial scope

Only packaged food is in scope. Cooked food is excluded. The app must not represent a listing, donor, NGO, volunteer, image, OCR result or AI suggestion as proof that food is safe.

## Deterministic fail-closed principles

- Missing, unreadable, contradictory or unconfirmed critical facts block publication or allocation.
- Expired food is ineligible.
- A use-by date and a best-before date are different concepts and must remain separately represented.
- Packaging integrity, storage history, temperature (where relevant), allergen declarations and category-specific constraints require human-confirmed inputs and an approved policy.
- Suspected tampering, contamination, damage, unsafe storage or a safety report blocks allocation pending authorized review.
- AI and OCR may suggest field values only. Donor/human confirmation is required; suggestions never override labels, rules or inspection.
- Unknown category, unknown storage requirement or unavailable required temperature evidence must not be treated as safe by default.

## Not yet configured

The following require a qualified food-safety/legal reviewer and product-owner approval before code is written:

- Category-specific accepted foods and prohibited categories.
- Shelf-life handling for use-by and best-before labels.
- Minimum remaining time and distribution buffer by category.
- Temperature ranges, measurement method, acceptable evidence and excursion handling.
- Packaging damage/contamination rejection taxonomy.
- Allergen capture, cross-contact information and recipient communication.
- Minimum practical split size and quantity tolerances.
- Inspection and rejection workflow, including quarantine/disposal responsibility.
- Incident escalation and recall/traceability process.

No numeric threshold is invented in this foundation. A missing approved rule must block the affected operation rather than silently allow it.
