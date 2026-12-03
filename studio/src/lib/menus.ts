import { isWeb } from './tauri';

/** Menu bar contents: command ids (labels and shortcuts come from the registry). '-' = separator. */
export const MENUS: Array<{ label: string; items: string[] }> = [
  {
    label: 'File',
    items: ['file.newFile', 'file.newFolder', 'file.newProject', '-', ...(isWeb ? ['file.openFolder', 'file.openRecent', 'file.upload', 'file.download'] : ['file.openFile', 'file.openFolder', 'file.openRecent']), '-', 'file.save', 'file.saveAs', 'file.saveAll', '-', 'view.settings', 'view.keybindings', '-', ...(isWeb ? [] : ['file.revealActive']), 'file.closeEditor', 'file.closeFolder', ...(isWeb ? [] : ['-', 'file.exit'])],
  },
  {
    label: 'Edit',
    items: ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', '-', 'edit.find', 'edit.replace', '-', 'edit.findInFiles', 'edit.replaceInFiles', '-', 'edit.toggleComment', 'edit.blockComment', 'edit.format'],
  },
  {
    label: 'Selection',
    items: ['sel.all', 'sel.expand', 'sel.shrink', '-', 'sel.copyLineUp', 'sel.copyLineDown', 'sel.moveLineUp', 'sel.moveLineDown', 'sel.deleteLine', '-', 'sel.cursorAbove', 'sel.cursorBelow', 'sel.addNext', 'sel.allOccurrences'],
  },
  {
    label: 'View',
    items: ['view.commandPalette', 'view.quickOpen', '-', 'view.explorer', 'view.search', 'view.learn', 'view.problems', 'view.output', 'terminal.toggle', '-', 'view.toggleSidebar', 'view.togglePanel', 'view.togglePreview', 'view.maximizePanel', '-', 'view.split', 'view.markdownPreview', '-', 'view.toggleMinimap', 'view.wordWrap', 'view.whitespace', 'view.stickyScroll', '-', 'view.zoomIn', 'view.zoomOut', 'view.zoomReset', 'view.theme'],
  },
  {
    label: 'Go',
    items: ['go.back', 'go.forward', '-', 'view.quickOpen', 'go.line', 'go.symbol', '-', 'go.definition', 'go.peekDefinition', 'go.references', 'go.rename', 'go.quickFix', '-', 'go.bracket', 'go.nextProblem', 'go.prevProblem', '-', 'go.foldAll', 'go.unfoldAll'],
  },
  {
    label: 'Run',
    items: ['run.start', 'run.stop', 'run.restart', 'run.reload', '-', 'run.qr', 'run.browser', 'run.tunnel', '-', 'run.export', 'run.eas'],
  },
  {
    label: 'Terminal',
    items: ['terminal.new', 'terminal.split', 'terminal.toggle', '-', 'terminal.rename', 'terminal.clear', 'terminal.kill', '-', 'terminal.selectShell'],
  },
  {
    label: 'Help',
    items: ['help.welcome', 'help.learn', 'view.commandPalette', 'view.keybindings', '-', 'help.about'],
  },
];
