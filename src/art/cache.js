// Drawing a character from shapes is expensive, so each pose is painted once into its own canvas and then
// reused. A run cycle has a limited number of poses, so after a second or two almost every frame is a copy.

const MAX_PIXELS = 14e6; // about 55 MB of poses; the least recently used are dropped beyond that
const poses = new Map();
let pixels = 0;

/**
 * Draw the pose called `key` with its origin at (x, y). `box` = [left, top, width, height] of the art around
 * that origin; `paint(ctx)` draws it around (0, 0) the first time.
 */
export function drawPose(c, key, box, x, y, paint) {
  const [left, top, width, height] = box;
  let img = poses.get(key);
  if (img) poses.delete(key); // re-inserted below, so the Map stays in least-recently-used order
  else {
    img = document.createElement('canvas');
    img.width = width;
    img.height = height;
    const g = img.getContext('2d');
    g.translate(-left, -top);
    paint(g);
    pixels += width * height;
  }
  poses.set(key, img);
  while (pixels > MAX_PIXELS && poses.size > 1) {
    const [oldKey, old] = poses.entries().next().value;
    poses.delete(oldKey);
    pixels -= old.width * old.height;
    old.width = old.height = 0; // hands the memory back straight away (matters on iPhones)
  }
  c.drawImage(img, x + left, y + top);
}
