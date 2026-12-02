// Case-study content for each project: the cover card in Finder and the page it opens.
// Everything here comes from each project's README or Sameer's own description.
export const CASE = {
  'geospatial-segmentation': {
    team: true, // built as a team: the page says "we"
    name: 'Geospatial Segmentation',
    tagline: 'Mapping how land changes over time, pixel by pixel, from paired satellite images.',
    category: 'Deep learning · Research',
    color: '#1f5a46', tint: '#dcebe2', ink: '#f4f1e8', accent: '#e8c35a',
    stats: [['4,662', 'image pairs'], ['512²', 'pixels per image'], ['7', 'land classes']],
    objectives: [
      ['See change, not just land', 'How might two images of the same place show exactly what changed between them?'],
      ['Handle uneven classes', 'How might a model stay accurate when some land classes are much rarer than others?'],
      ['Experiments you can repeat', 'How might every training run be named, versioned and reproducible?'],
    ],
    features: [
      {
        name: 'Dual-input segmentation',
        why: 'Change only shows up when both dates are looked at together.',
        decisions: [
          'Both images go into one U-Net, stacked as 6 input channels.',
          'The model outputs two 3-class masks, one for each date.',
          'Pixel-wise differencing of the masks highlights where land changed.',
        ],
        tradeoff: 'About 31M parameters, a 120 MB model and 2–8 GB of GPU memory.',
      },
      {
        name: 'Training at scale',
        why: 'Thousands of 512 × 512 image pairs are too heavy for a simple training loop.',
        decisions: [
          'Mixed precision with gradient scaling for faster GPU training.',
          'Focal loss to handle class imbalance.',
          'Warm-restart cosine scheduling, with early stopping after 10 flat epochs.',
          'Checkpoints every 10 epochs, so training can resume.',
        ],
        tradeoff: 'A full run still takes 2–8 hours on a GPU.',
      },
      {
        name: 'Config-driven runs',
        why: 'Editing scripts by hand makes runs hard to compare.',
        decisions: [
          'Every parameter lives in a YAML file.',
          'Experiments are named and versioned.',
          'A quick-test config trains on 20 images for 5 epochs.',
        ],
        tradeoff: 'More configuration to keep in sync than a single script.',
      },
    ],
  },
  scriptsync: {
    team: true,
    name: 'ScriptSync',
    tagline: 'Translates a whole video, from the words on screen to the voice, into another language.',
    category: 'Video translation · Languages',
    color: '#c8432f', tint: '#f8e1da', ink: '#fff7ef', accent: '#ffd166',
    stats: [['60%', 'faster processing'], ['150+', 'languages'], ['1st', 'VIT YANTRA Central Hackathon']],
    objectives: [
      ['Text in the frame too', 'How might text burned into the video be translated and redrawn in place?'],
      ['Skip what hasn’t changed', 'How might the pipeline avoid running OCR on frames whose text is the same?'],
      ['Dub the voice', 'How might speech be transcribed, translated and spoken again in the new language?'],
    ],
    features: [
      {
        name: 'On-screen text',
        why: 'Subtitles miss text that’s part of the picture itself.',
        decisions: [
          'GPU-accelerated OCR finds the text in each frame.',
          'The translation is drawn back over the original text.',
          'Fuzzy text matching reuses translations for near-identical text.',
          'A thread-safe cache shares results across workers.',
        ],
        tradeoff: 'Redrawn text can’t match every original font exactly.',
      },
      {
        name: 'Frame differencing',
        why: 'OCR on every frame is the slowest part of the pipeline.',
        decisions: [
          'Each frame is compared with the last one processed.',
          'Only frames that changed past a threshold go to OCR.',
          'A cap on consecutive skips keeps the text from drifting.',
          'Multithreaded workers, with a limit on concurrent GPU jobs.',
        ],
        tradeoff: 'Set the threshold too high and small text changes can be missed.',
      },
      {
        name: 'Audio dubbing',
        why: 'A translated picture with the original voice still isn’t watchable.',
        decisions: [
          'faster-whisper transcribes the speech.',
          'NLLB-200 translates the transcript.',
          'MMS-TTS speaks it in the target language.',
          'FFmpeg joins the new video and audio into the final MP4.',
        ],
        tradeoff: 'The first run has to download the model weights.',
      },
    ],
  },
  mindgarden: {
    name: 'Mindgarden',
    tagline: 'A calm, private place to capture notes and watch your ideas connect.',
    category: 'Full stack · Knowledge graph',
    color: '#5b4bb7', tint: '#e6e1f7', ink: '#f7f4ff', accent: '#b8e986',
    stats: [['3', 'import & export formats'], ['0', 'external AI services']],
    objectives: [
      ['Capture without friction', 'How might writing a note feel as quick as having the thought?'],
      ['Make connections visible', 'How might related notes find each other?'],
      ['Keep it yours', 'How might notes stay private, portable and usable offline?'],
    ],
    features: [
      {
        name: 'Graph explorer',
        why: 'A list of notes hides how the ideas relate.',
        decisions: [
          'Notes are nodes and connections are edges, drawn with React Flow.',
          'The graph is grouped and coloured by tag.',
          'Search and tag filters narrow what’s on screen.',
        ],
        tradeoff: 'Big graphs get dense, so filters do a lot of the work.',
      },
      {
        name: 'Connections',
        why: 'Ideas grow when they’re linked, not when they sit in folders.',
        decisions: [
          'Tags, named relationships and backlinks between notes.',
          'Related-note suggestions and quick summaries.',
          'Suggestions are generated locally, without an external AI service.',
        ],
        tradeoff: 'Local suggestions are simpler than a hosted model, but nothing leaves the server.',
      },
      {
        name: 'Safe and portable',
        why: 'Notes are only useful if you can trust that they’ll still be there.',
        decisions: [
          'Version history you can restore from.',
          'Local drafts that sync when you reconnect.',
          'Markdown, CSV and JSON import and export.',
          'Read-only sharing with other accounts, revocable at any time.',
        ],
        tradeoff: 'Offline drafts stay on one device until it reconnects.',
      },
    ],
  },
  afterword: {
    name: 'Afterword',
    tagline: 'Spoiler-free TV recaps that stop exactly at the last episode you watched.',
    category: 'Full stack · Generative AI',
    color: '#24283b', tint: '#e3e5ee', ink: '#f6f1e7', accent: '#f2b84b',
    stats: [['3', 'detail levels'], ['2', 'AI narrators'], ['800+', 'shows in search']],
    objectives: [
      ['Never spoil what’s next', 'How might a recap, or an answer, stop exactly where you are in a show?'],
      ['A story, not a summary', 'How might a recap read like a story you can follow, or listen to?'],
      ['Stay up when it’s busy', 'How might it keep working when a model is overloaded or traffic spikes?'],
    ],
    features: [
      {
        name: 'Story recaps',
        why: 'Catching up on a show shouldn’t mean rewatching it, or reading past where you are.',
        decisions: [
          'Shows are matched by TMDB id to TVmaze episode guides, so same-title shows never mix.',
          'Recap any range of episodes at a brief, standard or detailed level.',
          'Gemini returns structured chapters with episode-tagged beats and key characters.',
          'A timeline with episode stills, plus a full-screen story mode.',
        ],
        tradeoff: 'Every new recap costs a model call, which is why the shared cache matters.',
      },
      {
        name: 'Listen & ask',
        why: 'Sometimes you want the story read to you, or just one question answered.',
        decisions: [
          'Story mode narrates the recap like an audiobook with two natural Gemini voices.',
          'Narration is cached in Redis, with the browser’s own voices as a fallback.',
          'Questions are answered using only the episodes up to where you are.',
          'Continue watching shows how many episodes have aired since your place.',
        ],
        tradeoff: 'AI voices use free quota; when it runs out, the browser voices take over.',
      },
      {
        name: 'Accounts & sharing',
        why: 'Recaps are worth keeping, and worth sending to a friend.',
        decisions: [
          'Email and password (scrypt) or Google sign-in, joined by email.',
          'Session versions sign out other sessions after a password change.',
          'Saved recaps can be shared through private links with rich previews.',
          'Guests get one recap before signing in.',
        ],
        tradeoff: 'Password reset by email isn’t built yet, because it needs an email provider.',
      },
      {
        name: 'Built to scale',
        why: 'One server falls over the moment a recap gets popular, or a model gets busy.',
        decisions: [
          'Stateless replicas behind Traefik share Redis caches, rate limits and per-recap locks.',
          'Fallback Gemini models, then a backup AI service, when the main model is unavailable.',
          'Starts without Redis or PostgreSQL and reconnects in the background.',
          'Deploys with Docker Compose or as a single Vercel function.',
        ],
        tradeoff: 'A deleted recap stays in the shared cache until it expires.',
      },
    ],
  },
}
