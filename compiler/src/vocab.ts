/**
 * The Vi vocabulary: every built-in word the language knows, with short docs.
 * The single source of truth for highlighting (Studio's tokenizer), IntelliSense
 * (completions, hover, colour swatches), and the compiler's attribute checks.
 *
 * Grown from the original VS Code extension (legacy vi_ide/vscode-vi/syntaxes/vi.tmLanguage.json)
 * plus docs/language/attributes.md and wiki.md. Add new words HERE.
 *
 * The runtime (runtime/src) can't import the compiler (it ships inside user apps), so it keeps
 * its own copy of COLOR_PALETTE; keep the two identical.
 */

export interface VocabEntry {
  name: string;
  doc: string;
}

// ── Colours ──────────────────────────────────────────────────────────
// Apple-style palette: shade 500 is the iOS system colour (blue = #007AFF), lighter shades mix with white,
// darker with black; gray follows the iOS system gray ramp. Keep identical to runtime/src/attrs/palette.ts.
// `red` alone = shade 500. `white` and `black` have no shades.
export const COLOR_SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

export const COLOR_PALETTE: Record<string, Record<number, string>> = {
  red: { 50: '#FFEFEE', 100: '#FFDCDA', 200: '#FFB8B4', 300: '#FF938D', 400: '#FF665E', 500: '#FF3B30', 600: '#E0342A', 700: '#BF2C24', 800: '#9E251E', 900: '#7A1C17' },
  pink: { 50: '#FFEEF1', 100: '#FFD9E0', 200: '#FFB3C2', 300: '#FF8CA2', 400: '#FF5B7A', 500: '#FF2D55', 600: '#E0284B', 700: '#BF2240', 800: '#9E1C35', 900: '#7A1629' },
  purple: { 50: '#F9F1FC', 100: '#F1E0F9', 200: '#E2C1F3', 300: '#D3A0ED', 400: '#C178E5', 500: '#AF52DE', 600: '#9A48C3', 700: '#833EA7', 800: '#6D338A', 900: '#54276B' },
  blue: { 50: '#EBF4FF', 100: '#D1E7FF', 200: '#A3CFFF', 300: '#73B6FF', 400: '#3897FF', 500: '#007AFF', 600: '#006BE0', 700: '#005CBF', 800: '#004C9E', 900: '#003B7A' },
  green: { 50: '#EFFBF2', 100: '#DAF5E1', 200: '#B6EBC3', 300: '#8FE0A4', 400: '#61D37E', 500: '#34C759', 600: '#2EAF4E', 700: '#279543', 800: '#207B37', 900: '#19602B' },
  yellow: { 50: '#FFFBEB', 100: '#FFF6D1', 200: '#FFEDA3', 300: '#FFE373', 400: '#FFD738', 500: '#FFCC00', 600: '#E0B400', 700: '#BF9900', 800: '#9E7E00', 900: '#7A6200' },
  orange: { 50: '#FFF7EB', 100: '#FFECD1', 200: '#FFD9A3', 300: '#FFC573', 400: '#FFAC38', 500: '#FF9500', 600: '#E08300', 700: '#BF7000', 800: '#9E5C00', 900: '#7A4800' },
  gray: { 50: '#F9F9FB', 100: '#F2F2F7', 200: '#E5E5EA', 300: '#D1D1D6', 400: '#AEAEB2', 500: '#8E8E93', 600: '#636366', 700: '#48484A', 800: '#3A3A3C', 900: '#1C1C1E' },
  white: { 500: '#FFFFFF' },
  black: { 500: '#000000' },
};
/** `grey` is accepted as a spelling of `gray`. */
export const COLOR_ALIASES: Record<string, string> = { grey: 'gray' };
export const COLOR_NAMES = [...Object.keys(COLOR_PALETTE), ...Object.keys(COLOR_ALIASES)];

/** Hex for a colour word and optional shade, or null if unknown. */
export function colorHex(name: string, shade?: number): string | null {
  const key = COLOR_ALIASES[name] ?? name;
  const shades = COLOR_PALETTE[key];
  if (!shades) return null;
  return shades[shade ?? 500] ?? null;
}

// ── Value words ──────────────────────────────────────────────────────
export const SPECIAL_VALUES: VocabEntry[] = [
  { name: 'max', doc: 'Fill the whole parent dimension.' },
  { name: 'auto', doc: 'Size to fit the content.' },
  { name: 'min', doc: 'As small as possible.' },
  { name: 'center', doc: 'Centred.' },
  { name: 'centre', doc: 'Centred (British spelling).' },
  { name: 'left', doc: 'Left edge.' },
  { name: 'right', doc: 'Right edge.' },
  { name: 'top', doc: 'Top edge.' },
  { name: 'bottom', doc: 'Bottom edge.' },
  { name: 'middle', doc: 'Middle (position).' },
];
export const SHAPES: VocabEntry[] = [
  { name: 'square', doc: 'Sharp corners (default).' },
  { name: 'circle', doc: 'Fully round.' },
  { name: 'sqircle', doc: 'Rounded square.' },
  { name: 'cube', doc: '3D shape (not supported yet).' },
];
export const TYPES: VocabEntry[] = [
  { name: 'button', doc: 'Tappable button.' },
  { name: 'link', doc: 'Text link.' },
  { name: 'input', doc: 'Text field. Its text is readable as `name.text_content`.' },
  { name: 'icon', doc: 'An icon; set `icon:`.' },
  { name: 'search_bar', doc: 'Search field with an icon.' },
  { name: 'scroller', doc: 'Scrollable area.' },
];
export const DIRECTIONS: VocabEntry[] = [
  { name: 'row', doc: 'Left to right.' },
  { name: 'column', doc: 'Top to bottom.' },
];
export const FONTS: VocabEntry[] = [
  { name: 'bold', doc: 'Bold text.' },
  { name: 'italic', doc: 'Italic text.' },
];
export const ICONS = [
  'plus', 'add', 'trash', 'delete', 'check_circle', 'circle_outline', 'close', 'settings', 'home',
  'back', 'forward', 'arrow_back', 'arrow_forward', 'search', 'menu', 'star', 'heart', 'share',
  'edit', 'camera', 'image', 'info', 'warning', 'error', 'check', 'refresh', 'send', 'lock',
  'person', 'notification',
];

// ── Built-in functions ───────────────────────────────────────────────
export interface BuiltinEntry extends VocabEntry {
  signature: string;
  params: string[];
  /** Monaco snippet inserted on completion. */
  snippet: string;
}
export const BUILTINS: BuiltinEntry[] = [
  { name: 'print', signature: 'print(value, …)', params: ['value'], snippet: 'print(${1:value})', doc: 'Show a line of text in the console. Several values are joined with spaces. A console program (`main run():`) shows only what it prints.' },
  { name: 'visit', signature: 'visit(url)', params: ['url'], snippet: 'visit("${1:https://}")', doc: 'Open a web page in the browser.' },
  { name: 'play', signature: 'play(sound)', params: ['sound'], snippet: 'play(${1:sound})', doc: 'Play a sound once, e.g. `play(\\\\assets\\\\jump.mp3)`. Several sounds can play at once.' },
  { name: 'wait_sec', signature: 'wait_sec(seconds)', params: ['seconds'], snippet: 'wait_sec(${1:1})', doc: 'Pause this function for some seconds. Makes the function run in the background.' },
  { name: 'random', signature: 'random(number in range(min, max))', params: ['number in range(min, max)'], snippet: 'random(number in range(${1:1}, ${2:100}))', doc: 'A random whole number from min up to (not including) max.' },
  { name: 'range', signature: 'range(start, end)', params: ['start', 'end'], snippet: 'range(${1:0}, ${2:10})', doc: 'The numbers from start up to (not including) end.' },
  { name: 'length', signature: 'length(array)', params: ['array'], snippet: 'length(${1:items})', doc: 'Number of items in an array (or characters in a string).' },
  { name: 'go_to', signature: 'go_to(screen)', params: ['screen'], snippet: 'go_to(${1:screen})', doc: 'Navigate to another screen (a top-level container).' },
  { name: 'go_back', signature: 'go_back()', params: [], snippet: 'go_back()', doc: 'Go back to the previous screen.' },
  { name: 'every', signature: 'every(seconds, action)', params: ['seconds', 'action'], snippet: 'every(${1:0.03}, ${2:step}())', doc: 'Run an action again and again, every so many seconds (e.g. `every(0.03, step())` about 30 times a second: a game loop). The screen redraws after each run. Gives back a timer you can pass to `stop()`.' },
  { name: 'stop', signature: 'stop(timer)', params: ['timer'], snippet: 'stop(${1:timer})', doc: 'Stop a timer that `every()` started.' },
  { name: 'rgb', signature: 'rgb(red, green, blue, opacity?)', params: ['red', 'green', 'blue', 'opacity'], snippet: 'rgb(${1:0}, ${2:0}, ${3:0})', doc: 'A colour from red, green and blue values (0–255). An optional fourth value from 0 (see-through) to 1 (solid) sets the opacity: `rgb(255, 255, 255, 0.5)`.' },
];
export const ARRAY_METHODS: BuiltinEntry[] = [
  { name: 'add', signature: 'array.add(item)', params: ['item'], snippet: 'add(${1:item})', doc: 'Add an item to the end.' },
  { name: 'remove', signature: 'array.remove(item)', params: ['item'], snippet: 'remove(${1:item})', doc: 'Remove an item.' },
  { name: 'index', signature: 'array.index(item)', params: ['item'], snippet: 'index(${1:item})', doc: 'Position of an item (0-based), or -1.' },
];

// ── Keywords ─────────────────────────────────────────────────────────
export const KEYWORDS: VocabEntry[] = [
  { name: 'main', doc: 'Marks the main container, where the app starts.' },
  { name: 'if', doc: 'Run code only when a condition is true.' },
  { name: 'else', doc: 'Otherwise.' },
  { name: 'for', doc: '`for item in array:` repeat for each item.' },
  { name: 'in', doc: 'Used with `for` and `random`.' },
  { name: 'while', doc: 'Repeat while a condition is true.' },
  { name: 'return', doc: 'Send a value back from a function.' },
  { name: 'and', doc: 'Both must be true.' },
  { name: 'or', doc: 'Either can be true.' },
  { name: 'not', doc: 'Flip true/false.' },
  { name: 'true', doc: 'Boolean true.' },
  { name: 'false', doc: 'Boolean false.' },
  { name: 'to', doc: '`a to b` makes a two-item range, e.g. `0 to 600`.' },
  { name: 'from', doc: '`from file.vi import name`' },
  { name: 'import', doc: 'Bring containers/functions in from another file.' },
  { name: 'config', doc: 'App-wide settings block.' },
];

// ── Attributes ───────────────────────────────────────────────────────
export type ValueKind =
  | 'number' | 'size' | 'boolean' | 'color' | 'string' | 'path' | 'shape' | 'type' | 'font'
  | 'align' | 'position' | 'icon' | 'children' | 'event' | 'spacing' | 'grid' | 'style' | 'direction' | 'any';

export interface AttributeEntry extends VocabEntry {
  /** Short type shown in completion details, e.g. "number | max | auto". */
  detail: string;
  value: ValueKind;
  /** Only meaningful with this `type:` (ranked higher when it's set). */
  forType?: string;
  /** Recognised but not implemented in the React Native runtime yet. */
  unsupported?: boolean;
}

export const ATTRIBUTES: AttributeEntry[] = [
  // Display & layout
  { name: 'visibility', detail: 'true | false', value: 'boolean', doc: 'Show or hide the container. Default true.' },
  { name: 'width', detail: 'number | max | auto', value: 'size', doc: 'Width as a percentage of the parent (no units). `max` fills the parent.' },
  { name: 'height', detail: 'number | max | auto', value: 'size', doc: 'Height as a percentage of the parent. `auto` fits the content.' },
  { name: 'shape', detail: 'square | circle | sqircle', value: 'shape', doc: 'Corner style of the container.' },
  { name: 'position', detail: 'left | right | top | bottom | middle | [x, y]', value: 'position', doc: 'Place the container by keyword or at [x, y] percentages of the parent.' },
  // Appearance
  { name: 'color', detail: 'colour', value: 'color', doc: 'Background colour: a name (`red`), a shade (`blue[600]`) or `rgb(r, g, b)`.' },
  { name: 'background_image', detail: 'path', value: 'path', doc: 'Background image, relative to the project root, e.g. `\\\\assets\\\\bg.png`.' },
  { name: 'background_image_blur', detail: '0 to 1', value: 'number', doc: 'Blur for the background image: 0 = none, 1 = fully blurred.' },
  // Content
  { name: 'text_content', detail: 'string', value: 'string', doc: 'Text to show. Use `{name}` to insert values, `{{` for a literal brace.' },
  { name: 'text_font', detail: 'bold | italic | font name', value: 'font', doc: 'Font style or family.' },
  { name: 'text_font_size', detail: 'number', value: 'number', doc: 'Text size.' },
  { name: 'text_color', detail: 'colour', value: 'color', doc: 'Text colour.' },
  { name: 'text_content_style', detail: '[font: …, font_size: …, color: …]', value: 'style', doc: 'All text styling in one list.' },
  { name: 'text_content_font', detail: 'string', value: 'string', doc: 'Legacy: prefer `text_font`.' },
  { name: 'audio_content', detail: 'path | url', value: 'path', doc: 'A sound with a small play / pause player, e.g. `audio_content: \\\\assets\\\\song.mp3`.' },
  { name: 'video_content', detail: 'path | url', value: 'path', doc: 'A video with play controls. Without a height it is 16:9.' },
  // Alignment & padding
  { name: 'align_self', detail: 'center | top | bottom | left | right', value: 'align', doc: 'Where this container sits in its parent. Combine: `bottom, right`.' },
  { name: 'align_children', detail: 'center | top | bottom | left | right', value: 'align', doc: 'Where the children sit inside this container.' },
  { name: 'self_padding_top', detail: 'number', value: 'spacing', doc: 'Inner space at the top.' },
  { name: 'self_padding_bottom', detail: 'number', value: 'spacing', doc: 'Inner space at the bottom.' },
  { name: 'self_padding_left', detail: 'number', value: 'spacing', doc: 'Inner space on the left.' },
  { name: 'self_padding_right', detail: 'number', value: 'spacing', doc: 'Inner space on the right.' },
  { name: 'children_padding', detail: 'number', value: 'spacing', doc: 'Space between children.' },
  { name: 'children_padding_top', detail: 'number', value: 'spacing', doc: 'Space above the children area.' },
  { name: 'children_padding_bottom', detail: 'number', value: 'spacing', doc: 'Space below the children area.' },
  { name: 'children_padding_left', detail: 'number', value: 'spacing', doc: 'Space left of the children area.' },
  { name: 'children_padding_right', detail: 'number', value: 'spacing', doc: 'Space right of the children area.' },
  { name: 'children_padding_color', detail: 'colour', value: 'color', doc: 'Colour of the space around the children.' },
  { name: 'margin', detail: 'number | [v, h] | [t, r, b, l]', value: 'spacing', doc: 'Outer space around the container.' },
  // Children & behaviour
  { name: 'children', detail: '[container, …]', value: 'children', doc: 'Containers drawn inside this one. Children with set widths that fit side by side (e.g. 70 and 25) share a row; the rest stack top to bottom.' },
  { name: 'children_direction', detail: 'row | column', value: 'direction', doc: 'Force the children into one row (left to right) or one column (top to bottom), overriding the automatic layout.' },
  { name: 'repeat_by', detail: 'columns, rows', value: 'grid', doc: 'Repeat this container as a grid. Instances are named X0Y0, X1Y0…; `repeat_by.index` is the current one.' },
  { name: 'scrollable', detail: 'true | false', value: 'boolean', doc: 'Let the content scroll.' },
  { name: 'type', detail: 'button | link | input | icon | search_bar | scroller', value: 'type', doc: 'What kind of control this container is.' },
  { name: 'placeholder', detail: 'string', value: 'string', forType: 'input', doc: 'Hint text shown in an empty input.' },
  { name: 'icon', detail: 'icon name', value: 'icon', forType: 'icon', doc: 'Which icon to show.' },
  { name: 'icon_size', detail: 'number', value: 'number', forType: 'icon', doc: 'Icon size (default 24).' },
  { name: 'id', detail: 'name | number | string', value: 'any', doc: 'A unique id, so other code can reach this container with `x.id(…)`.' },
  { name: 'item', detail: 'any', value: 'any', doc: 'Per-instance data in a repeated container, e.g. `item: items[repeat_by.index]`.' },
  // Events
  { name: 'event_listeners', detail: '[on_click: …, …]', value: 'event', doc: 'Several event handlers in one list.' },
  { name: 'on_click', detail: 'action', value: 'event', doc: 'Run when tapped.' },
  { name: 'on_long_press', detail: 'action', value: 'event', doc: 'Run on press-and-hold.' },
  { name: 'on_touch', detail: 'action', value: 'event', doc: 'Run the moment a finger touches the container, without waiting for it to lift and without the tap highlight. Made for games (tap to jump).' },
  { name: 'on_swipe_left', detail: 'action', value: 'event', doc: 'Run on a left swipe.' },
  { name: 'on_swipe_right', detail: 'action', value: 'event', doc: 'Run on a right swipe.' },
  { name: 'on_swipe_up', detail: 'action', value: 'event', doc: 'Run on an upward swipe.' },
  { name: 'on_swipe_down', detail: 'action', value: 'event', doc: 'Run on a downward swipe.' },
  { name: 'on_collide', detail: '[[a, b]: action]', value: 'event', doc: 'Run an action the moment a container named a starts to overlap one named b (games). Every copy counts, e.g. `on_collide: [[ball, wall]: bounce(), [ball, goal]: score()]`.' },
];

/** Keys valid inside `text_content_style: [ … ]`. */
export const STYLE_KEYS: VocabEntry[] = [
  { name: 'font', doc: 'bold | italic | font name' },
  { name: 'font_size', doc: 'Text size.' },
  { name: 'size', doc: 'Text size (short form).' },
  { name: 'color', doc: 'Text colour.' },
];

/** Keys of the `config:` block. */
export const CONFIG_KEYS: AttributeEntry[] = [
  { name: 'app_name', detail: 'string', value: 'string', doc: 'The app name.' },
  { name: 'title', detail: 'string', value: 'string', doc: 'The app title (same as app_name).' },
  { name: 'id', detail: 'com.you.app', value: 'any', doc: 'Store id for Android and iOS builds (package / bundle id), e.g. com.yourname.shop. Made from the app name when missing. Never change it after publishing.' },
  { name: 'version', detail: 'string', value: 'string', doc: 'Version people see in the store, e.g. "1.2.0". Build numbers are counted up for you.' },
  { name: 'icon', detail: 'path', value: 'path', doc: 'Launcher icon.' },
  { name: 'splash', detail: 'block', value: 'any', doc: 'Splash screen: color, logo, image, duration, text_content.' },
  { name: 'screens', detail: 'block', value: 'any', doc: 'Breakpoints, e.g. `mobile: 0 to 600`. Each name becomes a true/false you can test.' },
];
export const SPLASH_KEYS: AttributeEntry[] = [
  { name: 'color', detail: 'colour', value: 'color', doc: 'Background colour.' },
  { name: 'logo', detail: 'path', value: 'path', doc: 'Logo image.' },
  { name: 'image', detail: 'path', value: 'path', doc: 'Full background image.' },
  { name: 'duration', detail: 'seconds', value: 'number', doc: 'How long to show the splash.' },
  { name: 'text_content', detail: 'string', value: 'string', doc: 'Text to show.' },
];

export const ATTRIBUTE_NAMES: ReadonlySet<string> = new Set(ATTRIBUTES.map((a) => a.name));
export const EVENT_NAMES = ATTRIBUTES.filter((a) => a.value === 'event' && a.name !== 'event_listeners').map((a) => a.name);
