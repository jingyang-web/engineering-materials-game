import { GameLevel, Obstacle } from '../types';

let obstacleCounter = 0;

function createObstacle(x: number, type: 'PIT' | 'WALL' | 'ROCK', isLong?: boolean): Obstacle {
  obstacleCounter++;
  
  let width = 50;
  let height = 60;
  
  if (type === 'PIT') {
    width = isLong ? 180 : 90;
    height = 50; // height inside ground
  } else if (type === 'WALL') {
    width = 40;
    height = 80;
  } else if (type === 'ROCK') {
    width = 50;
    height = 45;
  }

  return {
    id: `obs_${type}_${obstacleCounter}`,
    x,
    type,
    width,
    height,
    destroyed: false,
    bridged: false,
    isLong: type === 'PIT' ? !!isLong : undefined
  };
}

export const ENDLESS_LEVEL: GameLevel = {
  id: 0,
  name: "无尽虚空：表情极限挑战",
  description: "没有终点的极限大逃亡！断崖、高栏、岩怪随机刷新。随着距离增加，速度与密度无限递增。唯有心境清明、神情敏捷始可求生！",
  length: 999999999, // Practically infinite
  speed: 4.0, // Initial speed
  difficultyScore: 3, // Expert
  obstacles: [], // Generated dynamically
  isEndless: true
};

export const LEVELS: GameLevel[] = [
  {
    id: 1,
    name: "新手上路：表情初试炼",
    description: "微笑铺平深渊，惊讶跃过尖石。新手上路，体验表情解密乐趣！",
    length: 2200,
    speed: 3.5,
    difficultyScore: 1,
    obstacles: [
      createObstacle(600, 'PIT'),   // Needs SMILE
      createObstacle(1100, 'ROCK'), // Needs JUMP/SURPRISE
      createObstacle(1600, 'PIT'),   // Needs SMILE
      createObstacle(1900, 'ROCK')  // Needs JUMP/SURPRISE
    ]
  },
  {
    id: 2,
    name: "林间阻击：怒气冲霄",
    description: "加入木架障碍，需要发动愤怒冲击击碎。微笑与愤怒并存！",
    length: 2600,
    speed: 4.2,
    difficultyScore: 2,
    obstacles: [
      createObstacle(600, 'WALL'),  // Needs ANGER (Attack)
      createObstacle(1000, 'PIT', true),  // LONG PIT: Needs SMILE (pave), jump will fail
      createObstacle(1400, 'WALL'), // Needs ANGER (Attack)
      createObstacle(1800, 'ROCK'), // Needs SURPRISE (Jump)
      createObstacle(2200, 'WALL')  // Needs ANGER (Attack)
    ]
  },
  {
    id: 3,
    name: "狂暴峡谷：指点表情江山",
    description: "高难度综合赛道！陷阱极速来袭，需要左右逢源、三种神情自如切换。",
    length: 3600,
    speed: 5.0,
    difficultyScore: 3,
    obstacles: [
      createObstacle(500, 'PIT'),    // Smile
      createObstacle(900, 'WALL'),   // Anger
      createObstacle(1200, 'ROCK'),  // Surprise
      createObstacle(1600, 'PIT', true),    // LONG PIT: Needs SMILE (pave)
      createObstacle(1900, 'WALL'),   // Anger
      createObstacle(2300, 'ROCK'),  // Surprise
      createObstacle(2700, 'WALL'),   // Anger
      createObstacle(3000, 'PIT', true),    // LONG PIT: Needs SMILE (pave)
      createObstacle(3250, 'ROCK')   // Surprise
    ]
  }
];
