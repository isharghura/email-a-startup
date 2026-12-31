-- Each company's own site icon, kept so visitors' browsers never have to call those sites.
CREATE TABLE logos (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  data TEXT NOT NULL,
  updated TEXT NOT NULL
);
