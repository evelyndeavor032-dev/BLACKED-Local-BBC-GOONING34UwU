# External players

`players.json` is managed automatically for common Windows players when detected.

Custom entry example:

{
  "my_player": {
    "name": "My Python Player",
    "type": "exe",
    "path": "C:\\Python\\python.exe",
    "args": ["C:\\players\\player.py", "{video}"],
    "enabled": true
  }
}

`{video}` is replaced with the absolute local video path when launched.
