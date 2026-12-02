/**
 * Token types produced by the Vi lexer.
 * Ported from the Dart version (legacy vi_ide/token.dart), which mirrors the
 * original Python lexer. Token names are kept the same to make porting easy.
 */
export type TokenType =
  // Structure
  | 'indent'
  | 'dedent'
  | 'newline'
  | 'eof'
  // Values
  | 'number'
  | 'string'
  /** New in 2027: an unquoted asset path like \\assets\\icon.png (value = 'assets/icon.png'). */
  | 'path'
  // Names
  | 'keyword'
  | 'identifier'
  // Two-char operators
  | 'gte' // >=
  | 'lte' // <=
  | 'eq' // ==
  | 'neq' // !=
  // Single-char operators
  | 'assign' // =
  | 'plus' // +
  | 'minus' // -
  | 'multiply' // *
  | 'divide' // /
  | 'not' // !
  | 'gt' // >
  | 'lt' // <
  // Punctuation
  | 'colon' // :
  | 'comma' // ,
  | 'dot' // .
  | 'lparen' // (
  | 'rparen' // )
  | 'lbracket' // [
  | 'rbracket' // ]
  | 'lbrace' // {
  | 'rbrace'; // }

/** Every keyword the Vi lexer recognises. */
export const VI_KEYWORDS: ReadonlySet<string> = new Set([
  'main',
  'from',
  'import',
  'if',
  'else',
  'for',
  'in',
  'while',
  'return',
  'true',
  'false',
  'and',
  'or',
  'not',
  'all',
  'range',
  'to',
  'event_listeners',
]);

/**
 * One token. Lines and columns are 1-based.
 * `value` is:
 *   - null   for indent, dedent, newline, eof
 *   - number for 'number'
 *   - string for 'string' (already unescaped), 'keyword', 'identifier' and operators
 * `endLine` / `endCol` point just past the token (exclusive), so the editor can
 * underline exactly the token's text.
 */
export interface Token {
  type: TokenType;
  value: string | number | null;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** For 'string' tokens: the exact source text between the quotes (before unescaping). */
  raw?: string;
}
