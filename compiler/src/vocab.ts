/**
 * The Vi vocabulary: every built-in word the language knows, with short docs.
 * The single source of truth for highlighting (Studio's tokenizer), IntelliSense
 * (completions, hover, colour swatches), and the compiler's attribute checks.
 *
 * docs/language/reference.md is generated from this file. Add new words HERE.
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
/** Time unit words: `3 seconds`, `1 minute`. A time is always written with one. */
export const TIME_UNITS: ReadonlySet<string> = new Set(
  ['second', 'minute', 'hour', 'day', 'week', 'month', 'year'].flatMap((u) => [u, `${u}s`]),
);
/** Seconds in each unit (months and years follow the calendar, so they only work with dates). */
export const UNIT_SECONDS: Readonly<Record<string, number>> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 };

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
];
export const SHAPES: VocabEntry[] = [
  { name: 'square', doc: 'Sharp corners (default).' },
  { name: 'circle', doc: 'Fully round.' },
  { name: 'rounded', doc: 'Rounded corners.' },
];
export const DIRECTIONS: VocabEntry[] = [
  { name: 'row', doc: 'Left to right.' },
  { name: 'column', doc: 'Top to bottom.' },
];
/** The other words of `arrange:`. */
export const ARRANGE_WORDS: VocabEntry[] = [
  { name: 'spread', doc: 'Push the children to the ends, with equal gaps between them.' },
  { name: 'even', doc: 'Equal space around each child.' },
  { name: 'scroll', doc: 'Let the children scroll when they do not fit.' },
];
export const FONTS: VocabEntry[] = [
  { name: 'bold', doc: 'Bold text.' },
  { name: 'italic', doc: 'Italic text.' },
];
/** Icon names (`icon: heart`): the line icon. Add `_filled` for the solid one (`icon: heart_filled`). */
export const ICONS = [
  'plus', 'add', 'trash', 'delete', 'check_circle', 'circle_outline', 'close', 'settings', 'home',
  'back', 'forward', 'arrow_back', 'arrow_forward', 'search', 'menu', 'star', 'heart', 'share', 'edit',
  'camera', 'image', 'info', 'warning', 'error', 'check', 'refresh', 'send', 'lock', 'person',
  'notification', 'arrow_up', 'arrow_down', 'up', 'down', 'unlock', 'people', 'chat', 'chats', 'mail',
  'call', 'phone', 'bell', 'bookmark', 'flag', 'filter', 'download', 'upload', 'link', 'copy', 'eye',
  'eye_off', 'log_in', 'log_out', 'calendar', 'clock', 'timer', 'alarm', 'location', 'map', 'compass',
  'navigate', 'globe', 'plane', 'car', 'bus', 'train', 'bike', 'walk', 'boat', 'suitcase', 'briefcase',
  'bed', 'restaurant', 'cafe', 'wallet', 'cash', 'card', 'cart', 'bag', 'gift', 'pricetag', 'receipt',
  'chart', 'pie_chart', 'trending_up', 'trending_down', 'stats', 'book', 'journal', 'document',
  'folder', 'list', 'grid', 'apps', 'game', 'trophy', 'medal', 'rocket', 'flame', 'flash', 'sparkles',
  'diamond', 'music', 'play', 'pause', 'stop', 'skip_next', 'skip_back', 'volume', 'mute', 'mic',
  'video', 'film', 'headphones', 'sun', 'moon', 'cloud', 'rain', 'snow', 'storm', 'partly_sunny',
  'thermometer', 'water', 'leaf', 'flower', 'paw', 'fitness', 'barbell', 'shield', 'key', 'wifi',
  'bluetooth', 'battery', 'qr_code', 'scan', 'color_palette', 'brush', 'language', 'help', 'add_circle',
  'remove', 'remove_circle', 'close_circle', 'more', 'more_vertical', 'swap', 'shuffle', 'repeat',
  'school', 'bulb', 'happy', 'sad', 'thumbs_up', 'thumbs_down', 'cube', 'pin', 'hourglass',
  'calculator', 'construct', 'medkit',
];
/** `heart` or `heart_filled`. */
export const isIconName = (name: string): boolean => ICONS.includes(name.endsWith('_filled') ? name.slice(0, -7) : name);

// ── Built-in functions ───────────────────────────────────────────────
export interface BuiltinEntry extends VocabEntry {
  signature: string;
  params: string[];
  /** Monaco snippet inserted on completion. */
  snippet: string;
  /** The runtime function (`vi.<js>(…)`) for built-ins compiled the plain way. */
  js?: string;
  /** Gives back its answer later (asks the phone or the internet): awaited like `wait()`. */
  async?: boolean;
  /** Bare words in the arguments are words, not names: `vibrate(strong)`, `use_theme(dark)`. */
  words?: boolean;
  /** Argument positions that are times and need a unit: `notify("Hi", 10 minutes)`. */
  times?: number[];
  /** Topic, for grouping in the reference. */
  group?: string;
}
export const BUILTINS: BuiltinEntry[] = [
  { name: 'print', signature: 'print(value, …)', params: ['value'], snippet: 'print(${1:value})', doc: 'Show a line of text in the console. Several values are joined with spaces. A console program (`main run():`) shows only what it prints.' },
  { name: 'visit', signature: 'visit(url)', params: ['url'], snippet: 'visit("${1:https://}")', doc: 'Open a web page in the browser.' },
  { name: 'play', signature: 'play(sound, loop?)', params: ['sound', 'loop'], snippet: 'play(${1:@sound})', doc: 'Play a sound, e.g. `play(@jump.mp3)`; `play(@music.mp3, loop)` repeats it until `stop(sounds)`. Several sounds can play at once. `play(clip)` plays the `audio` or `video` that container holds.' },
  { name: 'wait', signature: 'wait(time)', params: ['time'], snippet: 'wait(${1:1} seconds)', doc: 'Pause before the next line: `wait(3 seconds)`.' },
  { name: 'random', signature: 'random(min, max)', params: ['min', 'max'], snippet: 'random(${1:1}, ${2:100})', doc: 'A random whole number from min up to (not including) max: `random(1, 7)` is 1 to 6.' },
  { name: 'pause', signature: 'pause(box)', params: ['box'], snippet: 'pause(${1:clip})', doc: 'Pause the `audio` or `video` a container holds; `play(clip)` carries on from there.' },
  { name: 'range', signature: 'range(start, end)', params: ['start', 'end'], snippet: 'range(${1:0}, ${2:10})', doc: 'The numbers from start up to (not including) end.' },
  { name: 'go_to', signature: 'go_to(screen, slide | fade | none)', params: ['screen', 'transition'], snippet: 'go_to(${1:screen})', doc: 'Go to another screen (a top-level container). A screen that takes values gets them like this: `go_to(details(task))`. An optional second word picks the change: `slide` (default), `fade` or `none`.' },
  { name: 'go_back', signature: 'go_back()', params: [], snippet: 'go_back()', doc: 'Go back to the previous screen.' },
  { name: 'every', signature: 'every(time, action)', params: ['time', 'action'], snippet: 'every(${1:0.03} seconds, ${2:step}())', doc: 'Run an action again and again (e.g. `every(0.03 seconds, step())` about 30 times a second: a game loop). The screen redraws after each run. Gives back a timer you can pass to `stop()`.' },
  { name: 'stop', signature: 'stop(timer | box | sounds)', params: ['what'], snippet: 'stop(${1:timer})', doc: 'Stop a timer that `every()` started, the `audio` or `video` a container holds (back to the start), or `stop(sounds)`: every sound.' },
  { name: 'rgb', signature: 'rgb(red, green, blue, opacity?)', params: ['red', 'green', 'blue', 'opacity'], snippet: 'rgb(${1:0}, ${2:0}, ${3:0})', doc: 'A colour from red, green and blue values (0–255). An optional fourth value from 0 (see-through) to 1 (solid) sets the opacity: `rgb(255, 255, 255, 0.5)`.' },
  // ── Phone: camera, photos, sound ──
  { name: 'take_photo', group: 'phone', js: 'takePhoto', async: true, signature: 'take_photo(box?)', params: ['box'], snippet: 'take_photo()', doc: 'Without a box: opens the phone\'s camera and gives back the photo (`avatar.image = take_photo()`), or `empty` when cancelled. With a `camera:` box: takes a photo from it, which becomes the box\'s `image`.' },
  { name: 'choose_photo', group: 'phone', js: 'choosePhoto', async: true, signature: 'choose_photo()', params: [], snippet: 'choose_photo()', doc: 'Opens the photo gallery and gives back the photo picked, or `empty`.' },
  { name: 'take_video', group: 'phone', js: 'takeVideo', async: true, signature: 'take_video(box?)', params: ['box'], snippet: 'take_video()', doc: 'Records a video with the phone\'s camera (or from a `camera:` box until `stop(box)`); it becomes the `video`.' },
  { name: 'choose_video', group: 'phone', js: 'chooseVideo', async: true, signature: 'choose_video()', params: [], snippet: 'choose_video()', doc: 'Opens the gallery and gives back the video picked, or `empty`.' },
  { name: 'record_sound', group: 'phone', js: 'recordSound', async: true, signature: 'record_sound(box?)', params: ['box'], snippet: 'record_sound(${1:memo})', doc: 'Records from the microphone into a box (`record_sound(memo)`) until `stop(memo)`; the sound becomes its `audio`. Without a box it records until `stop(sounds)` and gives back the sound.' },
  { name: 'choose_sound', group: 'phone', js: 'chooseSound', async: true, signature: 'choose_sound()', params: [], snippet: 'choose_sound()', doc: 'Opens the phone\'s files and gives back the sound picked, or `empty`.' },
  { name: 'my_location', group: 'phone', js: 'myLocation', async: true, signature: 'my_location()', params: [], snippet: 'my_location()', doc: 'Where the phone is: `.city`, `.street`, `.country`, `.latitude`, `.longitude`. `empty` when the person says no.' },
  { name: 'battery', group: 'phone', js: 'battery', async: true, signature: 'battery()', params: [], snippet: 'battery()', doc: 'The battery: `.level` (0–100) and `.charging` (true / false).' },
  { name: 'vibrate', group: 'phone', js: 'vibrate', words: true, signature: 'vibrate(strong | success | error)', params: ['kind'], snippet: 'vibrate()', doc: 'A short buzz; `vibrate(strong)`, `vibrate(success)` or `vibrate(error)` for other kinds.' },
  { name: 'notify', group: 'phone', js: 'notify', times: [1], signature: 'notify(text, time?)', params: ['text', 'time'], snippet: 'notify("${1:text}")', doc: 'Shows a notification now, or after a time (even when the app is closed): `notify("Drink water", 10 minutes)`.' },
  { name: 'cancel_notifications', group: 'phone', js: 'cancelNotifications', signature: 'cancel_notifications()', params: [], snippet: 'cancel_notifications()', doc: 'Cancels the notifications `notify()` planned.' },
  { name: 'connect', group: 'phone', js: 'connect', async: true, signature: 'connect(box, "device name")', params: ['box', 'name'], snippet: 'connect(${1:lamp}, "${2:name}")', doc: 'Links a nearby Bluetooth device, found by its name, to a box. What it sends becomes the box\'s `text` and `on_receive` runs. Needs a phone build (not Expo Go).' },
  { name: 'send', group: 'internet', js: 'send', async: true, times: [2], signature: 'send(url | box, data, time?, keys?)', params: ['to', 'data', 'time', 'keys'], snippet: 'send(${1:url}, ${2:data})', doc: 'Sends data to a web address (`send("https://…", { score: 10 })`; gives back the answer, or `empty`), or text to a Bluetooth box (`send(lamp, "on")`).' },
  // ── Saved data and the internet ──
  { name: 'reset', group: 'data', signature: 'reset(variable)', params: ['variable'], snippet: 'reset(${1:variable})', doc: 'Puts a variable\'s starting value back; for a `saved` or `secret` one it also deletes what is stored.' },
  { name: 'load', group: 'internet', js: 'load', async: true, times: [1], signature: 'load(url, time?, keys?)', params: ['url', 'time', 'keys'], snippet: 'load("${1:https://}")', doc: 'Loads data from a web address as Vi lists and objects, or `empty` when it fails or runs out of time: `load(url, 10 seconds)`. Keys go in an object: `load(url, 10 seconds, { key: "abc" })`.' },
  { name: 'last_error', group: 'internet', js: 'lastError', signature: 'last_error()', params: [], snippet: 'last_error()', doc: 'What went wrong last time something gave back `empty`: "No internet", "Timed out", "Not found (404)"…' },
  { name: 'sign_in', group: 'internet', js: 'signIn', async: true, signature: 'sign_in(email, password)', params: ['email', 'password'], snippet: 'sign_in(${1:email}, ${2:password})', doc: 'Signs in to the cloud (`config: supabase:`): `true`, or `empty` (`last_error()` says why).' },
  { name: 'sign_up', group: 'internet', js: 'signUp', async: true, signature: 'sign_up(email, password)', params: ['email', 'password'], snippet: 'sign_up(${1:email}, ${2:password})', doc: 'Makes a new cloud account: `true`, or `empty`.' },
  { name: 'sign_out', group: 'internet', js: 'signOut', async: true, signature: 'sign_out()', params: [], snippet: 'sign_out()', doc: 'Signs out of the cloud.' },
  { name: 'current_user', group: 'internet', js: 'currentUser', signature: 'current_user()', params: [], snippet: 'current_user()', doc: 'The signed-in person (`.email`, `.id`), or `empty`.' },
  { name: 'upload', group: 'internet', js: 'upload', async: true, signature: 'upload(file)', params: ['file'], snippet: 'upload(${1:photo})', doc: 'Stores a photo, video or sound in the cloud and gives back its web address.' },
  // ── Games ──
  { name: 'jump', group: 'games', js: 'jump', words: true, signature: 'jump(box, high?)', params: ['box', 'how'], snippet: 'jump(${1:player})', doc: 'Makes a box with `gravity:` jump; `jump(player, high)` jumps higher, `low` lower.' },
  { name: 'after', group: 'games', signature: 'after(time, action)', params: ['time', 'action'], snippet: 'after(${1:2} seconds, ${2:action}())', doc: 'Runs an action once, later: `after(2 seconds, spawn())`. Gives back a timer you can `stop()`.' },
  { name: 'shake', group: 'games', js: 'shake', times: [1], signature: 'shake(box, time)', params: ['box', 'time'], snippet: 'shake(${1:screen}, ${2:0.3} seconds)', doc: 'Shakes a box (or `screen`) for a time.' },
  { name: 'flash', group: 'games', js: 'flash', words: true, signature: 'flash(box, colour)', params: ['box', 'color'], snippet: 'flash(${1:player}, ${2:red})', doc: 'Flashes a box in a colour for a moment.' },
  // ── Dates and time ──
  { name: 'now', group: 'dates', js: 'now', signature: 'now()', params: [], snippet: 'now()', doc: 'This moment: `.date` (3 Dec 2026), `.time` (14:05), `.weekday`, `.ago`, `.day`, `.month`, `.year`, `.hour`, `.minute`. `now() + 3 days` is a date too.' },
  { name: 'date', group: 'dates', js: 'date', signature: 'date(year, month, day) | date("2026-12-25")', params: ['year', 'month', 'day'], snippet: 'date(${1:2026}, ${2:12}, ${3:25})', doc: 'A date: `date(2026, 12, 25)`, or from text an API gives: `date("2026-12-25")`.' },
  { name: 'time_until', group: 'dates', js: 'timeUntil', signature: 'time_until(date)', params: ['date'], snippet: 'time_until(${1:date})', doc: 'Time left until a date: `.days`, `.hours`, `.minutes`, `.seconds`, `.text` ("2 days, 3 hours").' },
  { name: 'time_since', group: 'dates', js: 'timeSince', signature: 'time_since(date)', params: ['date'], snippet: 'time_since(${1:date})', doc: 'Time gone since a date: `.days`, `.hours`, `.minutes`, `.seconds`, `.text`.' },
  { name: 'choose_date', group: 'dates', js: 'chooseDate', async: true, signature: 'choose_date()', params: [], snippet: 'choose_date()', doc: 'Opens the phone\'s date picker; `empty` when cancelled.' },
  { name: 'choose_time', group: 'dates', js: 'chooseTime', async: true, signature: 'choose_time()', params: [], snippet: 'choose_time()', doc: 'Opens the phone\'s time picker; `empty` when cancelled.' },
  // ── Text and numbers ──
  { name: 'number', group: 'text', js: 'number', signature: 'number(text)', params: ['text'], snippet: 'number(${1:text})', doc: 'The number in a text: `number("42")` is 42; `empty` when it is not a number.' },
  // ── Forms ──
  { name: 'focus', group: 'forms', js: 'focus', signature: 'focus(box)', params: ['box'], snippet: 'focus(${1:box})', doc: 'Puts the cursor in an input.' },
  { name: 'close_keyboard', group: 'forms', js: 'closeKeyboard', signature: 'close_keyboard()', params: [], snippet: 'close_keyboard()', doc: 'Hides the keyboard.' },
  // ── Sharing and other apps ──
  { name: 'share', group: 'sharing', js: 'share', async: true, signature: 'share(thing)', params: ['thing'], snippet: 'share(${1:text})', doc: 'Opens the phone\'s share sheet with text, a link, a photo, a video or a sound.' },
  { name: 'copy', group: 'sharing', js: 'copy', signature: 'copy(text)', params: ['text'], snippet: 'copy(${1:text})', doc: 'Copies text to the clipboard.' },
  { name: 'paste', group: 'sharing', js: 'paste', async: true, signature: 'paste()', params: [], snippet: 'paste()', doc: 'The text on the clipboard, or `empty`.' },
  { name: 'call', group: 'sharing', js: 'dial', signature: 'call(number)', params: ['number'], snippet: 'call("${1:number}")', doc: 'Opens the phone app with the number ready to call.' },
  { name: 'write_email', group: 'sharing', js: 'writeEmail', signature: 'write_email(to, subject, text)', params: ['to', 'subject', 'text'], snippet: 'write_email("${1:to}", "${2:subject}", "${3:text}")', doc: 'Opens the email app with a message filled in; the person presses send.' },
  { name: 'write_sms', group: 'sharing', js: 'writeSms', signature: 'write_sms(number, text)', params: ['number', 'text'], snippet: 'write_sms("${1:number}", "${2:text}")', doc: 'Opens the messages app with a text filled in; the person presses send.' },
  { name: 'open_map', group: 'sharing', js: 'openMap', signature: 'open_map(place)', params: ['place'], snippet: 'open_map("${1:place}")', doc: 'Opens the phone\'s maps app at a place or location.' },
  { name: 'opened_link', group: 'sharing', js: 'openedLink', signature: 'opened_link()', params: [], snippet: 'opened_link()', doc: 'The link that opened the app, after `yourapp://` (see `config: link:` and `on_link`), or `empty`.' },
  // ── Maps ──
  { name: 'location', group: 'maps', js: 'location', signature: 'location(latitude, longitude) | location("place")', params: ['latitude', 'longitude'], snippet: 'location(${1:6.60}, ${2:3.35})', doc: 'A place on the map: `location(6.60, 3.35)` or `location("Lekki Phase 1")`. `a.distance_to(b)` gives `.km`, `.miles`, `.text`.' },
  // ── Purchases and ads ──
  { name: 'buy', group: 'money', js: 'buy', async: true, words: true, signature: 'buy(product)', params: ['product'], snippet: 'buy(${1:product})', doc: 'Opens the store\'s payment sheet for a product from `config: products:`: `true` when paid, `empty` when cancelled or failed. Needs a phone build.' },
  { name: 'owns', group: 'money', js: 'owns', words: true, signature: 'owns(product)', params: ['product'], snippet: 'owns(${1:product})', doc: 'True when the product was bought (or a subscription is still active).' },
  { name: 'price_of', group: 'money', js: 'priceOf', words: true, signature: 'price_of(product)', params: ['product'], snippet: 'price_of(${1:product})', doc: 'The store\'s price for a product, ready to show ("₦1,500").' },
  { name: 'restore_purchases', group: 'money', js: 'restorePurchases', async: true, signature: 'restore_purchases()', params: [], snippet: 'restore_purchases()', doc: 'Brings back what the person bought before (Apple requires a button for it).' },
  { name: 'show_ad', group: 'money', js: 'showAd', async: true, signature: 'show_ad()', params: [], snippet: 'show_ad()', doc: 'Shows a full-screen ad (`config: ads:`). Test ads during development.' },
  { name: 'watch_ad', group: 'money', js: 'watchAd', async: true, signature: 'watch_ad()', params: [], snippet: 'watch_ad()', doc: 'Shows a rewarded ad: `true` only if it was watched to the end.' },
  { name: 'ask_ad_consent', group: 'money', js: 'askAdConsent', async: true, signature: 'ask_ad_consent()', params: [], snippet: 'ask_ad_consent()', doc: 'Shows Google\'s privacy question for ads (needed in Europe), only when called.' },
  // ── Themes, accessibility, languages ──
  { name: 'use_theme', group: 'look', js: 'useTheme', words: true, signature: 'use_theme(name)', params: ['name'], snippet: 'use_theme(${1:dark})', doc: 'Switches the whole app to one of the `themes:`.' },
  { name: 'dark_mode', group: 'look', js: 'darkMode', signature: 'dark_mode()', params: [], snippet: 'dark_mode()', doc: 'True when the phone is set to dark mode (`on_dark_mode` runs when it changes).' },
  { name: 'announce', group: 'look', js: 'announce', signature: 'announce(text)', params: ['text'], snippet: 'announce("${1:text}")', doc: 'Says a message through the screen reader, when one is on.' },
  { name: 'screen_reader', group: 'look', js: 'screenReader', signature: 'screen_reader()', params: [], snippet: 'screen_reader()', doc: 'True when a screen reader (VoiceOver, TalkBack) is on.' },
  { name: 'reduce_motion', group: 'look', js: 'reduceMotion', signature: 'reduce_motion()', params: [], snippet: 'reduce_motion()', doc: 'True when the person asked the phone for less motion.' },
  { name: 'text_scale', group: 'look', js: 'textScale', signature: 'text_scale()', params: [], snippet: 'text_scale()', doc: 'The phone\'s text size setting: 1 is normal, 1.5 is half as big again.' },
  { name: 'use_language', group: 'look', js: 'useLanguage', words: true, signature: 'use_language(name)', params: ['name'], snippet: 'use_language(${1:english})', doc: 'Shows the app in one of `config: languages:`; texts written as `{ english: …, yoruba: … }` follow it.' },
  { name: 'phone_language', group: 'look', js: 'phoneLanguage', signature: 'phone_language()', params: [], snippet: 'phone_language()', doc: 'The phone\'s language, as a word like `english` or `yoruba`.' },
];
export const ARRAY_METHODS: BuiltinEntry[] = [
  { name: 'add', signature: 'array.add(item)', params: ['item'], snippet: 'add(${1:item})', doc: 'Add an item to the end.' },
  { name: 'remove', signature: 'array.remove(item)', params: ['item'], snippet: 'remove(${1:item})', doc: 'Remove an item.' },
  { name: 'index', signature: 'array.index(item)', params: ['item'], snippet: 'index(${1:item})', doc: 'Position of an item (0-based), or -1.' },
  { name: 'has', signature: 'array.has(item)', params: ['item'], snippet: 'has(${1:item})', doc: 'True when the item is in the list.' },
  { name: 'clear', signature: 'array.clear()', params: [], snippet: 'clear()', doc: 'Remove every item.' },
  { name: 'join', signature: 'list.join(between)', params: ['between'], snippet: 'join("${1:, }")', doc: 'The items as one text: `names.join(", ")`.' },
];
/** Helpers written on a text, number, date or place (`price.round(2)`). */
export const VALUE_METHODS: BuiltinEntry[] = [
  { name: 'starts_with', signature: 'text.starts_with(part)', params: ['part'], snippet: 'starts_with("${1:A}")', doc: 'True when the text starts with the part.' },
  { name: 'ends_with', signature: 'text.ends_with(part)', params: ['part'], snippet: 'ends_with("${1:.com}")', doc: 'True when the text ends with the part.' },
  { name: 'split', signature: 'text.split(between)', params: ['between'], snippet: 'split("${1:,}")', doc: 'Cuts a text into a list: `"a,b".split(",")` is ["a", "b"].' },
  { name: 'replace', signature: 'text.replace(old, new)', params: ['old', 'new'], snippet: 'replace("${1:old}", "${2:new}")', doc: 'The text with every `old` part changed to `new`.' },
  { name: 'round', signature: 'number.round(decimals?)', params: ['decimals'], snippet: 'round(${1:2})', doc: '`price.round` is a whole number; `price.round(2)` keeps two decimals.' },
  { name: 'money', signature: 'number.money(currency)', params: ['currency'], snippet: 'money("${1:NGN}")', doc: 'The number as money: `total.money("NGN")` is "₦1,250.00". Separators follow the phone.' },
  { name: 'distance_to', signature: 'place.distance_to(other)', params: ['other'], snippet: 'distance_to(${1:place})', doc: 'How far two places are: `.km`, `.miles`, `.text` ("2.3 km").' },
];
/** Words written after a value with no brackets (`name.upper`, `now().weekday`). */
export const VALUE_PROPS: VocabEntry[] = [
  { name: 'upper', doc: 'The text in CAPITALS.' },
  { name: 'lower', doc: 'The text in small letters.' },
  { name: 'tidy', doc: 'The text without spaces at the start and end.' },
  { name: 'is_email', doc: 'True when the text looks like an email address.' },
  { name: 'is_number', doc: 'True when the text is a number.' },
  { name: 'is_phone', doc: 'True when the text looks like a phone number.' },
  { name: 'round', doc: 'The number rounded to a whole number (`.round(2)` keeps two decimals).' },
  { name: 'commas', doc: 'The number with commas: "1,250,000".' },
  { name: 'total', doc: 'All the numbers in a list added up.' },
  { name: 'average', doc: 'The average of the numbers in a list.' },
  { name: 'biggest', doc: 'The biggest number in a list.' },
  { name: 'smallest', doc: 'The smallest number in a list.' },
  { name: 'date', doc: 'A date as text: "3 Dec 2026".' },
  { name: 'time', doc: 'A time as text: "14:05".' },
  { name: 'weekday', doc: 'The day of the week: "Wednesday".' },
  { name: 'ago', doc: 'How long ago (or how far ahead): "3 minutes ago", "in 2 days".' },
  { name: 'day', doc: 'The day of the month (1–31).' },
  { name: 'month', doc: 'The month (1–12).' },
  { name: 'year', doc: 'The year.' },
  { name: 'hour', doc: 'The hour (0–23).' },
  { name: 'minute', doc: 'The minute (0–59).' },
];

/** Read-only list properties (`items.count`). */
export const ARRAY_PROPS: VocabEntry[] = [
  { name: 'count', doc: 'How many items the list has (or letters a text has).' },
  { name: 'first', doc: 'The first item.' },
  { name: 'last', doc: 'The last item.' },
];
/** Built-in true/false values. */
export const DEVICE_WORDS: VocabEntry[] = [
  { name: 'phone', doc: 'True on a phone-sized screen (narrower than 600).' },
  { name: 'tablet', doc: 'True on a tablet-sized screen (600 to 1024 wide).' },
  { name: 'desktop', doc: 'True on a wide screen (1024 and wider).' },
];

// ── Keywords ─────────────────────────────────────────────────────────
export const KEYWORDS: VocabEntry[] = [
  { name: 'main', doc: 'Marks the main container, where the app starts.' },
  { name: 'if', doc: 'Run code only when a condition is true.' },
  { name: 'else', doc: 'Otherwise.' },
  { name: 'for', doc: '`for item in array:` repeat for each item.' },
  { name: 'in', doc: 'Used with `for` and `repeat`: `for task in tasks:`, `repeat: task in tasks`.' },
  { name: 'while', doc: 'Repeat while a condition is true.' },
  { name: 'return', doc: 'Send a value back from a function.' },
  { name: 'and', doc: 'Both must be true.' },
  { name: 'or', doc: 'Either can be true.' },
  { name: 'not', doc: 'Flip true/false.' },
  { name: 'true', doc: 'Boolean true.' },
  { name: 'false', doc: 'Boolean false.' },
  { name: 'empty', doc: 'No value, or nothing in it: `selected = empty`, `if tasks == empty:`. `x == empty` is true for no value, `""`, `[]` and `{}`; `0` and `false` are not empty.' },
  { name: 'to', doc: '`a to b` makes a two-item range, e.g. `0 to 600`.' },
  { name: 'from', doc: '`from "https://…/x.vi" import name`: code from the internet. Your own files need no import.' },
  { name: 'import', doc: 'Bring in code from the internet: `from "https://…/x.vi" import name`. Your own files need no import.' },
  { name: 'config', doc: 'App-wide settings block.' },
];

// ── Attributes ───────────────────────────────────────────────────────
export type ValueKind =
  | 'number' | 'size' | 'boolean' | 'color' | 'string' | 'path' | 'shape' | 'font'
  | 'align' | 'position' | 'icon' | 'children' | 'event' | 'spacing' | 'grid' | 'any';

export interface AttributeEntry extends VocabEntry {
  /** Short type shown in completion details, e.g. "number | max | auto". */
  detail: string;
  value: ValueKind;
  /** Only meaningful in this kind of container (ranked higher there), e.g. `input`. */
  forType?: string;
  /** Recognised but not implemented in the React Native runtime yet. */
  unsupported?: boolean;
}

export const ATTRIBUTES: AttributeEntry[] = [
  // ── What it is ──
  { name: 'text', detail: 'string', value: 'string', doc: 'Text to show. Use `{name}` to insert values, `{{` for a literal brace. In an `input`, the typed text.' },
  { name: 'button', detail: 'string', value: 'string', doc: 'Makes this a button with this label: `button: "Save"`.' },
  { name: 'input', detail: 'string', value: 'string', doc: 'Makes this a text field; the value is the hint shown while it is empty. Read what was typed as `name.text`.' },
  { name: 'search', detail: 'string', value: 'string', doc: 'Makes this a search field; the value is the hint.' },
  { name: 'link', detail: 'url', value: 'string', doc: 'Makes this a link that opens the page when tapped: `link: "https://…"`. Set `text` to show other words.' },
  { name: 'image', detail: 'path, fit | fill, blurred', value: 'path', doc: 'A picture: `image: @cat.png`. `fit` (default) shows all of it, `fill` covers the container (edges may be cut), `blurred` blurs it.' },
  { name: 'audio', detail: 'path | url', value: 'path', doc: 'A sound the container holds: `audio: @song.mp3`. Nothing shows on screen; control it with `play(box)`, `pause(box)` and `stop(box)`.' },
  { name: 'video', detail: 'path | url', value: 'path', doc: 'A video, with no controls (build your own buttons with `play(box)`, `pause(box)`, `stop(box)`). Without a height it is 16:9.' },
  { name: 'loop', detail: 'true | false', value: 'boolean', doc: 'Start the `audio` or `video` again when it ends. Default false.' },
  { name: 'volume', detail: '0 to 100', value: 'number', doc: 'How loud the `audio` or `video` is: 0 silent, 100 full (default).' },
  { name: 'icon', detail: 'icon name', value: 'icon', doc: 'Makes this an icon: `icon: heart`. Its size and colour come from `text_style`.' },
  // ── Size ──
  { name: 'size', detail: 'width, height | max | auto', value: 'size', doc: 'Size out of 100 of the parent: `size: 50, 20` is half the parent\'s width and a fifth of its height. One number makes a square (against the parent\'s width). `max` fills, `auto` fits the content.' },
  // ── Look ──
  { name: 'color', detail: 'colour', value: 'color', doc: 'Background colour: a name (`red`), a shade (`blue[600]`) or `rgb(r, g, b)`.' },
  { name: 'shape', detail: 'square | rounded | circle', value: 'shape', doc: 'Corner style of the container: `square` (default), `rounded` or `circle`.' },
  { name: 'shadow', detail: 'true | false', value: 'boolean', doc: 'A soft drop shadow under the container.' },
  { name: 'see_through', detail: '0 to 100', value: 'number', doc: 'How see-through the container is: 0 solid, 100 invisible.' },
  { name: 'outline', detail: 'width, colour', value: 'any', doc: 'A line around the edge, e.g. `outline: 2, black`. It takes no room.' },
  { name: 'flip', detail: 'degrees', value: 'number', doc: 'Turn the container around its upright middle line (a card flip): `flip: 180` shows its back.' },
  { name: 'tilt', detail: 'degrees', value: 'number', doc: 'Tip the container back around its flat middle line: `tilt: 20`.' },
  { name: 'animate', detail: 'time', value: 'number', doc: 'Changes to size, place, colour, see_through, flip and tilt glide over this time: `animate: 0.3 seconds`.' },
  { name: 'visible', detail: 'true | false', value: 'boolean', doc: 'Show or hide the container. Default true.' },
  // ── Text ──
  { name: 'text_style', detail: 'size, bold | italic, colour, "font"', value: 'font', doc: 'Text look in any order: `text_style: 28, bold, white, "Georgia"`. A number is the size, a colour the colour, a quoted name the font. Children inherit it.' },
  // ── Layout ──
  { name: 'arrange', detail: 'row | column, spot, spread | even, scroll', value: 'align', doc: 'How the children are laid out, in any order: `arrange: row, center`. Spots: top, bottom, left, right, center and pairs like `bottom right`. `spread` pushes them to the ends with equal gaps, `even` gives equal space around each, `scroll` lets them scroll. Default: column, top left. Text follows the spot too.' },
  { name: 'place', detail: 'spot | x, y', value: 'position', doc: 'Pin the container in its parent, floating over the others: `place: bottom right`, or `place: 50, 10` for a point out of 100.' },
  { name: 'space_inside', detail: 'number | side number, …', value: 'spacing', doc: 'Space between the edge and the content: `space_inside: 16`, `space_inside: 16, top 32`, `space_inside: left right 20, top bottom 8`.' },
  { name: 'space_between', detail: 'number', value: 'spacing', doc: 'Space between the children.' },
  { name: 'space_around', detail: 'number | side number, …', value: 'spacing', doc: 'Space outside the container, like `space_inside`.' },
  { name: 'repeat', detail: 'item in list | columns, rows | count', value: 'grid', doc: 'Make copies: `repeat: task in tasks` (one per item), `repeat: 3, 3` (a grid) or `repeat: 5`. Inside, `index` is the copy number and `x`, `y` its column and row. The copies are children of the parent: its `arrange` and `space_between` place them. Reach a copy with `name.at(1, 1)` or `name.at(4)`.' },
  // ── Children ──
  { name: 'children', detail: 'one per line', value: 'children', doc: 'Containers drawn inside this one, one per line underneath: a `name:` block written right there, or the name of a container defined elsewhere. They stack top to bottom unless `arrange: row`.' },
  // ── Phone ──
  { name: 'camera', detail: 'back | front | scan', value: 'any', doc: 'Makes this a live camera: `camera: back`, `front`, or `scan` to read QR codes and barcodes (each code read becomes its `text` and `on_scan` runs). `take_photo(box)` takes a photo into its `image`.' },
  { name: 'on_scan', detail: 'action', value: 'event', forType: 'camera', doc: 'Run when a `camera: scan` box reads a code; the code is in its `text`.' },
  { name: 'on_receive', detail: 'action', value: 'event', doc: 'Run when the Bluetooth device `connect()` linked to this box sends something; it is in the box\'s `text`.' },
  { name: 'on_shake', detail: 'action', value: 'event', doc: 'Run when the phone is shaken.' },
  // ── Games ──
  { name: 'move', detail: 'arrows | tilt | finger | left | right | up | down | towards x | away from x', value: 'any', doc: 'How it moves: steered by `arrows`, `tilt` or `finger`, drifting `left` / `right` / `up` / `down`, or `towards player` / `away from player`. `stop(box)` stops it.' },
  { name: 'speed', detail: 'slow | normal | fast | number', value: 'any', doc: 'How fast `move:` moves it.' },
  { name: 'gravity', detail: 'light | normal | strong', value: 'any', doc: 'Makes it fall until it lands on something `solid`. `jump(box)` jumps.' },
  { name: 'solid', detail: 'true | false', value: 'boolean', doc: 'Things with `gravity` land on it and moving things stop at it.' },
  { name: 'bounces', detail: 'true | false', value: 'boolean', doc: 'Bounces off solid things instead of stopping.' },
  { name: 'stay_inside', detail: 'parent | container', value: 'any', doc: 'Keeps a moving container inside its parent (or another container).' },
  { name: 'on_leave', detail: 'action', value: 'event', doc: 'Run when a moving container leaves its parent.' },
  { name: 'starts_at', detail: 'container', value: 'any', doc: 'Each new copy starts where that container is: `starts_at: player`.' },
  { name: 'on_key', detail: 'key: action', value: 'event', doc: 'Keys, one per indented line: `space: jump(player)`, `p: pause()`.' },
  { name: 'frames', detail: 'paths', value: 'any', doc: 'An animation: pictures shown one after another, `frames: @run1.png, @run2.png`.' },
  { name: 'frame_time', detail: 'time', value: 'number', doc: 'How long each picture of `frames` shows: `frame_time: 0.1 seconds`.' },
  // ── Popups, pages, back ──
  { name: 'layer', detail: 'top', value: 'any', doc: '`layer: top` draws the container above the whole screen (popups, sheets, menus).' },
  { name: 'appear', detail: 'fade | slide_up | slide_down | slide_left | slide_right | grow | none', value: 'any', doc: 'How it comes in and goes out when `visible` changes.' },
  { name: 'on_back', detail: 'action', value: 'event', doc: 'Run on the Android back button or back gesture; the code decides what back does.' },
  { name: 'on_open', detail: 'action', value: 'event', doc: 'Run once when the container first shows (for a screen: when it opens).' },
  // ── Forms ──
  { name: 'expects', detail: 'email | number | phone | password | long_text', value: 'any', forType: 'input', doc: 'The kind of text an input takes: its keyboard, hidden letters for `password`, several lines for `long_text`.' },
  { name: 'limit', detail: 'number', value: 'number', forType: 'input', doc: 'The most letters that can be typed.' },
  { name: 'slider', detail: 'low to high', value: 'any', doc: 'Makes this a slider: `slider: 0 to 100`. Its number is `.value`; `on_change` runs as it moves.' },
  { name: 'value', detail: 'number', value: 'number', forType: 'slider', doc: 'The slider\'s number (set it to move the slider).' },
  // ── Maps ──
  { name: 'map', detail: 'place | location', value: 'any', doc: 'Makes this a map centred on a place: `map: "Lagos"` or `map: location(6.6, 3.35)`. Children placed with a location are pins. `.tapped` is where the person tapped, `.center` where they dragged to.' },
  { name: 'zoom', detail: 'country | city | street | building', value: 'any', forType: 'map', doc: 'How close the map is.' },
  // ── Ads ──
  { name: 'ad', detail: 'banner', value: 'any', doc: '`ad: banner` makes this a banner ad (`config: ads:`). Test ads during development.' },
  // ── Accessibility, themes, links ──
  { name: 'spoken', detail: 'text | empty', value: 'string', doc: 'What a screen reader says for this container; `spoken: empty` hides decoration from screen readers.' },
  { name: 'on_dark_mode', detail: 'action', value: 'event', doc: 'Run when the phone switches dark mode on or off.' },
  { name: 'on_link', detail: 'action', value: 'event', doc: 'Run when the app is opened from a link (`config: link:`); `opened_link()` gives it.' },
  { name: 'on_update', detail: 'action', value: 'event', doc: 'On the main container: run once, the first time a new `config: version` opens. Fix saved data here: `on_update: reset(coins)`.' },
  // ── Events ──
  { name: 'on_touch', detail: 'action', value: 'event', doc: 'Run the moment a finger touches the container, without waiting for it to lift and without the tap highlight. Made for games (tap to jump).' },
  { name: 'on_tap', detail: 'action', value: 'event', doc: 'Run when tapped: `on_tap: count = count + 1`, or several actions on indented lines below.' },
  { name: 'on_hold', detail: 'action', value: 'event', doc: 'Run on press-and-hold.' },
  { name: 'on_swipe', detail: 'left / right / up / down: action', value: 'event', doc: 'Swipes, one direction per indented line: `left: go_back()`.' },
  { name: 'on_hit', detail: 'a, b: action', value: 'event', doc: 'Run an action the moment one container starts to overlap another (games), one pair per indented line: `ball, wall: bounce()`.' },
  { name: 'on_change', detail: 'action', value: 'event', forType: 'input', doc: 'Run as the person types in an input.' },
  { name: 'on_submit', detail: 'action', value: 'event', forType: 'input', doc: 'Run when the person presses Enter / Done in an input.' },
];

/** Keys of the `config:` block. */
export const CONFIG_KEYS: AttributeEntry[] = [
  { name: 'name', detail: 'string', value: 'string', doc: 'The app name.' },
  { name: 'id', detail: 'com.you.app', value: 'any', doc: 'Store id for Android and iOS builds (package / bundle id), e.g. com.yourname.shop. Made from the app name when missing. Never change it after publishing.' },
  { name: 'version', detail: 'string', value: 'string', doc: 'Version people see in the store, e.g. "1.2.0". Build numbers are counted up for you.' },
  { name: 'icon', detail: 'path', value: 'path', doc: 'Launcher icon.' },
  { name: 'splash', detail: 'block', value: 'any', doc: 'The screen shown while the app starts, with `color`, `logo` or `image`, `text` and `seconds` underneath.' },
  { name: 'screens', detail: 'block', value: 'any', doc: 'Changes where `phone`, `tablet` and `desktop` start, e.g. `tablet: 600 to 1024` (rarely needed). Each name becomes a true/false you can test.' },
  { name: 'supabase', detail: 'block', value: 'any', doc: 'The cloud for `cloud` variables and accounts: `url:` and `key:` (the public anon key) underneath.' },
  { name: 'link', detail: 'name', value: 'string', doc: 'Links like `myshop://…` open the app: `link: "myshop"`. `on_link` runs.' },
  { name: 'products', detail: 'names', value: 'any', doc: 'In-app products from the stores: `products: remove_ads, coins_100`.' },
  { name: 'ads', detail: 'AdMob app id', value: 'string', doc: 'The AdMob app id for `ad: banner`, `show_ad()` and `watch_ad()`.' },
  { name: 'maps_key', detail: 'string', value: 'string', doc: 'The Google Maps key a published Android app needs for `map:`.' },
  { name: 'languages', detail: 'names', value: 'any', doc: 'The languages texts can be written in: `languages: english, yoruba`. The first is used until `use_language()`.' },
  { name: 'packages', detail: 'npm names', value: 'any', doc: 'npm packages the JavaScript files in `src/` use: `packages: "react-native-confetti-cannon"`.' },
  { name: 'text_size', detail: 'follow_phone', value: 'any', doc: '`text_size: follow_phone` lets text grow with the phone\'s larger-text setting.' },
];
export const SPLASH_KEYS: AttributeEntry[] = [
  { name: 'color', detail: 'colour', value: 'color', doc: 'Background colour.' },
  { name: 'logo', detail: 'path', value: 'path', doc: 'Logo image.' },
  { name: 'image', detail: 'path', value: 'path', doc: 'Full background image.' },
  { name: 'time', detail: 'time', value: 'number', doc: 'How long to show the splash: `time: 2 seconds`.' },
  { name: 'text', detail: 'string', value: 'string', doc: 'Text to show.' },
];

export const ATTRIBUTE_NAMES: ReadonlySet<string> = new Set(ATTRIBUTES.map((a) => a.name));
export const EVENT_NAMES = ATTRIBUTES.filter((a) => a.value === 'event').map((a) => a.name);
