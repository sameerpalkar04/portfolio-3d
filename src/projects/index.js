// Projects shown in the iMac's Projects folder. Everything about each one (the Finder entry, the case-study
// page and its Markdown write-up) lives in content/projects.json, edited from the admin app.
import DATA from '../content/projects.json'

export const PROJECTS = DATA.map((p, i) => ({ ...p, fig: String(i + 1).padStart(2, '0') }))
