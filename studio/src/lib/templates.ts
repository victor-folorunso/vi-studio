/**
 * The project templates (folders in `templates/<id>/`, bundled with Studio). Each is a small
 * multi-file app in `src/`: main.vi, config.vi, and its screens / components / data in their own files.
 * Used by the New Project dialog and the Explorer's empty-folder panel.
 */
export interface ProjectTemplate {
  id: string;
  label: string;
  icon: string;
  desc: string;
  /** Files it starts with, shown as a hint. */
  files: string;
}

export const TEMPLATES: ProjectTemplate[] = [
  { id: 'blank', label: 'Blank', icon: 'ti-file', desc: 'One welcome card. Start from scratch.', files: 'src/main.vi · src/config.vi' },
  { id: 'counter', label: 'Counter', icon: 'ti-plus-minus', desc: 'A tally with a goal and round buttons.', files: 'src/main.vi · counter.vi · theme.vi · components/' },
  { id: 'todo', label: 'To-do', icon: 'ti-list-check', desc: 'Tasks you add, tick off and swipe away.', files: 'src/main.vi · tasks.vi · theme.vi · components/' },
  { id: 'tictactoe', label: 'Tic-tac-toe', icon: 'ti-grid-3x3', desc: 'Two players, a board and a scoreboard.', files: 'src/main.vi · game.vi · theme.vi · components/' },
  { id: 'comet', label: 'Comet Glide', icon: 'ti-comet', desc: 'Tap to fly a comet through gates of light.', files: 'src/main.vi · world.vi · play.vi · components/' },
  { id: 'tripbuddy', label: 'Trip Buddy', icon: 'ti-plane', desc: 'A big travel app: tabs, maps, live weather and rates, themes, three languages, a game.', files: 'src/main.vi · trips.vi · money.vi · pages/ · screens/ · js/' },
];

export const DEFAULT_TEMPLATE = 'blank';
