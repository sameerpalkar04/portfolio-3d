// Nate's knowledge: Sameer's content (src/content/*.json, edited from the admin app) split into small
// passages, each with where it comes from (a place in the room, and a link where there is one) so Nate can
// cite it. Used by api/nate.js at start-up (so it always matches what's published) and by
// scripts/nate-index.mjs, which also stores embeddings for them.
const TAGS = {
  about: 'who is he introduction summary bio background profile languages location based city',
  contact: 'reach email hire hiring connect linkedin github social get in touch message',
  personal: 'hobbies hobby fun interests free time dogs pets photography music travel personality',
  site: 'how to use navigate controls help website tour move walk',
  resume: 'resume cv pdf download',
}
const LAYOUT_TAGS = {
  experience: 'job work works working employer company career current role position experience professional industry',
  education: 'education studied study studies university college school degree graduation graduate academics grades gpa cgpa marks major',
  activities: 'leadership leader lead team management extracurricular club society volunteering events outreach design festival creative',
}
const stripMd = (t) => t.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').replace(/[*_`#>|]/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

export function buildPassages({ profile, book, projects, awards, skills, contacts, certifications, songs = [], photos = [] }) {
  const chunks = []
  const add = (id, title, text, place, url, k) => chunks.push({ id, title, text: String(text).replace(/\s+/g, ' ').trim(), place, ...(url ? { url } : {}), ...(k ? { k } : {}) })
  const mail = contacts.find((c) => c.app === 'Mail'), linkedin = contacts.find((c) => c.app === 'LinkedIn')?.href, github = contacts.find((c) => c.app === 'GitHub')

  // ── the book ──
  const where = profile.cities.map((c) => c[0].toUpperCase() + c.slice(1)).join(' and ')
  add('about', `About ${profile.name.split(' ')[0]}`, `${profile.name} is a ${profile.role} based between ${where}, India. In his words: "${book.intro.lede}" Spoken languages: ${book.intro.languages.map((l) => `${l.name} (${l.level.toLowerCase()})`).join(', ')}.`, 'about', null, TAGS.about)
  book.chapters.forEach((ch) => {
    // entries without a title continue the one before (another role at the same place)
    const groups = []
    ch.entries.forEach((e) => { if (e.title || !groups.length) groups.push([e]); else groups[groups.length - 1].push(e) })
    groups.forEach((g, gi) => {
      const head = g[0], name = head.title || head.role || ch.title
      const text = g.map((e) => [e.title && `${e.title}${e.org ? ` (${e.org})` : ''}.`, !e.title && e.org, e.role && `${e.role}${e.date ? `, ${e.date}` : ''}:`, !e.role && e.date && `${e.date}.`,
        e.degree && `${e.degree}${e.grade ? `, ${e.grade}` : ''}.`, e.chips?.length && `${e.chipsLabel || 'Topics'}: ${e.chips.join(', ')}.`, e.text, e.note, e.points?.join(' ')].filter(Boolean).join(' ')).join(' ')
      add(`book-${ch.id}-${gi}`, `${ch.title}: ${name}`, text, 'about', ch.layout === 'experience' ? linkedin : null, LAYOUT_TAGS[ch.layout])
    })
  })

  // ── projects: an overview each, how it works, then one passage per section of the write-up ──
  for (const p of projects) {
    const name = p.name || p.title, url = p.links?.github || p.links?.live || p.links?.website
    const goals = (p.objectives || []).map(([t, q]) => `${t}: ${q}`).join(' ')
    const feats = (p.features || []).map((f) => `${f.name}: ${f.why} ${(f.decisions || []).join(' ')} Trade-off: ${f.tradeoff}`).join(' ')
    add(`proj-${p.id}`, `Project: ${name}`, `${name}${p.category ? ` (${p.category}${p.status ? ', ' + p.status : ''})` : ''}. ${p.tagline || ''} ${p.summary || ''} ${(p.points || []).join(' ')} ${(p.stats || []).map(([n, l]) => `${n} ${l}`).join(', ')}. ${p.tools?.length ? `Built with ${p.tools.join(', ')}.` : ''} ${goals ? `Goals: ${goals}` : ''}`, 'projects', url, 'project projects built build made work portfolio')
    if (feats) add(`proj-${p.id}-how`, `${name}: how it works`, feats, 'projects', url, 'project projects built build made work portfolio')
    ;(p.markdown || '').split(/\n(?=## )/).slice(1).forEach((sec, i) => {
      const head = sec.match(/^## (.+)/)?.[1]?.trim() || `part ${i + 1}`
      if (/running|layout|environment|requirements|deployment|containers|options|presets/i.test(head)) return // setup details, not about Sameer
      const body = stripMd(sec.replace(/^## .+\n/, '')).slice(0, 1400)
      if (body.trim().length > 60) add(`proj-${p.id}-${i}`, `${name}: ${head}`, body, 'projects', url, 'project projects built build made work portfolio')
    })
    if (p.links?.ieee) add(`proj-${p.id}-paper`, `Publication: ${name}`, `His ${name} research is published on IEEE Xplore.`, 'projects', p.links.ieee)
  }

  // ── achievements, certifications, skills ──
  for (const a of awards) add(`award-${a.id}`, `Achievement: ${a.place ? `${a.place}, ` : ''}${a.title}`, `${a.place ? `${a.place} at ` : ''}${a.title} (${a.event}, ${a.date}). ${a.summary || ''} ${(a.points || []).join(' ')}`, 'achievements', a.project, 'competition competitions contest hackathon prize won winner award achievement')
  certifications.forEach((c, i) => add(`cert-${i}`, `Certification: ${c.title}`, `${c.title}, issued by ${c.issuer}${c.issued ? ` on ${c.issued}` : ''}${c.credentialId ? ` (credential ID ${c.credentialId})` : ''}. ${c.tags?.length ? `Covers ${c.tags.join(', ')}.` : ''} ${c.summary || ''}`, 'projects', c.link, 'certification certificate certified course credential qualification'))
  for (const g of skills.groups) add(`skills-${g.name.toLowerCase().replace(/[^a-z]+/g, '-')}`, `Skills: ${g.name}`, `${g.name}: ${g.skills.join(', ')}.`, 'projects', null, 'tech stack technologies tools skills programming expertise know')

  // ── contact, personal, the site ──
  add('contact', `Contacting ${profile.name.split(' ')[0]}`, `${mail ? `The best way to reach him is by email: ${mail.line}. ` : ''}${contacts.filter((c) => c.app !== 'Mail').map((c) => `${c.app}: ${c.href}${c.app === 'GitHub' ? ` (username ${c.line})` : ''}.`).join(' ')} The phone in the room has all of them.`, 'contact', mail?.href, TAGS.contact)
  add('resume', 'Résumé', 'His latest résumé is in the files on the shelf; it can be opened in a new tab or downloaded as a PDF.', 'resume', '/api/resume', TAGS.resume)
  const photoBits = photos.filter((p) => p.caption).slice(0, 4).map((p) => p.caption.toLowerCase()).join(', ')
  add('personal', 'Outside work', `He has two dogs, Rio and Bruno (visitors can pet them in the room). He is into photography and travel — his photos are on the camera on the desk${photoBits ? `, e.g. ${photoBits}` : ''} — and music: his songs on repeat are on the speaker (${songs.slice(0, 4).map((s) => `${s.title} by ${s.by}`).join('; ')}), which has a disco mode.`, 'pets', null, TAGS.personal)
  add('site', 'This website', `The site is a 3D model of ${profile.name.split(' ')[0]}'s home office. Places: the books (about, experience, education, extracurriculars), the computer (an iMac with his projects, certifications and skills), the certificate wall (achievements), the files (résumé), the phone (contact), the speaker (song picks), the camera (photos) and Rio & Bruno (his dogs). On phones you move with a joystick or with buttons (Work = main places, Life = camera, speaker and dogs, Settings = time of day and controls, Help). On laptops: arrow keys or WASD to walk, drag to look, and a bottom bar with shortcuts and the time of day. Nate, the assistant, can answer questions, take you to places and give a guided tour.`, null, null, TAGS.site)
  // ── the room itself: everything in it, so he can answer "where's the…" / "what's that…" about any of it ──
  add('room', 'What is in the room', `The room is ${profile.name.split(' ')[0]}'s home office, a narrow room with a big window at the far end and long wooden desks with cabinets down both sides. By the window there is a window seat with orange and yellow cushions, where his two dogs Rio (white) and Bruno (brown), shown as Shih Tzus, sit with a plush rubber duck and their bowls. Facing the window, the desk on the left has the open book (About me), a stack of books, a desk globe, the digital camera, the speaker, a model airplane and a framed photo of him, with shelves of books and box files above (the résumé is in the files) and a pinboard of polaroid photos on the wall; a tall ficus in a pot stands on the floor at the back, and a trailing pothos sits on a shelf. The desk on the right has the iMac with its keyboard, mouse and a red coffee mug, a bonsai, a black table lamp, his phone with yellow sticky notes, a pen stand and a black backpack; above it are the certificate wall and a cube shelf with toy cars and trophies. There is an office chair between the desks. Linear pendant lights hang from the ceiling and the shelves have LED strips.`, 'about', null, 'room things objects items stuff what where see find look plant plants ficus pothos bonsai globe airplane plane duck dogs bowl bowls lamp mug coffee chair window seat cushion pillow backpack bag shelf shelves cars toy trophy trophies notes sticky pinboard polaroid photo frame lights')
  add('room-toss', 'Paper toss (a hidden game in the room)', 'There is a hidden game: five crumpled paper balls lie on the cabinet beside the stack of books (one sits on top of the stack), and a black wire-mesh bin stands on the floor beside the tall ficus plant against the back wall. Pick a paper ball up and throw it into the bin. On a laptop: click a paper ball to pick it up, walk over to face the bin, then press and hold to aim (a dotted arc shows where it will land) and let go to throw. On a phone: tap a paper ball, face the bin, press and hold to aim, then let go. A round is five throws, and the score shows after the first throw; Nate comments on each shot. If nobody throws for a while, the paper goes back to the cabinet.', 'about', null, 'paper crumple crumples crumpled ball balls throw toss tossing bin dustbin trash basket wastebasket garbage game games play easter egg hidden secret score fun')
  return chunks
}
