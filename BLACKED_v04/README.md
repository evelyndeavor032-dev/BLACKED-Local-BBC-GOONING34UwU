# BLACKED Local v0.4

A local Node.js + SQLite cinematic video library with FFmpeg processing and an explicit external-player registry.

## v0.4 additions
- JSON player registry with stable IDs such as `vlc` and `media_player_classic`
- Automatic Windows detection, including K-Lite Codec Pack MPC-HC64
- Add/edit/enable/disable/delete player entries from the Players page
- Player arguments support `{video}` replacement
- Python player entries are supported by pointing `path` at the Python interpreter and putting the script in `args`
- Drag-and-drop upload UI
- Optional custom thumbnail upload
- Processing status polling
- Video metadata editor
- Favorites
- Regenerate thumbnail at a chosen timestamp
- Generate/rebuild HLS per video
- Delete video + generated HLS + thumbnails
- Optional automatic HLS via `config.json`

## Player registry
`players/players.json` intentionally uses one object per player:

```json
{
  "vlc": {
    "name": "VLC",
    "type": "exe",
    "path": "C:\\Program Files\\VideoLAN\\VLC\\vlc.exe",
    "args": ["{video}"],
    "enabled": true,
    "autoDetected": true
  }
}
```

The same video can be opened with any enabled player at playback time. Uploading a video never locks it to a player.

## FFmpeg and setup
Install Node.js and FFmpeg. Make `ffmpeg` and `ffprobe` available on PATH, or set absolute paths in `config.json`.

Run:

```bat
npm install
npm start
```

Then open `http://localhost:3000`.

## HLS
`autoHls: false` is recommended for normal imports because HLS transcoding is CPU- and storage-intensive. Individual videos can be converted from their watch page.

## Logos
The supplied assets remain isolated under `logos-trademarks/`:
- `wordmarks/blacked-wordmark-wide.png`
- `logo/blacked-square.png`

## BLACKED Vibrator Plugins (v0.5)

BLACKED can manually launch and stop your own local Python scripts while the website remains open.

1. Put your `.py` scripts directly inside `vibrator-plugins/`.
2. Start BLACKED with `npm start` and open `http://localhost:3000/plugins`.
3. Press **START** beside a script to launch it, or **STOP** to terminate it.
4. The page displays each process state and its recent console output.

### Python interpreter

The default interpreter command is `python`. If needed, set `pythonPath` in `config.json` to the full path of your `python.exe`.

Plugin scripts are intentionally excluded from Git by the root `.gitignore`; keep your private scripts on your own PC. Only direct `.py` files in `vibrator-plugins/` are discoverable. The plugin API is restricted to loopback requests, and the server binds to `127.0.0.1`.

**Note:** hidden-window mode suppresses the Python console window, not GUI windows intentionally opened by a script. Python dependencies must already be installed in the selected interpreter environment.

## BLACKED Local v0.6 — Content Manager

The v0.6 Content Manager adds owner-controlled organization for videos already imported into the library.

- Create, rename and delete categories.
- Existing v0.5 video categories are migrated into the manager on startup.
- Renaming a category updates the matching video metadata; deleting one moves those videos to Uncategorized.
- Create weekly, featured, popular and custom collections.
- Add existing library videos to collections without copying or moving their files.
- Mark collections as featured to display them on the homepage.
- Browse collections from the Categories page.
- The original Upload page, Upload button, upload form, and upload API workflow are intentionally unchanged.

The owner manages organization from the private Host workspace at `/host`.

## BLACKED Local v0.7 — Host

- The public-facing CONTENT MANAGER navigation entry is removed and replaced by HOST.
- Set a unique `hostPassword` in `config.json`, restart the server, then sign in at `http://localhost:3000/host`.
- Host sessions use an HttpOnly, SameSite=Strict cookie and expire after 12 hours. Repeated failed logins are temporarily throttled.
- Host management API routes require a valid session and loopback/same-origin requests.
- Create, edit and delete categories; create/delete collections; feature collections on the homepage; and assign existing videos to collections.
- Existing category/collection data remains in SQLite. Deleting categories sets matching videos to Uncategorized; deleting collections removes only collection membership links.
- The existing UPLOAD button, page, form and `/api/upload` workflow are not modified by this feature.

Do not share your local `config.json` file. Keep BLACKED Local bound to localhost unless you add appropriate authentication, HTTPS and deployment security.

## BLACKED Local v0.8 — Database Compatibility

The SQLite library is treated as long-lived user data, separate from the application release.

- The database remains a standard SQLite file at `BLACKED_v04/database.db`.
- `PRAGMA user_version` and a `schema_migrations` table track schema milestones.
- Existing databases are backed up and integrity-checked before migrations.
- A database stamped with a newer schema version is rejected safely; the application does not silently downgrade it.
- Personal database files, WAL sidecars and backups are ignored by Git.

Keep the entire `database-backups` folder. Do not casually separate a live database from its WAL sidecar files. The database stores library metadata and organization, not the actual videos, thumbnails or HLS media.

## BLACKED Local v0.9 — Additive Theme Catalogue

The theme catalogue adds a second appearance without replacing the original design.

- **Original** remains the default theme. `public/css/main.css` remains untouched.
- **Inspired** is an independent stylesheet, scoped to the Inspired theme.
- Theme choice is stored in this browser's local storage and survives navigation and server restarts.
- No database migration, media move, poster or thumbnail operation is performed by the theme feature.
- Upload, Host, plugin runtime, video processing, player registry and existing routes remain functionally unchanged.

### Inspired video player

- The Original theme retains the existing native HTML5 video controls.
- The Inspired theme uses the locally installed Plyr player with a restrained red accent, playback speed menu, volume, seek timeline, timestamps, captions support, Picture-in-Picture where supported, and fullscreen.
- Plyr's browser assets are copied from the npm package into `public/vendor/plyr/` automatically by the `postinstall` script.
- Run `npm install` after updating the application. The player does not depend on a third-party CDN.
- Existing HLS setup remains in place; browser support depends on the browser's native HLS support or the existing Hls.js integration.

The Inspired appearance is an independent implementation based on broad visual design cues, not a copied proprietary stylesheet. Use the **THEME** selector in the header to switch appearances.
