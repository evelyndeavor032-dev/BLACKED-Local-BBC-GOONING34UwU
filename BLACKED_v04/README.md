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
  },
  "media_player_classic": {
    "name": "Media Player Classic",
    "type": "exe",
    "path": "C:\\Program Files (x86)\\K-Lite Codec Pack\\MPC-HC64\\mpc-hc64.exe",
    "args": ["{video}"],
    "enabled": true,
    "autoDetected": false
  }
}
```

The same video can be opened with any enabled player at playback time. Uploading a video never locks it to a player.

## FFmpeg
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

The default interpreter command is `python`. If needed, set `pythonPath` in `config.json` to the full path of your `python.exe`, for example `C:\\Users\\YourName\\AppData\\Local\\Programs\\Python\\Python311\\python.exe`.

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

Open **CONTENT MANAGER** in the navigation or visit `http://localhost:3000/manage-content`.

Collections and categories are stored in the existing SQLite database. v0.6 adds tables and does not replace the existing videos table or media files.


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

The SQLite library is now treated as long-lived user data, separate from the application release.

- The database remains a standard SQLite file at `BLACKED_v04/database.db`. It can be inspected with DB Browser for SQLite, SQLiteStudio, or another SQLite-compatible tool.
- SQLite's built-in `PRAGMA user_version` records the database schema version. A `schema_migrations` table records applied schema milestones and timestamps.
- On first startup with an existing v0.6/v0.7 database, BLACKED creates a standalone pre-upgrade snapshot in `BLACKED_v04/database-backups/` before the application's schema initialization runs.
- Backups are produced with SQLite `VACUUM INTO` and checked with `PRAGMA integrity_check`. If the backup cannot be created and verified, startup stops rather than proceeding with the upgrade.
- A database stamped with a schema version newer than the running application supports is rejected safely; the application does not lower its version or attempt a downgrade.
- The personal database, SQLite WAL sidecars, and backup folder are ignored by Git so private library data is not accidentally committed.

### Upgrade and backup notes

Keep the entire `database-backups` folder. Do not delete old backups just because the application has been updated. For a manual backup, stop BLACKED Local first and copy `database.db` together with any relevant local data; the automatic migration snapshot is a standalone database file.

To inspect the database, open `database.db` in a SQLite viewer. For the safest inspection, stop BLACKED Local first or open the database read-only. The database stores library metadata and organization; it does not contain the actual video files, thumbnails, or HLS media.

**Permanent development rule:** every future release that changes the database must add an explicit, ordered migration, take and verify a backup before applying it, update the schema version only after the migration succeeds, and never silently downgrade or reset a user's library.


## BLACKED Local v0.9 — Additive Theme Catalogue

The theme catalogue introduces a second appearance without replacing the original design.

- **Original** remains the default theme and continues to use the existing `public/css/main.css` file, which is intentionally unchanged.
- **Inspired** is a new, independently maintained stylesheet at `public/css/blacked-inspired.css`.
- The shared page template loads both stylesheets; the new theme's selectors are scoped to the Inspired theme so they do not restyle the Original theme.
- A theme selector is available in the shared navigation.
- The selected theme is stored in the current browser's local storage and survives page navigation and server restarts.
- No database migration, media move, poster or thumbnail operation is performed by the theme feature.
- Upload, Host, plugin runtime, video processing, player registry and existing routes remain functionally unchanged.

The Inspired theme is an original implementation based on broad visual design cues, not a copied proprietary stylesheet. To switch appearances, use the **THEME** selector in the header.
