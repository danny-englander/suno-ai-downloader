# Suno Music Downloader

A set of tools to download your music from Suno.ai with organized filenames and prompts.

## Setup

1. Clone this repository
2. Install Python requirements:
   ```bash
   pip3 install -r requirements.txt
   ```

## Usage

### 1. Download directly from a Suno song link (m4a)

Just paste one or more Suno song links — no browser, no CSV, no login needed:

```bash
# Single link
python3 suno-downloader.py "https://suno.com/song/db47609c-5347-4ee0-866e-32edf01b972e"

# Multiple links (they download in parallel)
python3 suno-downloader.py \
  "https://suno.com/song/db47609c-5347-4ee0-866e-32edf01b972e" \
  "https://suno.com/song/4c9a2f3e-1b2c-3d4e-8f9a-0b1c2d3e4f5a"

# Share links (https://suno.com/s/...) are also accepted
python3 suno-downloader.py "https://suno.com/s/XXXXXX"

# Batch: a text file with one link per line (lines starting with # are ignored)
python3 suno-downloader.py --batch links.txt

# Save somewhere specific / with a specific name / force overwrite
python3 suno-downloader.py "https://suno.com/song/<uuid>" --out-dir ~/Music/Suno
python3 suno-downloader.py "https://suno.com/song/<uuid>" -o my-track.m4a
python3 suno-downloader.py "https://suno.com/song/<uuid>" --force
```

Each download saves:
- `songs/<title>.m4a` — the audio (same stream quality the web player plays)
- `songs/<title>.txt` — metadata (title, clip ID, song URL, source link)

The tool resolves the clip UUID from the link, gets the title from Suno,
requests the playback rights and decrypts the audio stream exactly like the
Suno web player does, producing a valid `.m4a` file.

### 2. Download from a CSV (original batch method)

If you prefer the CSV workflow:

1. Login to https://suno.com/me
2. Open browser developer tools (F12)
3. Copy and paste the contents of `getData.js` into the console
4. Copy the output and save it to `songs.csv`

The script generates a CSV with:
- Formatted filenames (with random ID)
- Download URLs
- Original prompts and UUIDs

Then run:
```bash
python3 suno-downloader.py --csv songs.csv
```

### Features

- **Direct link download**: Suno song/share links → `.m4a`, no browser needed
- **Fast Parallel Downloads**: Downloads 4 files simultaneously
- **Smart File Handling**:
  - Skips existing files automatically (`--force` to overwrite)
  - Creates organized filenames from the song title
  - Preserves original UUIDs in text files
- **Progress Tracking**:
  - Real-time progress bars for each download
  - Download speed and size information
  - Completion summary with success/failure counts
- **Error Handling**:
  - Automatic retry on failed downloads (up to 3 attempts)
  - Detailed error reporting
  - Graceful handling of network issues

## Output Structure

```
songs/
  ├── song-name.m4a   # Audio (direct link mode)
  ├── song-name.txt   # Metadata (title, clip ID, song URL)
  ├── song-name-id-xxxxx.mp3  # Audio (CSV mode)
  └── song-name-id-xxxxx.txt  # Matching text file with prompt
```

## Files

- `suno-downloader.py` - Main downloader: direct Suno links or CSV
- `getData.js` - Browser script to extract song data (CSV mode)
- `requirements.txt` - Python package dependencies
- `songs.csv` - Generated list of songs to download (CSV mode)

## Technical Details

- Direct link mode uses Suno's internal web API (`studio-api-prod.suno.com`
  oembed + mango/rights endpoints), downloads the encrypted CDN stream and
  decrypts it with AES-GCM / AES-CTR, identical to browser playback.
- Uses Python's ThreadPoolExecutor for parallel downloads
- Configurable number of simultaneous downloads (default: 4)
- Progress bars powered by tqdm
- Robust error handling with automatic retries

## Notes

- Downloaded audio is stream quality (same as the web player), not the
  premium MP3/WAV/Stems exports. For studio-quality files, use Suno's
  official Download button when your plan's quota allows.
- Only download songs you created or have permission to save.
