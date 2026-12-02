---
status: accepted
---

# A Recipe can have no Ingredients

The Recipe editor saves whatever makes sense: a row with no Item, an amount of 0, or a chance of 0% is left out. So a player can end up with every Ingredient row left out, and some Recipes really have none, such as a cobblestone generator or a pump that draws water. A Recipe needs a Machine and at least one Output, but it can have no Ingredients. Running it needs no Input.

## Considered Options

- **Refuse to save until an Ingredient remains**, as for Outputs. Rejected. It blocks a real kind of Recipe for no reason other than the old URL decoder.

## Consequences

- The v1 URL decoder accepts a Recipe whose Ingredients list is empty. It used to reject one. Old URLs still open (ADR-0004). Once a URL holds a Recipe with no Ingredients, the rule can't come back without breaking that URL.
