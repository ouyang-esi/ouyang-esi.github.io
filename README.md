# Ouyang Lab — Environmental Systems Intelligence

## Deploy or upgrade

1. Back up your existing repository if it contains changes you want to keep. Extract this ZIP. Upload its contents (not the containing folder) to `ouyang-esi/ouyang-esi.github.io`, branch `main`. Keep any existing photos under `assets/images/`. This migration replaces `index.html` and `style.css`; old `site.js` and `content.js` are unused. The page includes its renderer and backup content.
2. Make sure `.pages.yml` and `.nojekyll` appear at the repository root. Hidden files may be omitted by the operating system or browser upload. If missing, create them using GitHub Add file → Create new file, pasting the included `.pages.yml` (for `.nojekyll`, an empty file is sufficient). The `data/` folder must contain all eight JSON files.
3. In Settings → Pages, use Deploy from a branch, `main`, `/ (root)`.
4. Visit https://app.pagescms.org/ and sign in with GitHub. Authorize the Pages CMS GitHub App for the **ouyang-esi** organization and select only the lab website repository. Organization owner approval may be required. Open `ouyang-esi/ouyang-esi.github.io` on `main`. The configuration should create the editing menus automatically.
5. Make a small test edit, save, and check the published site after GitHub Pages deploys the commit. Use https://ouyang-esi.github.io/admin/ as your convenient editor entry point.

## Editing

Use the Pages CMS form menus: Homepage & site text, People & alumni, Research themes, Publications, Field photos & slideshow, News, Media coverage, Data & code. Expand an item, change fields, or add an entry. Save commits changes to GitHub. Images can be uploaded through the image picker and are stored in `assets/images/`. To move a student to alumni, change the group to `Alumni`. Keep the PI group spelled `Principal investigator`.

Field photos appear in both the homepage player and gallery, in the order shown in the editor. Existing missing image files are intentional placeholders. Replace them using the image picker; never upload private or unapproved photos. The default interval is 6000 milliseconds.

All 7 previous member records, 86 publication entries, six research cards, three news cards, five media entries, and three slideshow slots are preserved from the prior migration. Review former Auburn affiliations, public email addresses, bibliographic records and image permissions before launch.

## Developer notes

The public site is static HTML/CSS/JS and loads eight JSON files from `data/`, using an embedded backup independently for each missing or invalid file. The editable JSON files take precedence. The detailed research descriptions accordion was removed. `.pages.yml` configures the separate, authenticated Pages CMS interface; it does not contain credentials. The site does not use `content.js` anymore. The hosted CMS is external to GitHub Pages and must be authorized by the owner. No database, Node installation or custom server is required.

Local testing: run `python -m http.server 8000` in the extracted folder and visit http://localhost:8000/. Double-clicking index.html displays embedded backup content; use the HTTP server to test CMS data edits.

Advanced visual layout changes still require HTML/CSS. Regular content edits do not.
