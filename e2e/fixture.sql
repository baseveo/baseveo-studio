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
