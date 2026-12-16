/** A tiny colorizer for TypeScript / JavaScript, JSON, Bash and Python – any other language stays plain text */

export type TokenKind = 'com' | 'str' | 'kw' | 'num' | 'lit' | 'fn' | 'key' | 'var'
export type Token = [TokenKind | null, string]
type Lang = 'js' | 'json' | 'bash' | 'python'

const ALIASES: Record<string, Lang> = {
  ts: 'js', tsx: 'js', typescript: 'js', js: 'js', jsx: 'js', javascript: 'js', mjs: 'js', cjs: 'js',
  json: 'json', jsonc: 'json',
  bash: 'bash', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash',
  python: 'python', py: 'python',
}

const NAMES: Record<string, string> = {
  ts: 'TypeScript', typescript: 'TypeScript', tsx: 'TSX', js: 'JavaScript', javascript: 'JavaScript', jsx: 'JSX',
  mjs: 'JavaScript', cjs: 'JavaScript', json: 'JSON', jsonc: 'JSON', bash: 'Bash', sh: 'Shell', shell: 'Shell',
  zsh: 'Zsh', console: 'Terminal', python: 'Python', py: 'Python',
}

export const resolveLanguage = (language?: string): Lang | null => (language ? ALIASES[language.toLowerCase()] ?? null : null)
export const languageName = (language?: string) => (language ? NAMES[language.toLowerCase()] ?? language : '')

const END = '(?![\\s\\S])'
const BLOCK_COMMENT = `\\/\\*[\\s\\S]*?(?:\\*\\/|${END})`

/** Each language: [kind, pattern] in order – at one spot the first that matches wins */
const RULES: Record<Lang, [TokenKind, string][]> = {
  js: [
    ['com', `\\/\\/[^\\n]*|${BLOCK_COMMENT}`],
    ['str', `"(?:[^"\\\\\\n]|\\\\.)*"?|'(?:[^'\\\\\\n]|\\\\.)*'?|\`(?:[^\`\\\\]|\\\\[\\s\\S])*\`?`],
    ['num', `\\b0[xXbBoO][\\da-fA-F_]+n?\\b|\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?n?\\b`],
    ['lit', `\\b(?:true|false|null|undefined|NaN|Infinity)\\b`],
    [
      'kw',
      `\\b(?:abstract|as|async|await|break|case|catch|class|const|continue|debugger|declare|default|delete|do|else|enum|export|extends|finally|for|from|function|if|implements|import|in|instanceof|interface|keyof|let|new|of|private|protected|public|readonly|return|satisfies|static|super|switch|this|throw|try|type|typeof|var|void|while|with|yield)\\b`,
    ],
    ['fn', `(?<![\\w$])[A-Za-z_$][\\w$]*(?=\\s*\\()`],
  ],
  json: [
    ['com', `\\/\\/[^\\n]*|${BLOCK_COMMENT}`],
    ['key', `"(?:[^"\\\\\\n]|\\\\.)*"(?=\\s*:)`],
    ['str', `"(?:[^"\\\\\\n]|\\\\.)*"?`],
    ['num', `-?\\b\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?\\b`],
    ['lit', `\\b(?:true|false|null)\\b`],
  ],
  bash: [
    ['com', `(?<![^\\s;|&(])#[^\\n]*`],
    ['str', `"(?:[^"\\\\]|\\\\[\\s\\S])*"?|'[^']*'?`],
    ['var', `\\$\\{[^}\\n]*\\}?|\\$[A-Za-z_]\\w*|\\$[0-9@#?*$!-]`],
    ['kw', `\\b(?:if|then|else|elif|fi|for|in|do|done|while|until|case|esac|function|return|export|local|readonly|unset|exit)\\b`],
    // The command: the first word of a line or after a pipe, ;, && or $( – but not NAME=value
    ['fn', `(?<=^[ \\t]*|[|;&(][ \\t]*)[A-Za-z_.\\/~][\\w.\\/~+-]*(?![\\w=])`],
  ],
  python: [
    ['com', `#[^\\n]*`],
    [
      'str',
      `(?:\\b[rRbBuUfF]{1,2})?(?:"""[\\s\\S]*?(?:"""|${END})|'''[\\s\\S]*?(?:'''|${END})|"(?:[^"\\\\\\n]|\\\\.)*"?|'(?:[^'\\\\\\n]|\\\\.)*'?)`,
    ],
    ['fn', `@[A-Za-z_][\\w.]*`],
    ['num', `\\b0[xXoObB][\\da-fA-F_]+\\b|\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?j?\\b`],
    ['lit', `\\b(?:True|False|None|self|cls)\\b`],
    [
      'kw',
      `\\b(?:and|as|assert|async|await|break|case|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|match|nonlocal|not|or|pass|raise|return|try|while|with|yield)\\b`,
    ],
    ['fn', `\\b[A-Za-z_]\\w*(?=\\s*\\()`],
  ],
}

const compiled = new Map<Lang, { re: RegExp, kinds: TokenKind[] }>()
function grammar(lang: Lang) {
  let g = compiled.get(lang)
  if (!g) {
    const rules = RULES[lang]
    g = { re: new RegExp(rules.map(([, p]) => `(${p})`).join('|'), 'gm'), kinds: rules.map(([k]) => k) }
    compiled.set(lang, g)
  }
  return g
}

export function tokenize(text: string, lang: Lang | null): Token[] {
  if (!lang || !text) return [[null, text]]
  const { re, kinds } = grammar(lang)
  re.lastIndex = 0
  const out: Token[] = []
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (!m[0]) {
      re.lastIndex++
      continue
    }
    if (m.index > last) out.push([null, text.slice(last, m.index)])
    const group = m.findIndex((g, i) => i > 0 && g !== undefined)
    out.push([kinds[group - 1] ?? null, m[0]])
    last = m.index + m[0].length
  }
  if (last < text.length) out.push([null, text.slice(last)])
  return out
}

/** Splits the tokens into lines – a comment or string that runs over several lines keeps its color on each */
export function toLines(tokens: Token[]): Token[][] {
  const lines: Token[][] = [[]]
  for (const [kind, text] of tokens) {
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([])
      if (part) lines[lines.length - 1]!.push([kind, part])
    })
  }
  return lines
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  }
  catch {
    // Older browsers and non-secure contexts
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    }
    catch {
      ok = false
    }
    area.remove()
    return ok
  }
}
