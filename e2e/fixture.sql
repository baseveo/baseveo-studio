-- The project that the browser suite works on, applied as a migration. Every value is made up.
CREATE TABLE todos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    owner uuid DEFAULT baseveo.user_id(),
    title text NOT NULL,
    CONSTRAINT todos_title_short CHECK (length(title) <= 20)
);
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON todos TO authenticated;
CREATE POLICY own_todos ON todos TO authenticated
    USING (owner = baseveo.user_id()) WITH CHECK (owner = baseveo.user_id());

-- Two tables of the same name: the API serves the one in public, and nothing of research.
CREATE TABLE items (id bigint PRIMARY KEY, label text NOT NULL);
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON items TO authenticated;
CREATE POLICY read_items ON items FOR SELECT TO authenticated USING (true);

CREATE SCHEMA research;
CREATE TABLE research.items (id bigint PRIMARY KEY, label text NOT NULL, checked boolean);
ALTER TABLE research.items ENABLE ROW LEVEL SECURITY;
CREATE TABLE research."odd ""name""" (
    id bigint PRIMARY KEY,
    item bigint REFERENCES research.items,
    "a ""quoted"" column" text
);
CREATE VIEW research.labels AS SELECT label FROM research.items;
