-- One row per source, holding its whole list. A page load reads three rows.
CREATE TABLE feeds (
  name TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated TEXT NOT NULL
);
