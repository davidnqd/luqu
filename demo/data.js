// The demo's two categories, with fields that have nothing to do with each other, to show that
// query-facets needs no universal schema: each category's fields, values and sliders are its own. Sliders
// and sorts are labelled with their property's name, as the query and the results write it.

export const CATEGORIES = [
  {
    slug: "games",
    title: "Games",
    description: "Upcoming video games.",
    query: "category:games",
    // Aliases are an option, not hardcoded: sci-fi means Science Fiction, rpg means the long genre.
    aliases: { "sci-fi": "Science Fiction", rpg: "Role-playing (RPG)" },
    sorts: [{ value: "hypes", dir: "desc" }, { value: "released" }, { value: "title" }],
    defaultSort: "hypes",
    // Controls from the data shown by default; the rest wait under "Add filter".
    pinned: ["free"],
    sliders: [
      {
        field: "hypes",
        operator: ">=",
        stops: [
          { label: "Any", value: null },
          { label: "Followed", value: 1 },
          { label: "Popular", value: 3 },
        ],
      },
      {
        field: "released",
        operator: "<=",
        stops: [
          { label: "Any", value: null },
          { label: "60 days", value: "+60d" },
          { label: "A year", value: "+365d" },
        ],
      },
    ],
  },
  {
    slug: "books",
    title: "Books",
    description: "Books on the shelf.",
    query: "category:books",
    sorts: [{ value: "year", dir: "desc" }, { value: "pages" }, { value: "title" }],
    defaultSort: "year",
    pinned: ["finished"],
    sliders: [
      {
        field: "year",
        operator: ">=",
        stops: [
          { label: "Any", value: null },
          { label: "2000", value: 2000 },
          { label: "2010", value: 2010 },
        ],
      },
      {
        field: "pages",
        operator: ">=",
        stops: [
          { label: "Any", value: null },
          { label: "200 pages", value: 200 },
          { label: "400 pages", value: 400 },
        ],
      },
    ],
  },
];

export const ENTRIES = [
  { category: "games", title: "Ai-generated artwork", genre: "Art", hypes: 15, released: "2026-11-30", free: true, platform: ["PC", "Switch"] },
  { category: "games", title: "Zombie Army 4", genre: "Science Fiction", hypes: 2, released: "2026-12-05", free: false, platform: ["PC", "PlayStation"] },
  { category: "games", title: "Cloud game", genre: "Indie", hypes: 0, released: "2026-12", free: true, platform: ["PC"] },
  { category: "games", title: "Artisan", genre: "Art", hypes: 5, released: "2027-03-01", free: false, platform: ["Xbox"] },
  { category: "games", title: "Dungeon Crawler", genre: "Role-playing (RPG)", hypes: 8, released: "2026-12-20", free: false, platform: ["PC", "Switch"] },
  { category: "games", title: "Pixel Puzzle", genre: "Puzzle", hypes: 1, released: "2027", free: true, platform: ["Mobile"] },
  { category: "games", title: "Star Fortress", genre: "Science Fiction", hypes: 12, released: "2027-06-01", free: false, platform: ["PlayStation", "PC"] },
  { category: "games", title: "Quiet Farm", genre: "Indie", hypes: 3, released: null, free: false, platform: ["Switch", "Mobile"] },

  // finished is mostly dates, with a gap (null) and bad data ("someday"): it is still a date field.
  { category: "books", title: "The Left Hand of Darkness", author: "Ursula K. Le Guin", year: 1969, pages: 304, read: true, shelf: "Sci-fi", finished: "2024-03-14" },
  { category: "books", title: "A Wizard of Earthsea", author: "Ursula K. Le Guin", year: 1968, pages: 167, read: false, shelf: "Fantasy", finished: null },
  { category: "books", title: "Neuromancer", author: "William Gibson", year: 1984, pages: 271, read: true, shelf: "Sci-fi", finished: "2023-08-02" },
  { category: "books", title: "Snow Crash", author: "Neal Stephenson", year: 1992, pages: 440, read: false, shelf: "Sci-fi", finished: "someday" },
  { category: "books", title: "The Hobbit", author: "J. R. R. Tolkien", year: 1937, pages: 310, read: true, shelf: "Fantasy", finished: "2025-12-24" },
  { category: "books", title: "Pride and Prejudice", author: "Jane Austen", year: 1813, pages: 432, read: false, shelf: "Classic", finished: "2022-06" },
  { category: "books", title: "Project Hail Mary", author: "Andy Weir", year: 2021, pages: 476, read: false, shelf: "Sci-fi", finished: "2026-02-10" },
  { category: "books", title: "Klara and the Sun", author: "Kazuo Ishiguro", year: 2021, pages: 303, read: true, shelf: "Classic", finished: "2026-09-30" },
  { category: "books", title: "Middlemarch", author: "George Eliot", year: 1871, pages: 880, read: true, shelf: "Classic", finished: "2021-11-05" },
  { category: "books", title: "The Name of the Wind", author: "Patrick Rothfuss", year: 2007, pages: 662, read: true, shelf: "Fantasy", finished: "2025-04-18" },
  { category: "books", title: "Jane Eyre", author: "Charlotte Brontë", year: 1847, pages: 532, read: false, shelf: "Classic", finished: "2026-11-01" },
];
