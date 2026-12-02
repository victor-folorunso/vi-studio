# Comments and naming

Multi-line and single-line comments use the same syntax:

```vi
<# 
  This is a multi-line comment.
  It can span multiple lines.
#>

<# This is a single-line comment #>
```

## Naming Conventions

Vi follows Python-style naming conventions:
- **snake_case** for variables, functions, and container names
- **lowercase** for built-in keywords

Examples: `main_screen`, `task_list`, `add_task()`, `user_profile`

## Try it

Press **Try it** to run an example in the phone, then change it.

### Comments and snake_case names

```vi
<# A greeting card.
   Comments are ignored by Vi. #>
main greeting_card:
  color: blue[50]
  align_children: center
  children: [greeting_text]

  <# names use snake_case #>
  greeting_text:
    text_content: "Hello from Vi!"
    text_font_size: 22
```
