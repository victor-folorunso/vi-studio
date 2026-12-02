# Vi Studio: product spec

Vi Studio is a full desktop IDE, not a prototype. It takes its behaviour from VS Code
(people already know its shortcuts and habits) and its look from wibro.
Every item below is a requirement unless marked **(later)**.

---

## 1. Window and app

- Frameless window with our own title bar: traffic lights, a **menu bar** (File, Edit, Selection,
  View, Go, Run, Terminal, Help) with keyboard access (Alt opens it), back/forward navigation
  buttons, a **command centre** search box in the middle (opens Quick Open; shows the folder name),
  layout toggles on the right (sidebar, panel, preview).
- **Activity bar** (left icon rail): Explorer, Search, Learn, Problems, Settings (cog at the bottom).
  The active one is highlighted; clicking it again collapses the sidebar.
- Resizable sidebar, editor area, preview panel and bottom panel. All sizes and visibility are remembered.
- **Session restore:** reopen the last folder with its open tabs, active tab, cursor and scroll
  positions, expanded tree folders, panel sizes, and terminal tabs (as fresh shells).
- **Hot exit:** unsaved edits are backed up every few seconds (app data dir) and restored after a
  crash or close; closing with unsaved files offers Save All / Don't Save / Cancel.
- Single instance: opening a `.vi` file or folder while Studio is running focuses the existing
  window and opens it there. Command-line args: `vistudio <folder|file>`.
- Drag files or folders from Windows Explorer onto the window to open them.
- Native dialogs for Open File, Open Folder, Save As. Notifications (toasts, bottom right) for
  info, warnings and errors, with actions.
- Light and dark themes (dark default, from wibro tokens); follows the system theme if chosen.
- Accessible: everything reachable by keyboard, visible focus rings, ARIA roles on trees/tabs/menus.
- Installer (Windows MSI/NSIS via Tauri bundle) that associates `.vi` files with Vi Studio.
- **(later)** Auto-update, macOS/Linux builds, telemetry (opt-in only).

## 2. Workspace and Explorer

- **Open Folder** (Ctrl+K Ctrl+O), **Open File** (Ctrl+O), **Open Recent** (Ctrl+R, a list of
  recent folders and files, removable), **Close Folder**, **New Window** (later), **Reveal in File
  Explorer** (Shift+Alt+R).
- Welcome page when no folder is open: New Project, Open Folder, Open File, Recent list, Start learning.
- **New Project** wizard: name + location → folder with `main.vi` (counter starter),
  `assets/`, `.gitignore` (`.vi/`), `README.md`. Templates: Blank, Counter, To-do, Tic-tac-toe.
- **Explorer tree** (VS Code behaviour):
  - Folders and subfolders, lazily loaded, sorted folders-first then name (natural sort).
  - Expand/collapse with click, arrows, Enter; **Collapse All** button; remembers expanded state.
  - Header actions: **New File**, **New Folder**, **Refresh**, **Collapse All**.
  - **Inline create and rename** (F2), with validation (empty, illegal characters, name exists).
  - **Delete** to the Recycle Bin (Delete key) with confirmation; Shift+Delete = permanent with
    a stronger confirmation.
  - **Cut / Copy / Paste / Duplicate** files and folders; **drag and drop** to move (Ctrl = copy);
    dropping files from Windows Explorer copies them in.
  - **Multi-select** (Ctrl/Shift+click) for delete, move, copy.
  - **Context menu:** New File, New Folder, Reveal in File Explorer, Open in Integrated Terminal,
    Find in Folder, Cut, Copy, Paste, Copy Path, Copy Relative Path, Rename, Delete, Open to the Side.
  - Type-to-filter (start typing in the tree highlights/filters matches).
  - File-type icons (vi, md, json, images, fonts, js/ts, folders open/closed, assets folder).
  - Decorations: an unsaved dot, error/warning colour and count on files and their parent folders
    (from the compiler).
  - **Live updates**: a filesystem watcher (Rust `notify` crate) refreshes the tree and reloads files
    changed outside Studio (if the file is unsaved in Studio: ask which version to keep).
  - Hidden by default: `.vi/`, `node_modules/`, `.git/` (setting: `files.exclude`).
  - Click = preview tab (italic, replaced by the next single-click); double-click or editing = pinned tab.
- **Open Editors** section (collapsible, above the tree): open files, with close buttons and unsaved dots.
- **Outline** section (collapsible, below the tree): containers, functions, variables of the active
  `.vi` file (from the language service), click to jump, follows the cursor.
- **Timeline** **(later)**: local history of saves per file, restore older versions.

## 3. Editor

- Monaco, one model per open file (undo history survives tab switches).
- Opens any text file: `.vi` with full Vi support; `.md`, `.json`, `.js/.ts`, `.css`, `.html`, `.txt`
  with Monaco's built-in languages. **Markdown preview** (Ctrl+Shift+V, side by side with Ctrl+K V).
  **Images** (png/jpg/gif/svg/webp) open in an image viewer tab with zoom. Binary or very large
  files (> 5 MB) show a message with "Open anyway".
- **Tabs:** preview vs pinned, unsaved dot, close / close others / close to the right / close saved
  / close all, reopen closed (Ctrl+Shift+T), Ctrl+Tab / Ctrl+PgUp/PgDn, drag to reorder, middle-click
  to close, overflow scrolling, tab context menu with Copy Path / Reveal in Explorer.
- **Split editor** (Ctrl+\\), up to 3 groups side by side, drag tabs between groups.
- **Breadcrumbs** above the editor: folder › file › container › attribute (from document symbols).
- Undo/redo, find/replace (regex, case, whole word, in selection), multi-cursor (Alt+click,
  Ctrl+Alt+↑/↓, Ctrl+D), column selection, move/copy line (Alt/Shift+Alt+↑/↓), delete line
  (Ctrl+Shift+K), toggle comment (Ctrl+/ → `<# … #>`), indent/outdent, go to line (Ctrl+G), go to
  symbol (Ctrl+Shift+O), go to bracket, fold/unfold (Ctrl+Shift+[ / ]), fold all, sticky scroll for
  container/function headers, minimap, word wrap (Alt+Z), zoom (Ctrl+= / Ctrl+-), whitespace render
  toggle, bracket pair colours, indent guides, auto-indent after `name:`, auto-close pairs and `<# #>`.
- **Save / Save As / Save All**; auto-save (off / after delay / on focus change); trim trailing
  whitespace and final newline on save (settings).
- Line endings and encoding shown in the status bar (LF/CRLF switchable; UTF-8).
- **Navigation history:** Alt+← / Alt+→ go back and forward across files and cursor positions.

## 4. IntelliSense (language service, `compiler/src/service`)

Contract and completion rules: `docs/ARCHITECTURE.md` §5. In the editor: completions with docs side
panel, hover, signature help, go to definition (F12, Ctrl+click), peek definition (Alt+F12), find
references (Shift+F12) and the references panel, rename (F2), document highlights, outline/
breadcrumbs, quick fixes (Ctrl+.), format document (Shift+Alt+F) and format on save (setting),
semantic colouring, colour swatches with a colour picker that writes `rgb(…)`, inlay hints **(later)**,
live diagnostics as you type.

## 5. Search

- **Search panel** (Ctrl+Shift+F): text or regex, match case, whole word, include/exclude globs,
  results grouped by file with line previews and match counts, click to open at the match.
  **Replace** and **Replace All** with a preview. Search runs in Rust (fast, respects `files.exclude`).
- **Quick Open** (Ctrl+P): fuzzy file finder with recent files first; `:line` jumps to a line,
  `@symbol` jumps to a symbol, `>` switches to the command palette.
- **Command palette** (Ctrl+Shift+P): every command, with its shortcut and recently used first.

## 6. Problems, output and terminal (bottom panel)

- **Problems** tab: all diagnostics across open files (and the whole project when it compiles),
  grouped by file, filterable by severity and text, click to jump. Count badge.
- **Output** tab: channels "Preview (Expo)", "Vi Compiler", "Studio".
- **Terminal** tab: real shells via ConPTY (`portable-pty`); multiple terminals with a list, split
  terminal, rename, kill, clear; default shell PowerShell (cmd / Git Bash selectable); starts in
  the project folder; links clickable; copy/paste (Ctrl+C with a selection = copy, Ctrl+V = paste);
  Ctrl+` toggles; resizes with the panel; restarts on session restore.
- Panel can be maximised, moved to the right **(later)**, hidden.

## 7. Preview

As `docs/PLAN.md` and `docs/ARCHITECTURE.md` §4 describe: auto-start with the project (setting),
phone frame with device skins, rotate, reload, zoom, open in browser, QR for Expo Go with LAN/tunnel,
last-good build kept on errors, error overlay with "go to problem", preview log in Output.
**Run menu:** Start/Stop/Restart Preview, Open on Phone (QR), Export Expo Project… (copies a clean
standalone Expo project to a folder), Build Android/iOS with EAS **(later)**.

## 8. Learn

The 29 lessons in `docs/learn` (see `index.json`): sidebar list with progress, reader tabs,
Previous/Next, coloured Vi code blocks with Copy and **Try it** (playground tab + live preview),
"Start learning" on the welcome page, Help → Learn Vi. Hover docs link to the relevant lesson.

## 9. Settings and keybindings

- **Settings UI** (Ctrl+,): searchable, grouped (Editor, Files, Preview, Terminal, Appearance), with
  a "Edit as JSON" option; stored in the app config dir; per-project overrides in `.vistudio/settings.json` **(later)**.
- **Keyboard Shortcuts** editor (Ctrl+K Ctrl+S): list, search, rebind, reset; defaults match VS Code.

## 10. Status bar

Left: branch **(later)**, errors/warnings count (→ Problems), preview state (→ Run menu).
Right: Ln/Col (→ go to line), selection count, indentation (Spaces: 2), encoding, line endings,
language mode (click to change), notifications bell.

## 11. Source control (later)

Git panel: changes, stage/unstage, commit, branch switch, diff editor, gutter change markers.
