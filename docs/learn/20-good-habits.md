# Errors and good habits

- **One job per file.** `config.vi` for settings, `theme.vi` for colours, a data file
  (`tasks.vi`, `game.vi`) for the variables and the functions that change them, and one file per
  piece of the screen in `components/`. `main.vi` stays short: imports, then the main container.
- **Colours in one place.** Name them once in `theme.vi` (`violet = rgb(109, 74, 255)`) and use
  the names everywhere. Changing the look of the app is then a one-line edit.
- **Data apart from looks.** A data file has no containers; a component file has no data of its own.
  Then you can change how a task looks without touching how tasks are stored.
- **Nest what belongs to one parent** (lesson **Scope**), keep shared pieces at the top level of
  their file.
- **Name things for what they are**: `task_row`, `score_card`, `add_task()`.
- **A comment at the top of each file** saying what it holds helps you, and anyone reading.

## Error Handling

The Vi compiler reports errors when it cannot interpret your code or when structural issues occur.

**Scope Errors:** Accessing non-existent containers or referencing private containers incorrectly.

**Layout Errors:** Invalid dimension values or missing required dimensions.

**Attribute Errors:** Missing required attributes for a specified `type`, or invalid attribute values.

**Path Errors:** Incorrect asset or import paths (must be relative to project root).

**Structural Errors:** Missing `main` container in `main.vi` or circular dependencies.

When the compiler is uncertain about your intent, it reports an error with context rather than making assumptions. Add comments to clarify intent when needed.

## Best Practices

1. **Use descriptive names** - `task_list` not `tl`
2. **Comment complex logic** - help the compiler understand your intent
3. **Keep functions small** - one responsibility per function
4. **Group related containers** - organize by feature
5. **Use parameterized containers for reuse** - instead of copy-pasting container definitions
6. **Leverage repeat_by** - instead of manually creating repeated elements
7. **Explicit is better than implicit** - when uncertain, be verbose
8. **Consistent paths** - always use paths relative to project root

## Try it

Press **Try it** to run an example in the phone, then change it.

### Small named pieces, nested where they are used

```vi
<# Shows one user's card #>
user_card(user):
  height: 12
  color: blue[50]
  text_content: "{user.name}, {user.age}"

alice = {name: "Alice", age: 25}
bob = {name: "Bob", age: 31}

main main_screen:
  children: [title, user_card(alice), user_card(bob)]

  title:
    height: 10
    text_content: "Team"
    text_font: bold
    text_font_size: 22
```
