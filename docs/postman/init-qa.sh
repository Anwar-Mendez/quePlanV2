#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 -U postgres -d postgres -v qa_password="$QA_DB_PASSWORD" <<'SQL'
CREATE ROLE qa_anon NOLOGIN;
CREATE ROLE qa_writer NOLOGIN;
CREATE ROLE qa_authenticator LOGIN NOINHERIT PASSWORD :'qa_password';
GRANT qa_anon, qa_writer TO qa_authenticator;
CREATE SCHEMA qa;
GRANT USAGE ON SCHEMA qa TO qa_anon, qa_writer;
CREATE TABLE qa.qa_registros (id uuid PRIMARY KEY, descripcion text NOT NULL);
ALTER TABLE qa.qa_registros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON qa.qa_registros FROM PUBLIC, qa_anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON qa.qa_registros TO qa_writer;
CREATE POLICY qa_writer_only ON qa.qa_registros FOR ALL TO qa_writer USING (true) WITH CHECK (true);
SQL
