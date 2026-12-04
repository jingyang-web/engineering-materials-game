export type GameState = 'MENU' | 'CALIBRATION' | 'LEVELS' | 'PLAYING' | 'GAMEOVER' | 'VICTORY';

export type ExpressionType = 'NEUTRAL' | 'SMILE' | 'ANGER' | 'SURPRISE';

export interface CalibrationThresholds {
  smile: number;      // threshold for smile (mouthSmileLeft/Right average)
  anger: number;      // threshold for anger (browDownLeft/Right average)
  surprise: number;   // threshold for surprise (jawOpen)
  // Baselines (neutral)
  neutralSmile: number;
  neutralAnger: number;
  neutralSurprise: number;
}

export type ObstacleType = 'PIT' | 'WALL' | 'ROCK';

export interface Obstacle {
  id: string;
  x: number;          // x path position in pixels/units
  type: ObstacleType;
  width: number;
  height: number;
  destroyed?: boolean; // for WALL when attacked
  bridged?: boolean;   // for PIT when bridged
  triggeredAction?: boolean; // Whether player acted on this
  isLong?: boolean;    // New: flag for a long pit segment
}

export interface GameLevel {
  id: number;
  name: string;
  description: string;
  length: number;      // level length in units
  speed: number;       // run speed
  obstacles: Obstacle[];
  difficultyScore: number;
  isEndless?: boolean;
}

export interface PlayerStats {
  unlockedLevel: number;
  completedCount: number;
  highScore: number;
  endlessHighScore?: number;
}
