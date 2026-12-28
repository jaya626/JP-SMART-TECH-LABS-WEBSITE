/**
 * Photo-real scroll animation for the home page hero.
 *
 * Everything on screen comes from one real photo, cut into layers in
 * public/hero-print/: an empty printer ("plate") plus the
 * gantry, print head, cables, screen and finished stag. Scrolling moves the
 * gantry and reveals the stag from the bed upwards, as a real print would.
 *
 * All coordinates are pixels in the 2688 x 1512 photo.
 */
export const PHOTO = { w: 2688, h: 1512, focusY: 0.62 };
/** Scroll timeline, 0 = top of hero, 1 = end. Change these to retime it. */
export const TIMELINE = {
    heroOut: [0.015, 0.075],
    print: [0.03, 0.5],
    noteLayers: [0.13, 0.17, 0.36, 0.4],
    lampOn: [0.5, 0.6],
    noteColours: [0.57, 0.61, 0.79, 0.83],
    lines: [0.87, 0.95],
    labels: [0.89, 0.995],
};
/** Filament colours the finished stag runs through: [layer, scroll start, scroll end]. */
export const COLOURS = [
    ['blue', 0.585, 0.635],
    ['green', 0.65, 0.7],
    ['yellow', 0.715, 0.765],
    ['orange', 0.775, 0.825],
];
const BED_Y = 1172; // bottom of the stag
const START_Y = 1134; // first layers are already down when the page loads
const TOP_Y = 716; // antler tips
const NOZZLE = { x: 1299, y: 708 }; // nozzle tip in the photo
const POS = {
    plate: [0, 0], soft: [0, 0], deer: [1070, 700], 'deer-blue': [1070, 700], 'deer-green': [1070, 700], 'deer-yellow': [1070, 700], rail: [910, 560], head: [1240, 460],
    loop: [1270, 220], screen: [1560, 1140], tubes: [1690, 490], cable: [1625, 690],
};
/** Camera: scroll, centre x, centre y, zoom. It glides through these without stopping. */
const CAMERA = [
    [0, 1312, 800, 1.5],
    [0.12, 1306, 985, 1.86],
    [0.3, 1300, 935, 1.9],
    [0.48, 1306, 815, 1.7],
    [0.62, 1290, 862, 1.68],
    [0.76, 1306, 872, 1.56],
    [0.89, 1344, 937, 1],
    [1, 1344, 937, 1],
];
// Slopes for a smooth curve through the camera keys that never overshoots
const SLOPES = CAMERA.map((k, i) => [1, 2, 3].map((c) => {
    if (i === 0 || i === CAMERA.length - 1)
        return 0;
    const a = CAMERA[i - 1], b = CAMERA[i + 1];
    const h0 = k[0] - a[0], h1 = b[0] - k[0];
    const d0 = (k[c] - a[c]) / h0, d1 = (b[c] - k[c]) / h1;
    return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
}));
function cameraAt(p) {
    let i = 0;
    while (i < CAMERA.length - 2 && p > CAMERA[i + 1][0])
        i++;
    const a = CAMERA[i], b = CAMERA[i + 1], h = b[0] - a[0];
    const t = clamp01((p - a[0]) / h), t2 = t * t, t3 = t2 * t;
    return [1, 2, 3].map((c) => (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * SLOPES[i][c - 1] + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * SLOPES[i + 1][c - 1]);
}
/** Solid stretches of the stag on every third row from y = 704: [x0, x1, x0, x1, ...]. */
const SPANS = [[], [], [], [], [], [1173, 1178, 1433, 1438], [1170, 1179, 1432, 1441], [1168, 1177, 1434, 1443], [1165, 1176, 1435, 1445], [1113, 1120, 1162, 1174, 1436, 1448, 1490, 1499], [1108, 1121, 1159, 1173, 1438, 1450, 1489, 1504], [1104, 1121, 1157, 1171, 1439, 1453, 1489, 1507], [1103, 1120, 1154, 1169, 1440, 1455, 1490, 1509], [1101, 1119, 1152, 1168, 1442, 1457, 1491, 1510], [1100, 1118, 1150, 1166, 1443, 1460, 1492, 1511], [1099, 1118, 1147, 1164, 1445, 1462, 1493, 1512], [1098, 1117, 1145, 1163, 1446, 1465, 1494, 1513], [1098, 1116, 1142, 1161, 1448, 1467, 1494, 1513], [1097, 1116, 1140, 1160, 1449, 1470, 1495, 1514], [1096, 1115, 1138, 1158, 1451, 1472, 1496, 1515], [1095, 1115, 1135, 1157, 1452, 1474, 1497, 1516], [1094, 1114, 1133, 1155, 1454, 1477, 1497, 1516], [1093, 1114, 1130, 1153, 1456, 1479, 1498, 1517], [1092, 1113, 1128, 1152, 1458, 1482, 1498, 1518], [1092, 1112, 1125, 1150, 1459, 1484, 1499, 1518], [1092, 1112, 1122, 1149, 1461, 1488, 1500, 1519], [1092, 1112, 1119, 1147, 1462, 1491, 1500, 1519], [1092, 1146, 1464, 1519], [1092, 1144, 1466, 1520], [1092, 1143, 1467, 1520], [1092, 1141, 1469, 1521], [1091, 1140, 1470, 1521], [1091, 1138, 1471, 1521], [1091, 1137, 1473, 1522], [1091, 1136, 1474, 1522], [1090, 1134, 1475, 1522], [1088, 1133, 1476, 1522], [1085, 1132, 1478, 1524], [1085, 1131, 1478, 1524], [1085, 1131, 1478, 1524], [1086, 1131, 1478, 1523], [1086, 1131, 1478, 1522], [1087, 1132, 1477, 1522], [1088, 1132, 1477, 1521], [1088, 1133, 1476, 1521], [1089, 1133, 1476, 1520], [1090, 1134, 1475, 1519], [1090, 1135, 1474, 1518], [1091, 1135, 1219, 1225, 1391, 1399, 1473, 1517], [1092, 1136, 1217, 1227, 1390, 1401, 1472, 1516], [1095, 1137, 1216, 1228, 1389, 1402, 1472, 1514], [1097, 1139, 1215, 1228, 1389, 1404, 1471, 1513], [1099, 1140, 1215, 1229, 1389, 1404, 1469, 1511], [1102, 1143, 1215, 1229, 1389, 1404, 1468, 1509], [1104, 1147, 1215, 1230, 1388, 1404, 1464, 1507], [1106, 1151, 1215, 1231, 1387, 1404, 1460, 1504], [1108, 1156, 1215, 1231, 1386, 1403, 1454, 1502], [1111, 1160, 1216, 1232, 1385, 1403, 1450, 1499], [1114, 1166, 1216, 1233, 1384, 1403, 1445, 1496], [1117, 1171, 1216, 1234, 1383, 1402, 1440, 1493], [1121, 1176, 1217, 1235, 1382, 1401, 1435, 1490], [1126, 1181, 1217, 1236, 1381, 1401, 1429, 1487], [1130, 1187, 1218, 1237, 1380, 1400, 1423, 1483], [1135, 1193, 1218, 1238, 1379, 1399, 1418, 1479], [1140, 1200, 1219, 1239, 1378, 1399, 1410, 1473], [1146, 1208, 1220, 1240, 1376, 1467], [1151, 1242, 1374, 1462], [1157, 1243, 1372, 1457], [1163, 1246, 1370, 1450], [1169, 1249, 1367, 1444], [1176, 1251, 1365, 1438], [1183, 1254, 1362, 1430], [1191, 1257, 1359, 1423], [1198, 1260, 1356, 1417], [1206, 1263, 1353, 1410], [1220, 1266, 1349, 1403], [1163, 1166, 1226, 1269, 1347, 1395], [1157, 1181, 1232, 1271, 1346, 1387, 1436, 1459], [1154, 1194, 1235, 1273, 1344, 1381, 1415, 1460], [1153, 1209, 1239, 1274, 1342, 1378, 1397, 1460], [1153, 1221, 1242, 1276, 1341, 1376, 1391, 1461], [1154, 1227, 1243, 1277, 1339, 1374, 1387, 1460], [1154, 1230, 1245, 1279, 1338, 1373, 1385, 1460], [1155, 1234, 1247, 1281, 1336, 1460], [1156, 1238, 1249, 1283, 1334, 1458], [1158, 1241, 1249, 1285, 1332, 1456], [1159, 1455], [1160, 1454], [1163, 1453], [1165, 1451], [1167, 1450], [1169, 1447], [1172, 1445], [1172, 1442], [1175, 1439], [1176, 1436], [1182, 1433], [1184, 1431], [1187, 1428], [1191, 1427], [1193, 1422], [1200, 1415], [1215, 1402], [1234, 1390], [1241, 1380], [1245, 1374], [1247, 1371], [1248, 1371], [1248, 1370], [1248, 1371], [1248, 1371], [1248, 1371], [1247, 1371], [1247, 1372], [1248, 1372], [1248, 1373], [1248, 1373], [1249, 1373], [1249, 1373], [1250, 1372], [1249, 1372], [1249, 1372], [1249, 1371], [1251, 1370], [1251, 1370], [1251, 1369], [1252, 1368], [1252, 1368], [1252, 1367], [1252, 1367], [1251, 1368], [1251, 1368], [1251, 1369], [1251, 1369], [1251, 1370], [1251, 1370], [1250, 1370], [1249, 1371], [1249, 1372], [1246, 1373], [1245, 1374], [1244, 1374], [1244, 1375], [1244, 1376], [1242, 1376], [1242, 1378], [1241, 1378], [1240, 1379], [1239, 1380], [1239, 1381], [1238, 1381], [1238, 1382], [1238, 1383], [1240, 1384], [1249, 1384], [1259, 1383], [1264, 1382], [1275, 1379]];
/** The four filament tubes and the lower cable, traced from the photo. */
const TUBES = [
    [[1706, 507], [1734, 508], [1759, 525], [1778, 550], [1806, 588], [1824, 631], [1829, 681], [1821, 731], [1797, 786]],
    [[1706, 507], [1736, 509], [1778, 550], [1815, 594], [1843, 638], [1859, 688], [1864, 730], [1864, 786]],
    [[1706, 507], [1736, 509], [1778, 550], [1821, 591], [1865, 631], [1902, 669], [1934, 712], [1960, 786]],
    [[1706, 507], [1736, 509], [1778, 550], [1821, 591], [1871, 631], [1915, 666], [1959, 703], [2004, 786]],
];
const CABLE = [[1664, 700], [1654, 735], [1646, 780], [1644, 830], [1646, 890], [1657, 950], [1674, 1000], [1689, 1045], [1693, 1085], [1686, 1120], [1678, 1152]];
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const range = (p, a, b) => clamp01((p - a) / (b - a));
export const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
/** Point at t (0..1) on a smooth curve through pts. */
function along(pts, t) {
    const n = pts.length - 1;
    const f = Math.min(t * n, n - 1e-6);
    const i = Math.floor(f);
    const u = f - i;
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
    const q = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
    return [q(0), q(1)];
}
export async function createPrintScene(canvas, base) {
    const names = Object.keys(POS);
    const img = {};
    // Big or high-density screens get the background at double resolution
    // (AI-upscaled, plate-2x.webp); phones keep the lighter one.
    const hd = (canvas.clientWidth || window.innerWidth) * (window.devicePixelRatio || 1) > 1700;
    await Promise.all(names.map(async (n) => {
        const im = new Image();
        im.src = `${base}hero-print/${n === 'plate' && hd ? 'plate-2x' : n}.webp`;
        await im.decode();
        img[n] = im;
    }));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx)
        throw new Error('Canvas is not available');
    // the cable loop is stretched here so it follows the print head
    const loopBuf = document.createElement('canvas');
    loopBuf.width = 900;
    loopBuf.height = 400;
    const loopCtx = loopBuf.getContext('2d');
    const LOOP_X = 1010;
    // plate and blur merged once, so close shots cost a single full-screen draw
    // (kept at the plate's own resolution, so the HD plate stays sharp)
    const closePlate = document.createElement('canvas');
    closePlate.width = img.plate.width;
    closePlate.height = img.plate.height;
    const closeCtx = closePlate.getContext('2d', { alpha: false });
    closeCtx.drawImage(img.plate, 0, 0);
    closeCtx.drawImage(img.soft, 0, 0, closePlate.width, closePlate.height);
    // room darkness as a small ready-made picture, cheaper than a live gradient
    const shade = document.createElement('canvas');
    shade.width = shade.height = 128;
    const shadeCtx = shade.getContext('2d');
    const sg = shadeCtx.createRadialGradient(64, 64, 2, 64, 64, 64);
    sg.addColorStop(0, 'rgba(4,7,11,.12)');
    sg.addColorStop(0.2, 'rgba(4,7,11,.62)');
    sg.addColorStop(0.5, 'rgba(4,7,11,1)');
    sg.addColorStop(1, 'rgba(4,7,11,1)');
    shadeCtx.fillStyle = sg;
    shadeCtx.fillRect(0, 0, 128, 128);
    // filament tubes at low resolution, for when they are out of focus
    const tubeBuf = document.createElement('canvas');
    tubeBuf.width = 110;
    tubeBuf.height = 170;
    const tubeCtx = tubeBuf.getContext('2d');
    // soft-edged colour change on the stag
    const dyeBuf = document.createElement('canvas');
    dyeBuf.width = dyeBuf.height = 480;
    const dyeCtx = dyeBuf.getContext('2d');
    let quality = 1, slow = 0, W = 1, H = 1, dpr = 1, scale = 1, ox = 0, oy = 0, headX = 0, headV = 0, time = 0, soft = 0;
    const resize = () => {
        W = canvas.clientWidth || 1;
        H = canvas.clientHeight || 1;
        dpr = Math.min(window.devicePixelRatio || 1, 2, 2560 / W) * quality;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
    };
    resize();
    const setCamera = (p) => {
        const [camX, camY, zoom] = cameraAt(p);
        const tall = W / H < 1; // phones already see the printer close up
        const z = 1 + (zoom - 1) * (tall ? 0.22 : 1);
        scale = Math.max(W / PHOTO.w, H / PHOTO.h) * z;
        const vw = W / scale, vh = H / scale;
        const restY = (PHOTO.h - Math.max(H / PHOTO.h, W / PHOTO.w) ** -1 * H) * PHOTO.focusY + (H / Math.max(W / PHOTO.w, H / PHOTO.h)) / 2;
        const close = clamp01((zoom - 1) / 0.5);
        soft = ease(range(zoom, 1.12, 1.55)) * (tall ? 0.6 : 1);
        const cx = tall ? 1318 : camX;
        const cy = lerp(restY, tall ? 900 + (camY - 900) * 0.3 : camY, close);
        ox = Math.max(0, Math.min(PHOTO.w - vw, cx - vw / 2));
        oy = Math.max(0, Math.min(PHOTO.h - vh, cy - vh / 2));
    };
    // Layers are placed in photo pixels; the plate may be stored larger.
    const layer = (n, dx = 0, dy = 0) => n === 'plate'
        ? ctx.drawImage(img.plate, 0, 0, PHOTO.w, PHOTO.h)
        : ctx.drawImage(img[n], POS[n][0] + dx, POS[n][1] + dy);
    const rope = (pts, passes, c = ctx) => {
        c.lineCap = 'butt';
        c.lineJoin = 'round';
        for (const [w, color, shift] of passes) {
            c.beginPath();
            pts.forEach(([x, y], i) => (i ? c.lineTo(x + shift, y) : c.moveTo(x + shift, y)));
            c.lineWidth = w;
            c.strokeStyle = color;
            c.stroke();
        }
    };
    const drawCables = (dy) => {
        const real = 1 - clamp01(dy / 6); // at rest, show the photographed cables
        if (real < 1) {
            const b = ease(clamp01(dy / 170));
            const blurred = soft > 0.02;
            if (blurred) {
                tubeCtx.setTransform(1, 0, 0, 1, 0, 0);
                tubeCtx.clearRect(0, 0, 110, 170);
                tubeCtx.setTransform(0.25, 0, 0, 0.25, -1660 * 0.25, -430 * 0.25);
            }
            TUBES.forEach((tube, k) => {
                const end = tube[tube.length - 1];
                const P0 = [1706, 507 + dy], C1 = [1724 + k * 5, lerp(470, 560, b)], C2 = [end[0] - 12, 560 - k * 12];
                const pts = [];
                for (let i = 0; i <= 30; i++) {
                    const t = i / 30, u = 1 - t;
                    const q = along(tube, t);
                    const m = u * u * u, n = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t;
                    pts.push([
                        lerp(q[0], m * P0[0] + n * C1[0] + r * C2[0] + s * end[0], b),
                        lerp(q[1] + dy * u * u, m * P0[1] + n * C1[1] + r * C2[1] + s * end[1], b),
                    ]);
                }
                ctx.globalAlpha = 1 - soft;
                rope(pts, [[8, 'rgba(20,20,20,.45)', 1.5], [6.6, '#8b8b94', 0], [4.4, '#b9b9c3', -0.5], [1.7, '#dedee8', -1.2]]);
                ctx.globalAlpha = 1;
                if (blurred)
                    rope(pts, [[13, 'rgba(178,178,190,.55)', 0]], tubeCtx);
            });
            if (blurred) {
                ctx.globalAlpha = soft;
                ctx.drawImage(tubeBuf, 1660, 430, 440, 680);
                ctx.globalAlpha = 1;
            }
            const top = 700 + dy;
            const pts = [];
            for (let i = 0; i <= 24; i++) {
                const [x, y] = along(CABLE, i / 24);
                const f = (y - 700) / 452;
                pts.push([x + Math.sin(f * Math.PI) * dy * 0.05, lerp(top, 1152, f)]);
            }
            rope(pts, [[17, '#0b0b0c', 0], [9, '#1b1c1d', -1.5], [2.5, '#3a3b3d', -4]]);
        }
        if (real > 0) {
            ctx.globalAlpha = real * (1 - soft);
            layer('tubes');
            if (soft > 0.02) {
                tubeCtx.setTransform(0.14, 0, 0, 0.14, -1660 * 0.14, -430 * 0.14);
                tubeCtx.clearRect(1660, 430, 800, 1300);
                tubeCtx.imageSmoothingQuality = 'high';
                tubeCtx.drawImage(img.tubes, POS.tubes[0], POS.tubes[1]);
                ctx.globalAlpha = real * soft;
                ctx.drawImage(tubeBuf, 1660, 430, 110 / 0.14, 170 / 0.14);
            }
            ctx.globalAlpha = real;
            layer('cable');
            ctx.globalAlpha = 1;
        }
    };
    const drawLoop = (dx, dy) => {
        // left end rides on the head, right end stays on the gantry motor
        const map = (x) => {
            const t = range(x, 1300, 1696);
            return x + dx * (1 - (dx > 0 ? t : ease(t)));
        };
        loopCtx.clearRect(0, 0, loopBuf.width, loopBuf.height);
        const step = 6;
        for (let sx = 0; sx < img.loop.width; sx += step) {
            const w = Math.min(step, img.loop.width - sx);
            const a = Math.round(map(1270 + sx) - LOOP_X), b = Math.round(map(1270 + sx + w) - LOOP_X);
            if (b > a)
                loopCtx.drawImage(img.loop, sx, 0, w, 400, a, 0, b - a, 400);
        }
        ctx.drawImage(loopBuf, LOOP_X, POS.loop[1] + dy);
    };
    const spansAt = (y) => SPANS[Math.max(0, Math.min(SPANS.length - 1, Math.round((y - 704) / 3)))];
    const drawStag = (y, hot) => {
        const s = spansAt(y);
        // seen slightly from above, so a wide cut shows its flat top
        const wide = s.length === 2 && y > 990 ? (s[1] - s[0]) / 2 : 0;
        const ry = wide * 0.085 * clamp01((y - 960) / 170) * hot;
        const top = y - 700;
        // contact shadow and a little orange bounce on the print bed
        ctx.save();
        ctx.translate(1309, 1173);
        ctx.scale(1, 0.1);
        const g = ctx.createRadialGradient(0, 0, 50, 0, 0, 112);
        g.addColorStop(0, 'rgba(22,9,4,.75)');
        g.addColorStop(0.55, 'rgba(60,20,6,.35)');
        g.addColorStop(1, 'rgba(60,20,6,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-120, -120, 240, 240);
        ctx.restore();
        if (top < 480)
            ctx.drawImage(img.deer, 0, top, 480, 480 - top, 1070, y, 480, 480 - top);
        if (hot <= 0)
            return;
        if (ry > 0.5) {
            const cx = (s[0] + s[1]) / 2;
            ctx.fillStyle = '#c9481a';
            ctx.beginPath();
            ctx.ellipse(cx, y, wide, ry, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f4783a';
            ctx.beginPath();
            ctx.ellipse(cx, y - 0.8, wide - 3, Math.max(0.5, ry - 1.5), 0, 0, Math.PI * 2);
            ctx.fill();
        }
        // freshly laid plastic catches the light
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5 * hot;
        ctx.drawImage(img.deer, 0, top, 480, 3, 1070, y, 480, 3);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    };
    /** New colour climbs the stag from the bed up, with a soft edge. */
    const drawColour = (p) => {
        let under = 'deer';
        for (const [name, a, b] of COLOURS) {
            const t = ease(range(p, a, b));
            if (t <= 0)
                break;
            const next = (name === 'orange' ? 'deer' : `deer-${name}`);
            if (t >= 1) {
                under = next;
                continue;
            }
            if (under !== 'deer')
                layer(under);
            const edge = lerp(520, 170, t);
            dyeCtx.globalCompositeOperation = 'copy';
            dyeCtx.drawImage(img[next], 0, 0);
            dyeCtx.globalCompositeOperation = 'destination-in';
            const g = dyeCtx.createLinearGradient(0, edge - 28, 22, edge + 28);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(1, '#000');
            dyeCtx.fillStyle = g;
            dyeCtx.fillRect(0, 0, 480, 480);
            ctx.drawImage(dyeBuf, 1070, 700);
            return;
        }
        if (under !== 'deer')
            layer(under);
    };
    const glow = (x, y, r, rgb, a, sy = 1) => {
        if (a <= 0)
            return;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, sy);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgba(${rgb},${a})`);
        g.addColorStop(0.35, `rgba(${rgb},${a * 0.42})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
    };
    const drawScreen = (pct, on) => {
        layer('screen');
        if (on <= 0)
            return;
        ctx.globalAlpha = on;
        ctx.fillStyle = '#080c12';
        ctx.fillRect(1594, 1168, 118, 63);
        ctx.fillStyle = '#e9eef5';
        ctx.font = '600 27px Inter, sans-serif';
        ctx.fillText(`${Math.round(pct * 100)}%`, 1602, 1202);
        ctx.fillStyle = '#2a3340';
        ctx.fillRect(1602, 1213, 100, 6);
        ctx.fillStyle = '#ff6a1f';
        ctx.fillRect(1602, 1213, 100 * pct, 6);
        ctx.globalAlpha = 1;
    };
    const draw = (p, dt) => {
        time += dt;
        // if this device cannot keep up, lower the picture resolution a little
        slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
        if (slow > 24 && quality > 0.6) {
            quality -= 0.15;
            slow = 0;
            resize();
        }
        setCamera(p);
        const q = range(p, TIMELINE.print[0], TIMELINE.print[1]);
        const y = lerp(START_Y, TOP_Y, q);
        const done = ease(range(p, TIMELINE.print[1], TIMELINE.print[1] + 0.04));
        const dy = lerp(y - NOZZLE.y, 0, done);
        const lamp = ease(range(p, TIMELINE.lampOn[0], TIMELINE.lampOn[1]));
        // sweep the nozzle across whatever is solid on this layer
        const s = spansAt(y);
        let target = 0;
        if (s.length && done < 0.5) {
            let total = 0;
            for (let i = 0; i < s.length; i += 2)
                total += s[i + 1] - s[i];
            let at = (0.5 - 0.5 * Math.cos(time * 1.15 + p * 60)) * total;
            let i = 0;
            while (i < s.length - 2 && at > s[i + 1] - s[i]) {
                at -= s[i + 1] - s[i];
                i += 2;
            }
            target = s[i] + at - NOZZLE.x;
        }
        target *= 1 - done;
        // a spring keeps the head gliding, even when it hops between antlers
        if (dt) {
            const w = 9, x = headX - target, e = Math.exp(-w * dt), v = (headV + w * x) * dt;
            headX = target + (x + v) * e;
            headV = (headV - w * v) * e;
        }
        else {
            headX = target;
            headV = 0;
        }
        const k = scale * dpr;
        ctx.setTransform(k, 0, 0, k, -ox * k, -oy * k);
        // The photo is enlarged in the close shots: use the best scaling there.
        ctx.imageSmoothingQuality = quality < 1 ? 'medium' : 'high';
        if (soft >= 1)
            ctx.drawImage(closePlate, 0, 0, PHOTO.w, PHOTO.h);
        else
            layer('plate');
        if (soft > 0 && soft < 1) {
            ctx.globalAlpha = soft;
            ctx.drawImage(img.soft, 0, 0, PHOTO.w, PHOTO.h);
            ctx.globalAlpha = 1;
        }
        drawCables(dy);
        drawStag(lerp(y, 700, done), 1 - done);
        if (done >= 1)
            drawColour(p);
        layer('rail', 0, dy);
        drawLoop(headX, dy);
        layer('head', headX, dy);
        drawScreen((BED_Y - y) / (BED_Y - TOP_Y), 1 - lamp);
        // the room starts dark, lit by the print; the desk lamp comes on at the end
        const dark = lerp(0.6, 0.3, ease(range(p, 0.02, 0.3))) * (1 - lamp);
        if (dark > 0) {
            const nx = NOZZLE.x + headX * 0.4, ny = NOZZLE.y + dy + 30;
            const vw = W / scale, vh = H / scale;
            // sample the shade so that its bright centre sits on the nozzle
            const k2 = 128 / 2880;
            ctx.globalAlpha = dark;
            ctx.drawImage(shade, Math.max(0, (ox - nx + 1440) * k2), Math.max(0, (oy - ny + 1440) * k2), vw * k2, vh * k2, ox, oy, vw, vh);
            ctx.globalAlpha = 1;
        }
        glow(NOZZLE.x + headX, NOZZLE.y + dy, 150, '255,150,70', 0.36 * (1 - done));
        glow(2085, 575, 130, '255,214,150', 0.75 * lamp, 0.5);
        glow(2040, 760, 720, '255,190,120', 0.17 * lamp, 1);
        glow(2060, 1290, 620, '255,180,105', 0.24 * lamp, 0.22);
    };
    return { draw, resize, project: (x, yy) => [(x - ox) * scale, (yy - oy) * scale] };
}
