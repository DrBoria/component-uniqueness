# same-handlers

Both components wire the same three handlers (`onSubmit` on the form,
`onChange` on the input, `onClick` on the button) and render the same elements.
The button's label differs, so structure's text rule disagrees — behaviour
agrees on every authored handler and on the interactive tags.
