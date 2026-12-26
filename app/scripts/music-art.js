/**
 * The drawings behind the music panel's pictures. They run in a page of the
 * site, for its fonts (scripts/build-music-panel.mjs, which defines
 * displayFont, sansFont, drawLogo and productById), and are saved as files:
 * drawn by the visitor's browser they held up the shop for seconds.
 */
const COBALT = "#1a2ab4";
const IVORY = "#e4dfd3";
const INK = "#131416";
const RECORD = { r: 0.1505, label: 0.05 };

/** A steady random sequence: the same print every time. */
function random(seed) {
    let s = seed;
    return () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
    };
}
/** The sleeve of Vol. 01, drawn after the product's photo: a worn paper, the name, and a moon coming up in coarse grain. */
function drawVol01(ctx) {
    const S = 1024;
    const rnd = random(11);
    ctx.fillStyle = "#d9d2c3";
    ctx.fillRect(0, 0, S, S);
    // The night, and the moon with its light from the upper left.
    const [x, y, w, h] = [122, 392, 780, 520];
    ctx.fillStyle = "#17171a";
    ctx.fillRect(x, y, w, h);
    const moon = { x: x + w * 0.92, y: y + h * 1.62, r: w * 0.93 };
    const image = ctx.getImageData(x, y, w, h);
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const [dx, dy] = [(i + x - moon.x) / moon.r, (j + y - moon.y) / moon.r];
            const d = Math.hypot(dx, dy);
            const grain = rnd();
            let v = grain > 0.93 ? 70 + rnd() * 60 : 20 + grain * 22;
            if (d < 1) {
                // Bright at the edge, falling off inside; craters as slow waves.
                const rough = Math.sin(dx * 41 + Math.sin(dy * 33) * 2) * Math.sin(dy * 37 + Math.sin(dx * 29) * 2);
                const light = Math.max(0, 1 - (1 - d) * 2.1) * (0.82 - dx * 0.22) + rough * 0.09;
                v = light * 225 > grain * 235 ? 176 + rnd() * 42 : 30 + rnd() * 26;
            }
            const k = (j * w + i) * 4;
            [image.data[k], image.data[k + 1], image.data[k + 2]] = [v, v * 0.975, v * 0.93];
        }
    ctx.putImageData(image, x, y);
    ctx.fillStyle = INK;
    ctx.textBaseline = "alphabetic";
    ctx.font = `400 142px ${displayFont()}`;
    ctx.fillText("SESSIONS —", 122, 208);
    ctx.fillText("VOL. 01", 122, 352);
    // Handled: specks, and the ring of the record rubbed through.
    for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = rnd() > 0.5 ? "rgba(90,78,58,.10)" : "rgba(255,250,238,.13)";
        ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    ctx.strokeStyle = "rgba(255,250,238,.10)";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * 0.468, 0, Math.PI * 2);
    ctx.stroke();
    wear(ctx, S, rnd);
}
/** The back of a sleeve: the name, and what the store says of the record. */
function drawBack(volume) {
    return (ctx, logos) => {
        const S = 1024;
        const rnd = random(volume === "01" ? 31 : 37);
        ctx.fillStyle = "#d9d2c3";
        ctx.fillRect(0, 0, S, S);
        if (logos)
            drawLogo(ctx, logos["framed-black"], "framed-black", 252, 124, 340);
        ctx.fillStyle = INK;
        ctx.textBaseline = "alphabetic";
        ctx.font = `400 128px ${displayFont()}`;
        ctx.fillText("SESSIONS", 82, 366);
        ctx.fillText(`VOL. ${volume}`, 82, 502);
        ctx.fillStyle = COBALT;
        ctx.fillRect(82, 542, 122, 32);
        const { details, collection } = productById(`sessions-${volume}`);
        ctx.fillStyle = INK;
        ctx.font = `500 30px ${sansFont()}`;
        details.forEach((line, i) => {
            ctx.fillRect(82, 654 + i * 64, S - 164, 2);
            ctx.fillText(line, 82, 698 + i * 64);
        });
        ctx.fillRect(82, 654 + details.length * 64, S - 164, 2);
        ctx.font = `600 22px ${sansFont()}`;
        ctx.fillText(`RECTANGLE’S / ${collection.toUpperCase()}`, 82, 964);
        ctx.textAlign = "right";
        ctx.fillText("33⅓ RPM", S - 82, 964);
        ctx.textAlign = "left";
        wear(ctx, S, rnd);
    };
}
/** Edges and corners gone soft and brown. */
function wear(ctx, S, rnd) {
    for (let i = 0; i < 900; i++) {
        const [along, deep] = [rnd() * S, Math.pow(rnd(), 3) * 9];
        const [x, y] = [[along, deep], [along, S - deep], [deep, along], [S - deep, along]][i % 4];
        ctx.fillStyle = `rgba(118,100,72,${0.05 + rnd() * 0.12})`;
        ctx.beginPath();
        ctx.ellipse(x, y, 1 + rnd() * 3, 1 + rnd() * 2, rnd() * 3, 0, Math.PI * 2);
        ctx.fill();
    }
}
/** The whole face of a record: grooves with the light across them. Its label goes on top (drawLabel). */
function drawGrooves(ctx) {
    const S = 1024;
    const c = S / 2;
    const rnd = random(5);
    ctx.fillStyle = "#0b0b0c";
    ctx.fillRect(0, 0, S, S);
    const label = (RECORD.label / RECORD.r) * c;
    // The two fans of light a record always shows.
    const shine = ctx.createConicGradient(-0.75, c, c);
    for (const [at, v] of [[0, 0.52], [0.045, 0.16], [0.12, 0], [0.38, 0], [0.455, 0.15], [0.5, 0.42], [0.545, 0.15], [0.62, 0], [0.88, 0], [0.955, 0.16], [1, 0.52]])
        shine.addColorStop(at, `rgba(214,206,194,${v})`);
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.975, 0, Math.PI * 2);
    ctx.fill();
    // Grooves, with a wider gap between songs.
    const songs = [0.5, 0.62, 0.73, 0.85];
    for (let r = label + 26; r < c * 0.965; r += 1.7) {
        const gap = songs.some((s) => Math.abs(r / c - s) < 0.0035);
        ctx.strokeStyle = gap ? "rgba(4,4,5,.95)" : `rgba(5,5,6,${0.3 + rnd() * 0.45})`;
        ctx.lineWidth = gap ? 3 : 1;
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI * 2);
        ctx.stroke();
    }
}
/** The label: the logo over the hole, the title under it. */
function drawLabel(volume) {
    return (ctx, logos) => {
        const R = 512;
        ctx.fillStyle = "#d9d3c5";
        ctx.fillRect(0, 0, R * 2, R * 2);
        // The ring the press leaves.
        ctx.strokeStyle = "rgba(40,36,30,.2)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(R, R, R * 0.3, 0, Math.PI * 2);
        ctx.stroke();
        if (logos)
            drawLogo(ctx, logos["framed-black"], "framed-black", R, R * 0.44, R * 0.6);
        ctx.fillStyle = INK;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `400 ${R * 0.15}px ${displayFont()}`;
        ctx.fillText(`SESSIONS — VOL. ${volume}`, R, R * 1.52);
        ctx.fillStyle = COBALT;
        ctx.fillRect(R * 0.89, R * 1.68, R * 0.22, R * 0.045);
        ctx.textAlign = "left";
    };
}
/** Pressed fibres, for the felt's relief and its colour. */
function felt(base, contrast) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    const rnd = random(23);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 15000; i++) {
        const [x, y, a] = [rnd() * 512, rnd() * 512, rnd() * Math.PI * 2];
        const length = 3 + rnd() * 8;
        ctx.strokeStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${rnd() * contrast})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a + 0.7) * length * 0.6, y + Math.sin(a + 0.7) * length * 0.6, x + Math.cos(a) * length, y + Math.sin(a) * length);
        ctx.stroke();
    }
    return c;
}
function drawMat(ctx) {
    const S = 1024;
    ctx.drawImage(felt("#1b1b1c", 0.13), 0, 0, S, S);
    ctx.strokeStyle = ctx.fillStyle = IVORY;
    // The logo's rectangle, around the hole, and the name under it.
    const [w, h, line] = [S * 0.72, S * 0.142, S * 0.03];
    ctx.lineWidth = line;
    ctx.strokeRect((S - w) / 2, (S - h) / 2, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 62px ${displayFont()}`;
    ctx.fillText("RECTANGLE’S", S / 2, S * 0.655);
    // The ink sits in the felt: fibres show through.
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.5;
    ctx.drawImage(felt("#ffffff", 0.22), 0, 0, S, S);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
}
function drawBox(ctx, logos) {
    const [W, H] = [656, 528];
    ctx.fillStyle = "#1c1b1e";
    ctx.fillRect(0, 0, W, H);
    if (logos) {
        // The black logo, turned light.
        ctx.filter = "invert(1) brightness(.86)";
        drawLogo(ctx, logos["framed-black"], "framed-black", W / 2, 190, 430);
        ctx.filter = "none";
    }
    ctx.fillStyle = "#1d2fd0";
    ctx.fillRect(W / 2 - 58, 290, 116, 13);
    ctx.fillStyle = "#cfccc5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `500 34px ${sansFont()}`;
    ctx.letterSpacing = "4px";
    ctx.fillText("REPLACEMENT STYLUS", W / 2, 356);
    ctx.letterSpacing = "0px";
}
/** The back of the box: what it is, from the store's catalog. */
function drawBoxBack(ctx) {
    const [W, H] = [656, 528];
    ctx.fillStyle = "#1c1b1e";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#cfccc5";
    ctx.textBaseline = "middle";
    ctx.font = `400 62px ${displayFont()}`;
    ctx.fillText("REPLACEMENT STYLUS", 60, 120);
    ctx.font = `500 28px ${sansFont()}`;
    productById("needle-stylus").details.forEach((line, i) => {
        ctx.fillRect(60, 206 + i * 68, W - 120, 2);
        ctx.fillText(line, 60, 242 + i * 68);
    });
    ctx.fillStyle = "#1d2fd0";
    ctx.fillRect(60, 440, 116, 13);
}

/** Every picture: its size, how hard it is pressed, and what draws it. */
window.MUSIC_ART = {
  "sessions-01": [1024, 1024, 78, drawVol01],
  "sessions-01-back": [1024, 1024, 80, drawBack("01")],
  "sessions-02-back": [1024, 1024, 80, drawBack("02")],
  "record": [1024, 1024, 82, drawGrooves],
  "label-01": [768, 768, 86, drawLabel("01"), 1024],
  "label-02": [768, 768, 86, drawLabel("02"), 1024],
  "slipmat": [1024, 1024, 74, drawMat],
  "felt": [512, 512, 70, (ctx) => ctx.drawImage(felt("#808080", 0.5), 0, 0)],
  "felt-plain": [512, 512, 70, (ctx) => ctx.drawImage(felt("#1b1b1c", 0.13), 0, 0)],
  "stylus-box": [656, 528, 86, drawBox],
  "stylus-box-back": [656, 528, 86, drawBoxBack],
};
