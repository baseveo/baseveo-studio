-- The rows of a clean fixture: "baseveo db reset" puts them back.
INSERT INTO todos (title) VALUES ('milk'), ('bread'), ('eggs');
INSERT INTO items VALUES (1, 'public item');
INSERT INTO research.items SELECT n, 'research item ' || n, n % 2 = 0 FROM generate_series(1, 60) AS n;
INSERT INTO research."odd ""name""" VALUES (1, 1, 'quoted value');
