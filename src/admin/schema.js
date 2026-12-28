// What can be edited in each part of the site, and how. The admin builds its forms from this.
// Field types: text, textarea, markdown, list (strings), pairs ([a, b] rows), image, file, select, bool,
// color, object (a group of fields shown inline), items (a list of objects, each opened on its own page).

const LAYOUTS = [['experience', 'Jobs: logo, title, company, dates, points'], ['education', 'Schools: logo, name, dates, degree, chips'], ['activities', 'Activities: logo, name, role and dates, note, points']]
const ENTRY = [
  { key: 'logo', type: 'image', label: 'Logo', dir: 'public/about/', serve: '/about/', max: 400, png: true },
  { key: 'logoAlt', type: 'text', label: 'Logo description', help: 'For screen readers, e.g. “Oracle logo”' },
  { key: 'title', type: 'text', label: 'Title', help: 'Job title, school name or organisation' },
  { key: 'org', type: 'text', label: 'Second line', help: 'Company, or the organisation’s full name' },
  { key: 'role', type: 'text', label: 'Role', help: 'Activities: shown in bold with the dates beside it' },
  { key: 'date', type: 'text', label: 'Dates', placeholder: 'August 2026 – Present' },
  { key: 'degree', type: 'text', label: 'Degree', help: 'Schools only' },
  { key: 'grade', type: 'text', label: 'Grade badge', placeholder: 'CGPA 9.27' },
  { key: 'chipsLabel', type: 'text', label: 'Chips heading', placeholder: 'Relevant coursework' },
  { key: 'chips', type: 'list', label: 'Chips', chips: true },
  { key: 'text', type: 'textarea', label: 'Text' },
  { key: 'note', type: 'textarea', label: 'Note', help: 'A smaller grey line' },
  { key: 'points', type: 'list', label: 'Points', long: true },
  { key: 'newPage', type: 'bool', label: 'Start on a new page' },
  { key: 'onClassic', type: 'bool', label: 'Also show on the classic 2D page', help: 'Jobs and activities only' },
  { key: 'classicOrg', type: 'text', label: 'Second line on the classic page', help: 'Optional: when it should differ from the book', showIf: (v) => v.onClassic },
]

export const SECTIONS = [
  {
    id: 'book', title: 'About me', sub: 'The book on the cabinet', icon: 'book',
    schema: { type: 'object', fields: [
      { key: 'intro', type: 'object', label: 'First pages', fields: [
        { key: 'title', type: 'text', label: 'Heading' },
        { key: 'lede', type: 'textarea', label: 'Introduction', rows: 6 },
        { key: 'sketch', type: 'image', label: 'Sketch (page 1)', dir: 'public/about/', serve: '/about/', max: 1400, png: true },
        { key: 'languages', type: 'pairs', label: 'Spoken languages', labels: ['Language', 'Level'], asObjects: ['name', 'level'] },
      ] },
      { key: 'chapters', type: 'items', label: 'Chapters', addLabel: 'Add a chapter', title: (c) => c.title || 'New chapter', subtitle: (c) => { const n = c.entries?.length || 0; return `${n} ${n === 1 ? 'entry' : 'entries'}` },
        newItem: () => ({ id: `chapter-${Date.now().toString(36)}`, title: 'New chapter', layout: 'activities', entries: [] }),
        fields: [
          { key: 'title', type: 'text', label: 'Chapter title' },
          { key: 'layout', type: 'select', label: 'Layout', options: LAYOUTS },
          { key: 'entries', type: 'items', label: 'Entries', addLabel: 'Add an entry', title: (e) => e.title || e.role || 'Entry', subtitle: (e) => [e.role && e.title ? e.role : e.org, e.date].filter(Boolean).join(' · '), thumb: (e) => e.logo,
            newItem: () => ({ title: '', date: '', points: [] }), fields: ENTRY },
        ] },
      { key: 'end', type: 'object', label: 'Last page', fields: [
        { key: 'mark', type: 'text', label: 'Closing mark' },
        { key: 'note', type: 'textarea', label: 'Closing note' },
      ] },
    ] },
  },
  {
    id: 'projects', title: 'Projects', sub: 'The computer’s Projects folder', icon: 'code',
    schema: { type: 'items', addLabel: 'Add a project', title: (p) => p.name || p.title || 'New project', subtitle: (p) => p.category || p.tagline || '', color: (p) => p.color,
      newItem: () => {
        const t = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
        return { id: '', file: '', date: `Today, ${t}`, size: '1 KB', title: '', name: '', tagline: '', category: '', summary: '', tags: [], points: [], tools: [], markdown: '', links: {}, color: '#2f4f6f', tint: '#e3e9f0', ink: '#f4f1e8', accent: '#e8c35a', stats: [], objectives: [], features: [] }
      },
      fields: [
        { key: 'name', type: 'text', label: 'Name', help: 'Shown on the project card' },
        { key: 'title', type: 'text', label: 'Full title', help: 'Shown in Finder' },
        { key: 'tagline', type: 'textarea', label: 'Tagline', rows: 2 },
        { key: 'category', type: 'text', label: 'Category', placeholder: 'Full stack · Generative AI' },
        { key: 'summary', type: 'textarea', label: 'Summary' },
        { key: 'points', type: 'list', label: 'Key points', long: true },
        { key: 'tags', type: 'list', label: 'Tags', chips: true },
        { key: 'tools', type: 'list', label: 'Tools', chips: true, help: 'Logos come from the skills list' },
        { key: 'links', type: 'object', label: 'Links', fields: [
          { key: 'github', type: 'text', label: 'GitHub', placeholder: 'https://github.com/…' },
          { key: 'live', type: 'text', label: 'Live site' },
          { key: 'website', type: 'text', label: 'Website' },
          { key: 'ieee', type: 'text', label: 'Paper (IEEE)' },
          { key: 'demo', type: 'file', label: 'Demo video (MP4)', dir: 'public/projects/', serve: '/projects/', accept: 'video/mp4' },
          { key: 'pdf', type: 'file', label: 'PDF', dir: 'public/projects/', serve: '/projects/', accept: 'application/pdf' },
          { key: 'pdfName', type: 'text', label: 'PDF file name shown' },
        ] },
        { key: 'stats', type: 'pairs', label: 'Big numbers', labels: ['Number', 'What it counts'] },
        { key: 'objectives', type: 'pairs', label: 'Goals', labels: ['Goal', 'Question it answers'], long: true },
        { key: 'features', type: 'items', label: 'Features', addLabel: 'Add a feature', title: (f) => f.name || 'Feature', subtitle: (f) => f.why || '', newItem: () => ({ name: '', why: '', decisions: [], tradeoff: '' }),
          fields: [
            { key: 'name', type: 'text', label: 'Name' },
            { key: 'why', type: 'textarea', label: 'Why it matters', rows: 2 },
            { key: 'decisions', type: 'list', label: 'Decisions', long: true },
            { key: 'tradeoff', type: 'textarea', label: 'Trade-off', rows: 2 },
          ] },
        { key: 'markdown', type: 'markdown', label: 'Write-up (Markdown)' },
        { key: 'team', type: 'bool', label: 'Built as a team (the page says “we”)' },
        { key: 'status', type: 'text', label: 'Status', placeholder: 'In progress' },
        { key: 'color', type: 'color', label: 'Card colour' },
        { key: 'tint', type: 'color', label: 'Light tint' },
        { key: 'ink', type: 'color', label: 'Text on the card' },
        { key: 'accent', type: 'color', label: 'Accent' },
      ] },
  },
  {
    id: 'skills', title: 'Skills', sub: 'The Skills note on the computer', icon: 'spark',
    schema: { type: 'object', fields: [
      { key: 'groups', type: 'items', label: 'Groups', addLabel: 'Add a group', title: (g) => g.name || 'New group', subtitle: (g) => (g.skills || []).join(', '), newItem: () => ({ name: '', skills: [] }),
        fields: [
          { key: 'name', type: 'text', label: 'Group name' },
          { key: 'skills', type: 'skills', label: 'Skills' },
        ] },
    ] },
  },
  {
    id: 'certifications', title: 'Certifications', sub: 'The Certifications note on the computer', icon: 'badge',
    schema: { type: 'items', addLabel: 'Add a certification', title: (c) => c.title || 'New certification', subtitle: (c) => [c.issuer, c.issued].filter(Boolean).join(' · '), thumb: (c) => c.image,
      newItem: () => ({ id: `cert-${Date.now().toString(36)}`, title: '', issuer: '', issued: '', credentialId: '', tags: [], image: '', imageAlt: '', pdf: '', link: '' }),
      fields: [
        { key: 'title', type: 'text', label: 'Name' },
        { key: 'short', type: 'text', label: 'Short name', help: 'For the notes list' },
        { key: 'issuer', type: 'text', label: 'Issued by' },
        { key: 'issued', type: 'text', label: 'Date', placeholder: 'July 29, 2024' },
        { key: 'credentialId', type: 'text', label: 'Credential ID' },
        { key: 'image', type: 'image', label: 'Certificate image', dir: 'public/certs/', serve: '/certs/', max: 2000 },
        { key: 'imageAlt', type: 'text', label: 'Image description' },
        { key: 'pdf', type: 'file', label: 'Certificate PDF', dir: 'public/certs/', serve: '/certs/', accept: 'application/pdf' },
        { key: 'link', type: 'text', label: 'Verification link' },
        { key: 'tags', type: 'list', label: 'Topics', chips: true },
        { key: 'classicTitle', type: 'text', label: 'Name on the classic page', help: 'Optional, if shorter' },
        { key: 'classicWhen', type: 'text', label: 'Date on the classic page', placeholder: 'Jul 2024' },
        { key: 'classicLead', type: 'textarea', label: 'One line on the classic page' },
      ] },
  },
  {
    id: 'awards', title: 'Awards wall', sub: 'The framed certificates above the Mac', icon: 'trophy',
    schema: { type: 'items', addLabel: 'Add an award', max: 6, title: (a) => a.plate || a.title || 'New award', subtitle: (a) => `Frame ${a.frame + 1} · ${a.event || ''}`, thumb: (a) => a.image,
      newItem: (list) => { const used = new Set(list.map((a) => a.frame)); const frame = [0, 1, 2, 3, 4, 5].find((f) => !used.has(f)); return { id: `award-${Date.now().toString(36)}`, frame, kind: 'recognition', short: '', plate: '', image: '', aspect: 1.4, place: '', title: '', event: '', date: '', summary: '', points: [] } },
      fields: [
        { key: 'frame', type: 'frame', label: 'Frame on the wall' },
        { key: 'kind', type: 'select', label: 'Kind', options: [['win', 'Win (gold frame)'], ['recognition', 'Recognition (black frame)']] },
        { key: 'image', type: 'image', label: 'Certificate image', dir: 'public/achievements/', serve: '/achievements/', max: 1800, aspectKey: 'aspect' },
        { key: 'place', type: 'text', label: 'Place', placeholder: '1st place' },
        { key: 'title', type: 'text', label: 'Event name' },
        { key: 'short', type: 'text', label: 'Short name' },
        { key: 'plate', type: 'text', label: 'Plate under the frame', placeholder: '1st place · Yantra 2024' },
        { key: 'event', type: 'text', label: 'Where', placeholder: 'Yantra 2024 · VIT Vellore' },
        { key: 'date', type: 'text', label: 'Date', placeholder: '12–14 April 2024' },
        { key: 'summary', type: 'textarea', label: 'Summary' },
        { key: 'points', type: 'list', label: 'Points', long: true },
        { key: 'project', type: 'text', label: 'Project link (optional)' },
      ] },
  },
  {
    id: 'contacts', title: 'Contact details', sub: 'The phone on the desk', icon: 'phone',
    schema: { type: 'items', fixed: true, title: (c) => c.app, subtitle: (c) => c.line,
      fields: [
        { key: 'line', type: 'text', label: 'Shown as' },
        { key: 'href', type: 'text', label: 'Link', help: 'Email: mailto:you@example.com' },
        { key: 'title', type: 'text', label: 'Notification title' },
        { key: 'body', type: 'text', label: 'Notification text' },
      ] },
  },
  {
    id: 'photos', title: 'Photos', sub: 'The camera', icon: 'camera',
    schema: { type: 'items', addLabel: 'Add a photo', title: (p) => p.caption || 'Photo', subtitle: (p) => p.when || '', thumb: (p) => p.file, photos: true,
      newItem: () => ({ file: '', caption: '', when: '' }),
      fields: [
        { key: 'file', type: 'image', label: 'Photo', dir: 'src/photos/', serve: '', max: 1800, photo: true },
        { key: 'caption', type: 'text', label: 'Caption' },
        { key: 'when', type: 'text', label: 'Group and date', placeholder: 'Travel · June 2025' },
        { key: 'focus', type: 'select', label: 'Keep in view', options: [['', 'Centre'], ['50% 30%', 'Top'], ['50% 40%', 'Upper middle'], ['50% 60%', 'Lower middle'], ['50% 75%', 'Bottom']] },
        { key: 'mirror', type: 'bool', label: 'Flip horizontally' },
      ] },
  },
  {
    id: 'songs', title: 'Song picks', sub: 'The speaker', icon: 'music',
    schema: { type: 'items', addLabel: 'Add a song', max: 8, title: (s) => s.title || 'Song', subtitle: (s) => s.by || '', thumb: (s) => s.art, song: true,
      fields: [
        { key: 'title', type: 'text', label: 'Title' },
        { key: 'by', type: 'text', label: 'Artist' },
        { key: 'id', type: 'text', label: 'Spotify track ID', help: 'Paste a new link with “Add a song” instead of editing this' },
      ] },
  },
  {
    id: 'profile', title: 'Name and basics', sub: 'Name tag, classic page facts', icon: 'user',
    schema: { type: 'object', fields: [
      { key: 'name', type: 'text', label: 'Name' },
      { key: 'role', type: 'text', label: 'Role', help: 'Under your name, lower case' },
      { key: 'cities', type: 'list', label: 'Cities', help: 'Shown in turns under your name', chips: true },
      { key: 'classicFacts', type: 'list', label: 'Quick facts (classic page)' },
    ] },
  },
]
export const SECTION = Object.fromEntries(SECTIONS.map((s) => [s.id, s]))
export const SKILL_ICON_CDN = 'https://cdn.jsdelivr.net/npm/simple-icons@16'
