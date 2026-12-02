# Imports: one app, many files

> **Note:** URL imports are not supported yet; files in your project are.

A small example fits in one file. A real app reads better when each file does one job,
the way every Vi Studio template is laid out:

```
my-app/
  main.vi              the main screen: imports the rest and puts it together
  config.vi            app name, icon, splash screen, store id
  theme.vi             colours (and other values) used everywhere
  tasks.vi             the data, and the functions that change it
  components/
    header.vi          one piece of the screen per file
    task_row.vi
  assets/              icon.png, splash.png and your images
```

Bring in what a file needs with `import` or `from … import …`. Paths start at the project
folder; `\` and `/` both work, and `.vi` may be left out.

```vi
<# main.vi #>
import config.vi
from theme.vi import page
from tasks.vi import tasks
from components/header.vi import header
from components/task_row.vi import task_row

main home:
  color: page
  children: [header, task_row(tasks)]
```

```vi
<# components/header.vi #>
from theme.vi import *
from tasks.vi import summary

header:
  width: max
  children: [title, summary_line]

  title:
    text_content: "My tasks"
    text_font: bold
    text_font_size: 32
    text_color: ink

  summary_line:
    text_content: summary()
    text_color: muted
```

- `from file.vi import a, b` brings in the named containers, functions and variables
  (each must exist in that file). Naming them shows at a glance where things come from.
- `from file.vi import *` and `import file.vi` bring in everything in the file. `import config.vi`
  is the usual way to bring in the app's settings.
- Every file imports what **it** uses: `components/header.vi` imports `theme.vi` itself, even
  though `main.vi` does too. A file never sees names it did not import.
- An imported file can import other files. A name may be defined in only one file.
- Only the file you run picks the entry: a `main` in an imported file is ignored. In a project
  that is `main.vi`; the other files need no `main`.
- Errors inside an imported file are shown in that file, and **Go to Definition** jumps to it.
- Renaming or moving a file in the Explorer updates the import lines that point at it.

## Importing

### File Imports

```vi
<# Import specific containers/functions #>
from file.vi import container_name
from file.vi import function_name

<# Import everything #>
from file.vi import *

<# Import entire file #>
import file.vi
```

### URL Imports

Vi supports importing directly from URLs:

```vi
from "https://example.com/components.vi" import button_component
import "https://example.com/utils.vi"
```

All local import paths are relative to the project root directory.

### Splitting an app into files

Real apps keep each job in its own file: `config.vi` for the settings, a data file for the
variables and the functions that change them, `theme.vi` for colours, and one file per piece of
the screen in `components/`. `main.vi` imports them and puts the screen together. See
[more.md](more.md#projects-with-several-files) and the templates in [examples.md](examples.md).
