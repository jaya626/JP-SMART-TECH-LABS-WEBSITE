# Bambu Studio slicing for the customise page

The customise page (`/customize`) sends each uploaded STL to the backend.
The backend slices it with the Bambu Studio command line and shows the
customer Bambu's own filament weight and print time, which the price is
worked out from (rates are set in Seller > Store Management > Custom
Print Pricing).

Until slicing is set up, the page still works: it shows a quick estimate
worked out in the browser and says so.

## 1. Export your presets from Bambu Studio

Use the printer, process and filament presets you really print with, so
the quote matches your machine.

1. Open Bambu Studio and pick your printer, a process (for example
   "0.20mm Standard") and each filament you sell.
2. For each one, use **File > Export > Export Preset Bundle** (or copy the
   preset `.json` files from your Bambu Studio user folder). You need
   *full* presets: if a file only has a few lines and an `"inherits"`
   entry, open the preset, save it as a new user preset and export again,
   or copy in the missing settings from the system preset it inherits.
3. Put the files in this folder:

   | File | What it is |
   | --- | --- |
   | `machine-0.4.json` | printer preset with the 0.4 mm nozzle |
   | `process-0.4.json` | process preset for the 0.4 mm nozzle |
   | `machine-0.2.json` | printer preset with the 0.2 mm nozzle (optional) |
   | `process-0.2.json` | process preset for the 0.2 mm nozzle (optional) |
   | `filament-pla.json` etc. | one filament preset per material |

4. Copy `profiles.example.json` to `profiles.json` and change the file
   names if yours differ. Leave out any nozzle or material you don't
   offer; the page then skips slicing for it and uses the estimate.

The customer's layer height and infill are written into a copy of the
process preset for every slice. Everything else (walls, top and bottom
layers, supports, speeds) comes from your preset, so set supports there
the way you would print a customer's part.

Resin is never sliced (Bambu Studio is an FDM slicer); it always uses the
estimate.

## 2. Tell the backend where Bambu Studio is

In `backend/.env`:

```
# Windows (Bambu Studio installed on this computer)
BAMBU_STUDIO_PATH=C:\Program Files\Bambu Studio\bambu-studio.exe

# Linux / Docker (see backend/Dockerfile)
BAMBU_STUDIO_PATH=/opt/bambu-studio/AppRun
BAMBU_STUDIO_WRAPPER=xvfb-run -a

# Optional
BAMBU_PROFILE_DIR=/app/slicer-profiles   # this folder by default
SLICER_TIMEOUT_MS=240000                 # longest one slice may take
SLICER_CONCURRENCY=1                     # slices at the same time
```

Restart the backend. `GET /api/v1/custom-print/slicer` should then answer
`"available": true` with the nozzles and materials it found. If it says
`false`, the backend log starts with `[SLICER]` and names the missing file.

## 3. Hosting on Render

Slicing needs Bambu Studio installed on the server, so the backend must
run from the Docker image in `backend/Dockerfile` instead of Render's
plain Node runtime:

1. In Render, create a new **Web Service** from the repository, choose
   **Docker**, set the root directory to `backend`.
2. Set the build argument `BAMBU_APPIMAGE_URL` to the Linux AppImage link
   of the Bambu Studio version you use, from
   https://github.com/bambulab/BambuStudio/releases (the Ubuntu 24.04
   AppImage).
3. Copy your environment variables over from the old service, plus the
   slicer ones above.
4. Choose an instance with at least 2 GB of memory: slicing a large model
   uses a lot of it. Each slice takes a few seconds to a few minutes.

Slices run one at a time by default and identical requests (same file,
same settings) are answered from a cache for 24 hours.
