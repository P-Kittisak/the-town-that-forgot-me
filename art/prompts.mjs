// What every drawn picture in the game is asked to be. One look, one list, so nothing drifts.
// Round 1 (look test) holds only what the test needs: three designs of Ren, each in two looks, and the title picture.
// None of this has been sent to the image model yet (docs/PROGRESS.md, "ยังไม่ได้ลอง").

// Flat look: for the pixel treatment, so the picture survives being snapped to art/palette.json.
const LOOK = 'Clean thin lineart, crisp two-tone cel shading, flat colours, television anime key visual quality';
// Soft look: the one the earlier games settled on. For the inked-painting treatment, where the drawing is used as drawn.
const LOOK_SOFT = 'Very thin delicate lineart, soft cel shading with gentle gradients, glossy hair highlights, large detailed expressive anime eyes, television anime key visual quality';
// Scenes are paintings, not line drawings, and serve both treatments.
const SCENE_LOOK = 'simple shapes, clear silhouettes, limited colours, soft detailed brushwork';

const NO = 'worst quality, low quality, blurry, jpeg artifacts, artist name, signature, watermark, text, letters, numbers, logo, 3d render, photo, realistic';
const NO_BODY = `${NO}, white outline, sticker, extra fingers, missing fingers, fused fingers, bad hands, extra arms, extra legs, thick outline, bold lineart, western cartoon, comic style, nsfw, sensitive, cleavage, bare midriff, short skirt, tight clothes, cropped head, multiple people`;
// Red and purple carry meaning in this game (docs/DESIGN.md). Add this to the negative of each character who must
// not wear them. Yui (ribbon), Hina (miko outfit) and the girl with the umbrella wear red on purpose: leave it out.
export const NO_MEANING = 'red clothes, red scarf, red tie, purple clothes, purple hair';

/** A person on the flat light grey backdrop that art/tools/matte.py measures against. Keep time-of-day words out of here. */
const person = (text, extra = {}, look = LOOK) => ({
  width: 896, height: 1344, negative: NO_BODY,
  positive: `masterpiece, best quality, newest, highres, safe, original character. ${text} Front view, space above the head. ${look}. Plain flat light grey background, simple background.`, ...extra,
});

const cap = (t) => t[0].toUpperCase() + t.slice(1);

/**
 * Ren Akiyama, 24: calm, observant, slow to trust. Black hair and a dark coat are fixed by the design brief;
 * the three designs differ in the coat and in what he carries. The colours of the chosen one are copied into
 * the walking figure, so the drawing and the figure are the same person. No suit: that is Kuroda's mark.
 */
const REN_FACE = 'an adult 24-year-old Japanese man, lean build, slightly messy black hair with bangs falling just above tired dark grey eyes, pale skin, calm and watchful';
export const REN_A = `${REN_FACE}, wearing a long dark navy wool coat left open over a charcoal sweater, a grey knitted scarf, dark trousers, the strap of a worn canvas shoulder bag across his chest, arms relaxed at his sides`;
export const REN_B = `${REN_FACE}, wearing a dark charcoal trench coat over a white shirt with the collar open, dark trousers, holding a plain sealed envelope in one hand`;
export const REN_C = `${REN_FACE}, wearing a dark brown hooded field coat with the hood down, zipped halfway over a grey shirt, dark trousers, both hands in the coat pockets, a small travel bag over one shoulder`;

const REN_POSE = 'He stands facing the viewer, reserved, small closed mouth. Cowboy shot, looking at viewer.';
const REN_NO = `${NO_BODY}, ${NO_MEANING}, child, old, muscular, beard, glasses, hat, hood up, smile, wide eyes, surprised, 1girl`;
const ren = (design, look, extraNo = '') => person(`1boy, solo, handsome. ${cap(design)}. ${REN_POSE}`, { negative: `${REN_NO}${extraNo}` }, look);

/** Time of day is an argument, so a later morning or evening picture does not fight the helper. Only night exists so far. */
const NIGHT = {
  words: 'Night, after rain, wet ground reflecting lamp light, thin fog, deep muted blue shadows and warm amber lamps, muted night palette.',
  no: 'daytime, daylight, blue sky, sunlight',
};

/** Wide pictures with no people: the model is unreliable with several figures, and words never go in a picture. */
const scene = (text, time = NIGHT, extra = {}) => ({
  width: 1344, height: 768, negative: `${NO}, people, person, 1girl, 1boy, signboard text, thick outline, bold lineart, comic style, ${time.no}`,
  positive: `masterpiece, best quality, newest, highres, safe, scenery, no humans, background. ${text} ${time.words} Scenic television anime background painting, ${SCENE_LOOK}, clear perspective, no people.`, ...extra,
});

// The bench is wet with rain in the script, so it has no roof. No clock: the time 23:52 is a puzzle answer.
const TITLE_PLACE = 'A small rural Japanese railway station platform seen from the track side, two wet wooden benches, two old sodium lamps, a single track running away into dark forested mountains, the lights of a small town far below in the fog. One open red umbrella lies alone on the empty platform, the only red thing in the picture.';

export const PROMPTS = {
  'ren-a': ren(REN_A, LOOK),
  'ren-b': ren(REN_B, LOOK),
  'ren-c': ren(REN_C, LOOK),
  'ren-a-soft': ren(REN_A, LOOK_SOFT, ', flat color'),
  'ren-b-soft': ren(REN_B, LOOK_SOFT, ', flat color'),
  'ren-c-soft': ren(REN_C, LOOK_SOFT, ', flat color'),

  title: scene(`${TITLE_PLACE} Wide empty dark sky fills the upper left of the picture.`),
  'title-tall': scene(`${TITLE_PLACE} Tall vertical composition, the platform in the lower third, empty dark sky and mountains fill the upper two thirds.`, NIGHT, { width: 832, height: 1408 }),
};
