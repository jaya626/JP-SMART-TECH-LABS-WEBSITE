# FDM printer 3D model

Source for `frontend/public/models/fdm-printer.glb`: an open-frame Cartesian desktop FDM printer, built procedurally with three.js.

## The model

- **Scale:** real size in metres: 41 cm wide, 70 cm tall including the spool, 57 cm deep.
- **Origin:** floor level, centre of the footprint, so it turns cleanly on a turntable. Y is up and +Z is the front.
- **Components:** one node each, every node pivoted at its own centre. They are `Frame`, `YAxis`, `Bed`, `PrintedPart`, `ZAxis`, `XGantry`, `Printhead`, `Spool`, `Electronics` and `Cables`.
- **Geometry and materials:** about 154k triangles in 54 meshes, one mesh per material per component. PBR materials (metal/roughness, clearcoat, sheen), plus a textured PEI sheet and a print-status screen.
- **What isn't included:** no background, floor, lights, text or logos.

## Rebuild after editing `printer-model.js`

```
python frontend/tools/printer-model/server.py
```

Open http://127.0.0.1:8765/export.html in Chrome or Edge. When the page shows "done", the server has written the new `public/models/fdm-printer.glb`. `info.json` lists its size, triangle count and bounds.

## Previews

`previews/` has renders of the exported GLB in a studio light setup.
