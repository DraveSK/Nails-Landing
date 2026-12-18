-- Adds German (DE) as a fourth site language next to SK/VI/EN. Same
-- pattern as 0004: empty string means "not translated", and the site
-- falls back to the Slovak (base) text.
ALTER TABLE tenants ADD COLUMN eyebrow_text_de TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN hero_title_de TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN hero_subtitle_de TEXT NOT NULL DEFAULT '';

ALTER TABLE services ADD COLUMN name_de TEXT NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN description_de TEXT NOT NULL DEFAULT '';
