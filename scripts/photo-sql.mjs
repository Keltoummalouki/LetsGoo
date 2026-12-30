// Builds the SQL that moves catalog photos between their original address and the site's copy.
const quote = (text) => `'${text.replaceAll("'", "''")}'`;

// Reads back the [address, copy] pairs from a file that photoSql() made.
export const readPairs = (sql) =>
  [...sql.matchAll(/^ {2}\('((?:[^']|'')+)', '((?:[^']|'')+)'\),?$/gm)].map(
    ([, from, to]) => [from.replaceAll("''", "'"), to.replaceAll("''", "'")],
  );

// One statement and no temporary table: the SQL Editor can add lines of its own after a
// script that creates a table, and they fail once that table is gone.
export const photoSql = (comment, pairs) => `${comment}
with moved(old_url, new_url) as (values
${pairs.map(([from, to]) => `  (${quote(from)}, ${quote(to)})`).join(",\n")}
)
update public.places p set
  image = coalesce((select new_url from moved where old_url = p.image), p.image),
  visit = case when jsonb_typeof(p.visit->'photos') = 'array' and p.visit->'photos' <> '[]'
    then jsonb_set(p.visit, '{photos}', (
      select jsonb_agg(coalesce(m.new_url, photo.url) order by photo.position)
      from jsonb_array_elements_text(p.visit->'photos') with ordinality photo(url, position)
      left join moved m on m.old_url = photo.url
    ))
    else p.visit end
where exists (
  select 1 from moved
  where old_url = p.image or p.visit->'photos' @> to_jsonb(old_url)
);

-- Result check.
select count(*) as places,
  count(*) filter (where image like '/images/places/%') as photos_on_site,
  count(*) filter (where image like 'https://%') as photos_elsewhere
from public.places;
`;
