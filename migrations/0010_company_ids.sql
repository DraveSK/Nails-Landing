-- Company identification shown in the footer and filled into the legal texts.
ALTER TABLE tenants ADD COLUMN company_name TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN ico TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN dic TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN icdph TEXT NOT NULL DEFAULT '';
