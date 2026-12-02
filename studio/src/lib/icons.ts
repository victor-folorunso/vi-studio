/** Tabler icon + colour for a file or folder name (Explorer, tabs, Quick Open). */
export function fileIcon(name: string, isDir = false, open = false): { icon: string; color: string } {
  const n = name.toLowerCase();
  if (isDir) {
    if (n === 'assets' || n === 'images' || n === 'img') return { icon: open ? 'ti-folder-open' : 'ti-photo', color: '#ffb86b' };
    if (n === 'docs') return { icon: open ? 'ti-folder-open' : 'ti-folder', color: '#8ab4ff' };
    return { icon: open ? 'ti-folder-open' : 'ti-folder', color: '#7a90c8' };
  }
  const ext = n.slice(n.lastIndexOf('.') + 1);
  switch (ext) {
    case 'vi':
      return { icon: 'ti-vi-file', color: '#8b6cff' }; // Vi's own mark (studio.css)
    case 'md':
      return { icon: 'ti-markdown', color: '#80eaff' };
    case 'json':
      return { icon: 'ti-braces', color: '#ffe08a' };
    case 'png': case 'jpg': case 'jpeg': case 'gif': case 'webp': case 'bmp': case 'ico':
      return { icon: 'ti-photo', color: '#ff9ec7' };
    case 'svg':
      return { icon: 'ti-vector', color: '#ffb86b' };
    case 'ttf': case 'otf': case 'woff': case 'woff2':
      return { icon: 'ti-typography', color: '#d4aaff' };
    case 'js': case 'mjs': case 'cjs': case 'jsx':
      return { icon: 'ti-brand-javascript', color: '#ffe600' };
    case 'ts': case 'tsx':
      return { icon: 'ti-brand-typescript', color: '#3b82f6' };
    case 'css':
      return { icon: 'ti-brand-css3', color: '#00aaff' };
    case 'html':
      return { icon: 'ti-brand-html5', color: '#ff7849' };
    case 'mp3': case 'wav': case 'ogg':
      return { icon: 'ti-music', color: '#7ee8b5' };
    case 'mp4': case 'webm': case 'mov':
      return { icon: 'ti-movie', color: '#7ee8b5' };
    case 'txt': case 'log':
      return { icon: 'ti-file-text', color: '#7a90c8' };
  }
  if (n === '.gitignore') return { icon: 'ti-brand-git', color: '#f05133' };
  return { icon: 'ti-file', color: '#7a90c8' };
}
