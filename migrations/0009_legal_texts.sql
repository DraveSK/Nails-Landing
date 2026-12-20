-- Per-tenant overrides for the legal texts (terms, privacy, cookies) and the
-- cookie banner. No row means the template's default text is shown.
CREATE TABLE legal_texts (
  tenant_id TEXT NOT NULL,
  doc TEXT NOT NULL,
  lang TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (tenant_id, doc, lang)
);
