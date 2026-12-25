# Redmine CKEditor 5 v49.3.2

CKEditor 5 integration for Redmine 7. It stores formatted text as HTML
and uses Redmine's native attachment storage for pasted and uploaded images.

This plugin is a new implementation by HicknHack Software GmbH (https://github.com/hicknhack-software/redmine_ckeditor),
inspired by Akihiro Ono's [original Redmine CKEditor plugin](https://github.com/a-ono/redmine_ckeditor).
It shares no code with the previous plugin.

## Changed

* Updated CKEditor to version 49.3.2.
* Fixed migration issues, sometimes the thumbnails were not the full original image size.
* Viewing text in the `Activity` form was fixed. 
* A button (Administration → Plugins →  Redmine CKEditor plugin → Configure → Toolbar buttons) was added to load images from project attachments `selectAttachmentImage`.
* The view of text in `Issue - History - diff` form (Old/new/HTML) was fixed.

### OPALE theme compatibility

Fix compatibility with the `Opale` theme (https://github.com/gagnieray/custom-opale-builder)

1. Dowload builder

```
cd /var/www/redmine/themes/
git clone https://github.com/gagnieray/custom-opale-builder.git
cd custom-opale-builder/
git submodule update --init --recursive
```
2. Add/update _custom.scss

```
nano /var/www/redmine/themes/custom-opale-builder/src/opale/src/sass/_custom.scss
```

Addition text

```
textarea[hidden],
textarea[data-ckeditor5-active="true"],
.ck-editor ~ textarea {
  display: none !important;
}
```

3. Add/update application.scss

````
nano /var/www/redmine/themes/custom-opale-builder/src/opale/src/sass/application.scss
````

Add at last line

```
@use “custom”;
````

4. Add empty file if not exist

```
nano /var/www/redmine/themes/custom-opale-builder/src/_custom-variables.scss
```

5. Build and copy theme

```
cd /var/www/redmine/themes/custom-opale-builder/
./build -p

cd /var/www/redmine/themes/
rm -rf /var/www/redmine/themes/opale && mkdir -p /var/www/redmine/themes/opale && cp -r custom-opale-builder/dist/opale_customized/. /var/www/redmine/themes/opale/ 
```

## Compatibility

  - Redmine version                7.0.4.stable.25663
  - Ruby version                   3.4.13-p195 (2026-11-19) [x86_64-linux]
  - Rails version                  8.1.4.1
  - Database adapter               Mysql2
  - Redmine theme                  Opale
  - Git                            2.47.3

Redmine plugins:
  - additional_tags                4.7.0
  - additionals                    4.7.0
  - redmine_more_previews          5.0.9
  - redmine_subtask_list_accordion 2.4.0

## Install or upgrade

1. Put this repository at `$REDMINE_ROOT/plugins/redmine_ckeditor`.
2. Install Redmine's gems normally with `bundle install` (this plugin adds none).
3. Run the plugin migrations:

   ```sh
   bundle exec rake redmine:plugins:migrate RAILS_ENV=production
   ```

4. Precompile assets with Redmine's current asset task:

   ```sh
   bundle exec rake assets:precompile RAILS_ENV=production
   ```

5. Clear cache

   ```sh
   bundle exec rake tmp:cache:clear RAILS_ENV=production 
   ```

6. Restart Redmine `reboot` and select **CKEditor** under Administration → Settings →
   General → Text formatting.


## Automatic Rich migration

This is help, it do automaticly in step 3.

The first 2.0 migration automatically:

1. Finds every row in the legacy `rich_rich_files` table.
2. Recognizes the original Rich and `cw_rich` Paperclip directory/URL layouts.
3. Copies each original upload into Redmine's native `Attachment` storage.
4. Associates scoped files with their Redmine owner when possible.
5. Rewrites legacy image/link URLs in current and historical formatted content.
6. Stores the original content in `redmine_ckeditor_content_backups` so a plugin
   migration rollback can restore it.

The legacy table and original files are intentionally not deleted. Missing or
externally stored files are recorded as migration errors without damaging their
old references. After restoring missing files, retry and obtain a report with:

```sh
bundle exec rake redmine_ckeditor:migrate_legacy RAILS_ENV=production
```

As with every storage migration, make a database and uploads backup before the
upgrade. Rolling the plugin back to version 0 restores rewritten content and
deletes only the native attachments created by this migration; the original
Rich data remains available.


## Updating CKEditor

See [CHANGELOG.md](CHANGELOG.md) for release history and version-specific changes.

Normal Redmine deployments do not need Node.js `$REDMINE_ROOT/plugins/redmine_ckeditor` because compiled assets are
committed. To update the editor bundle:

```sh
npm install --save-exact ckeditor5@VERSION
npm audit --omit=dev
npm test
npm run build
npx playwright install --with-deps chromium
npm run test:browser
```

Sample
```
npm install --save-exact ckeditor5@49.3.2
```

## License

The redmine_ckeditor integration code is available under the [MIT License](LICENSE).

CKEditor itself is third-party software and is **not** relicensed by this
project's MIT License. CKEditor 5 is available under its own open-source and
commercial license options; see the official
[CKEditor licensing page](https://ckeditor.com/legal/ckeditor-licensing-options/)
for the current terms. Each user is responsible for deciding which CKEditor
license applies to their use and distribution, and for configuring the
corresponding license key. The plugin's default `GPL` key does not make that
decision for the user.