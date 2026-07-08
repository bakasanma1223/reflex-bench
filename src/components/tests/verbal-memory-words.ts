// Compact, family-friendly word pool for Verbal Memory.
// Mixed common + slightly uncommon so the test isn't trivially easy.
export const WORDS: string[] = [
  "table","river","copper","planet","bridge","garden","silver","forest","mountain","window",
  "lantern","harbor","meadow","canyon","market","sunset","thunder","whisper","compass","voyage",
  "orbit","kernel","fabric","pillar","shadow","ember","harvest","glacier","summit","valley",
  "beacon","pebble","ribbon","tunnel","anchor","cellar","cottage","desert","engine","feather",
  "granite","hazel","island","jungle","kettle","ladder","monsoon","needle","oyster","parrot",
  "quilt","rocket","saddle","tulip","umbrella","violin","walnut","yonder","zenith","amber",
  "basalt","cactus","dahlia","echo","flint","gorge","hollow","iris","juniper","kestrel",
  "lupine","mango","nettle","opal","peony","quartz","raven","sable","tempest","urchin",
  "velvet","willow","xenon","yarrow","zephyr","almond","boulder","cinder","dune","elm",
  "fern","gulch","haven","inlet","jetty","knoll","levee","moss","nest","orchard",
  "prairie","quiver","reef","spruce","thicket","upland","vista","wharf","yolk","atlas",
  "banner","cider","drift","ember2","frost","gild","heron","ivory","jade","kite",
  "lark","mint","nova","olive","pearl","quill","rune","stone","tide","urn",
  "vine","wave","yarn","apple","bramble","clover","daisy","fig","grape","holly",
  "iris2","jasmine","kelp","lemon","maple","nutmeg","onion","poppy","quince","rose",
  "sage","thyme","umber","viola","wheat","yew","apricot","birch","cedar","date",
  "elder","fennel","ginger","henna","ivy","jute","katydid","lilac","myrtle","nutria",
  "otter","pine","quokka","ramie","saffron","teak","umbra","valerian","wisteria","yarrow2",
  "zenith2","arbor","brook","creek","delta","escarp","fjord","glen","heath","isle",
];

// De-dupe just in case (variants above ensure uniqueness).
export const WORD_POOL = Array.from(new Set(WORDS));
