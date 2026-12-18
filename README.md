# MCGG picture popup (Obsidian plugin)

Tap or click a hero/commander name in an MCGG imba note to open a popup over the note: portrait, cost, synergies, skill, and the items recommended for that hero in the build (### section) where the name was clicked. Data comes from `<!-- mcgg-data {json} -->` at the end of the note.

- Desktop: names are links `[[mcgg-<kind>-<Name>.png|Name]]` to images in the vault.
- Phone copy: names are `<span class="mcgg-pic" data-pic="<kind>-<Name>">`; the pictures are data URIs in an HTML comment at the end of the note, so no image files are needed.

Install on mobile: community plugin **BRAT** -> Add beta plugin -> this repository.
