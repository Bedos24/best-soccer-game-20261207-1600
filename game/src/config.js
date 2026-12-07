// Dawn Strikers — tuning, teams and pitch geometry.
// Every number the simulation and the renderer share lives here, so a
// balance tweak is one edit, never a hunt through the game.

export const STEP = 1 / 60;

// Logical scene the renderer lays out: 1280x800, scaled to the window.
export const VIEW_W = 1280;
export const VIEW_H = 800;

// The pitch in world units (the renderer maps world 1:1 at 1280x800).
export const PITCH = {
  x: 90,
  y: 92,
  w: 1100,
  h: 620,
  goalMouth: 150, // height of each goal mouth, centred on the pitch
  goalDepth: 30, // how far the net sticks out past the goal line
};

// Match length: 90 match-minutes, one real second per minute.
export const MATCH_SECONDS = 90;
export const GOAL_BANNER_SECONDS = 2.4;
export const KICKOFF_FREEZE_SECONDS = 1.0;

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSE = 2;
export const SCREEN_OVER = 3;

// Bitmask events world.step() returns, so the shell can play sounds,
// show banners and count stats without re-deriving them.
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICKOFF = 8;
export const EVENT_SHOT = 16;
export const EVENT_PASS = 32;
export const EVENT_TACKLE = 64;
export const EVENT_SAVE = 128;
export const EVENT_WHISTLE = 256;

export const PLAYER_R = 13;
export const BALL_R = 7;
export const WALK_SPEED = 215;
export const SPRINT_SPEED = 325;
export const GK_SPEED = 235;
export const BALL_FRICTION = 0.55; // exponential damping per second
export const BALL_WALL_KEEP = 0.55; // bounce restitution on the boards
export const PASS_SPEED = 440;
export const SHOT_SPEED = 660;
export const SHOT_LIFT = 170; // upward (z) velocity of a shot, px/s
export const BALL_GRAVITY_Z = 900;
export const CROSSBAR_Z = 46; // a ball higher than this sails over the bar
export const DRIBBLE_GAP = 22; // ball sits this far ahead of its carrier
export const TRAP_SPEED = 380; // a ball faster than this deflects, not traps
export const DIVE_SPEED = 250; // goalkeeper burst speed on a dive
export const STEAL_HOLD_SECONDS = 0.3; // defender glued to carrier steals
export const TACKLE_COOLDOWN = 1.0;
export const TACKLE_LUNGE = 150; // extra burst speed on a tackle press
export const STAMINA_DRAIN = 22; // per second while sprinting
export const STAMINA_REGEN = 14; // per second while not sprinting
export const SHOOT_RANGE = 430; // AI shoots inside this distance to goal
export const AI_PASS_SECONDS = 3.6; // away carrier looks for a pass this often

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Ember Foxes',
    short: 'EMB',
    kit: '#f97316',
    kitDark: '#c2410c',
    trim: '#ffffff',
    skin: ['#8d5524', '#c68642', '#e0ac69', '#f1c27d', '#ffdbac'],
    attackDir: 1, // home attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Tide Herons',
    short: 'HER',
    kit: '#0d9488',
    kitDark: '#0f766e',
    trim: '#ecfeff',
    skin: ['#5c3a21', '#8d5524', '#a0663a', '#c68642', '#e0ac69'],
    attackDir: -1, // away attacks the left-hand goal
  },
};

// Five-a-side formations: [x, y] anchors in pitch-local coordinates,
// measured from the team's own goal (x = 0) toward the opponent's (x = 1).
// The renderer mirrors the away team. Index 0 is always the goalkeeper.
export const FORMATION = [
  { x: 0.055, y: 0.5, role: 'GK' },
  { x: 0.3, y: 0.24, role: 'DF' },
  { x: 0.3, y: 0.76, role: 'DF' },
  { x: 0.55, y: 0.5, role: 'MF' },
  { x: 0.74, y: 0.5, role: 'FW' },
];

export const HOME_NAMES = ['Wira', 'Bima', 'Sari', 'Dedi', 'Rani'];
export const AWAY_NAMES = ['Seno', 'Kito', 'Lana', 'Miro', 'Nara'];

// Crowd dots around the stands: generated from the seed at world creation.
export const CROWD_COUNT = 420;
