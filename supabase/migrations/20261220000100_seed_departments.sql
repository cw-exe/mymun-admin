-- Seed the department registry from brief section 3.
-- Idempotent: safe to re-run.

insert into departments (id, name, lead_role, parent_id, contributes_to_rollup, display_order) values
  ('SEC',  'Secretariat',        'SG / DSG',                     null,  false, 0),
  ('ACD',  'Academics',          'USG of Academics',             'SEC', true,  1),
  ('FIN',  'Finance',            'USG of Finance',               'SEC', true,  2),
  ('MKT',  'Marketing',          'USG of Marketing',             'SEC', true,  3),
  ('LOG',  'Logistics',          'USG of Logistics',             'SEC', true,  4),
  ('COM',  'Committee Affairs',  'Head of Committee Affairs',    'ACD', true,  5),
  ('CONF', 'Conference Affairs', 'Head of Conference Affairs',   'LOG', true,  6),
  ('PR',   'Public Relations',   'Head of Public Relations',     'MKT', true,  7),
  ('MED',  'Media',              'Head of Media',                'MKT', true,  8)
on conflict (id) do update set
  name = excluded.name,
  lead_role = excluded.lead_role,
  parent_id = excluded.parent_id,
  contributes_to_rollup = excluded.contributes_to_rollup,
  display_order = excluded.display_order;
