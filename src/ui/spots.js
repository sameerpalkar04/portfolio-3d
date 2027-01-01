// The places in the room: what each one is called, the object it is, and the words its cue uses (Nate says them).
export const SPOTS = [
  { id: 'projects', label: 'Projects', object: 'Computer', opens: 'Projects & Certifications' },
  { id: 'about', label: 'About me', bar: 'About', object: 'Books', opens: 'About me' },
  { id: 'achievements', label: 'Achievements', object: 'Certificates', opens: 'Awards & hackathons' },
  { id: 'resume', label: 'Résumé', object: 'Files', opens: 'Résumé' },
  { id: 'contact', label: 'Contact me', bar: 'Contact', object: 'Phone', opens: 'Contact' },
]
// Explorable but without a shortcut in the bar (the bar keeps to the professional things): these live under Life.
export const FUN_SPOTS = [
  { id: 'photos', label: 'Photos', object: 'Camera', opens: 'Through my lens' },
  { id: 'music', label: 'Song picks', object: 'Speaker', opens: 'Song picks' },
  { id: 'pets', label: 'Rio & Bruno', object: 'Dogs', opens: 'Pet them' },
]
export const ALL_SPOTS = [...SPOTS, FUN_SPOTS[1], FUN_SPOTS[0], FUN_SPOTS[2]]
export const barName = (s) => s.bar || s.label

export const CUES = {
  about: { name: 'The books', it: 'the books', nate: 'read about Sameer' },
  projects: { name: 'The computer', it: 'the computer', nate: 'see his projects' },
  resume: { name: 'The files', it: 'the files', nate: 'view his résumé' },
  music: { name: 'The speaker', it: 'the speaker', nate: 'hear his song picks' },
  achievements: { name: 'The certificates', it: 'the certificates', nate: 'see what he’s won' },
  contact: { name: 'The phone', it: 'the phone', nate: 'get in touch with him' },
  pets: { name: 'Rio & Bruno', it: 'the dogs', nate: 'pet them' },
  photos: { name: 'The camera', it: 'the camera', nate: 'see through his lens' },
}
