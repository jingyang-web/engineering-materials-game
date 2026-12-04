import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Award, Zap, Sparkles, AlertCircle, Eye, HelpCircle, Keyboard, Camera } from 'lucide-react';
import { GameLevel, Obstacle, CalibrationThresholds, ExpressionType, PlayerStats } from '../types';
import { 
  playJumpSound, 
  playAttackSound, 
  playBuildSound, 
  playFailSound, 
  playVictorySound 
} from '../utils/audio';

interface GameCanvasProps {
  level: GameLevel;
  thresholds: CalibrationThresholds;
  activeExpression: ExpressionType;
  lastTriggeredAction: Exclude<ExpressionType, 'NEUTRAL'> | null;
  onClearAction: () => void;
  onGameFinished: (success: boolean, finalScore?: number) => void;
  useCameraControl: boolean;
  onToggleControlMode: () => void;
  stats?: PlayerStats;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity?: number;
  shape?: 'rect' | 'circle' | 'star';
}

export default function GameCanvas({
  level,
  thresholds,
  activeExpression,
  lastTriggeredAction,
  onClearAction,
  onGameFinished,
  useCameraControl,
  onToggleControlMode,
  stats
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Core gameplay mutable states running inside game loop
  const [isPlaying, setIsPlaying] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isVictory, setIsVictory] = useState(false);
  const [distanceRun, setDistanceRun] = useState(0);

  // References to keep in-loop states in sync across frames
  const gameStateRef = useRef({
    scrollX: 0,
    playerY: 280 - 65, // Floor is 280, player height is 65
    playerYVel: 0,
    isJumping: false,
    isAttacking: false,
    attackCooldown: 0,
    isBuilding: false,
    buildCooldown: 0,
    isDead: false,
    screenShake: 0,
    gameFrame: 0,
    obstacles: [] as Obstacle[],
    currentSpeed: 4.0,
    lastSpawnedX: 600
  });

  const particlesRef = useRef<Particle[]>([]);

  // Capture instruction tooltips
  const [showTutorial, setShowTutorial] = useState(true);

  // Initialize level obstacles when level changes
  useEffect(() => {
    if (level.isEndless) {
      gameStateRef.current.obstacles = [];
      gameStateRef.current.lastSpawnedX = 600;
      gameStateRef.current.currentSpeed = 4.0;
    } else {
      gameStateRef.current.obstacles = JSON.parse(JSON.stringify(level.obstacles));
      gameStateRef.current.lastSpawnedX = 0;
      gameStateRef.current.currentSpeed = level.speed;
    }
    gameStateRef.current.scrollX = 0;
    gameStateRef.current.playerY = 280 - 65;
    gameStateRef.current.playerYVel = 0;
    gameStateRef.current.isJumping = false;
    gameStateRef.current.isAttacking = false;
    gameStateRef.current.attackCooldown = 0;
    gameStateRef.current.isBuilding = false;
    gameStateRef.current.buildCooldown = 0;
    gameStateRef.current.isDead = false;
    gameStateRef.current.screenShake = 0;
    gameStateRef.current.gameFrame = 0;
    
    particlesRef.current = [];
    setDistanceRun(0);
    setIsGameOver(false);
    setIsVictory(false);
  }, [level]);

  // Handle Action Triggers coming from Camera input
  useEffect(() => {
    if (!isPlaying || gameStateRef.current.isDead) return;

    if (lastTriggeredAction === 'SURPRISE') {
      triggerJump();
    } else if (lastTriggeredAction === 'ANGER') {
      triggerAttack();
    } else if (lastTriggeredAction === 'SMILE') {
      triggerBuild();
    }

    if (lastTriggeredAction) {
      onClearAction(); // Reset trigger
    }
  }, [lastTriggeredAction, isPlaying]);

  // Bind keyboard inputs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current.isDead) return;

      const key = e.key.toLowerCase();
      
      // Control toggles & game flows
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault(); // Stop webpage scrolling
        if (!isPlaying && !isGameOver && !isVictory) {
          startGame();
          return;
        }
        // Jump is space fallback
        triggerJump();
      }

      if (isPlaying) {
        if (key === 'w' || key === '3' || e.key === 'ArrowUp') {
          triggerJump();
        }
        if (key === 'a' || key === '2' || e.key === 'ArrowLeft') {
          triggerAttack();
        }
        if (key === 's' || key === '1' || e.key === 'ArrowDown') {
          triggerBuild();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isGameOver, isVictory]);

  const startGame = () => {
    // Reset states
    if (level.isEndless) {
      gameStateRef.current.obstacles = [];
      gameStateRef.current.lastSpawnedX = 600;
      gameStateRef.current.currentSpeed = 4.0;
    } else {
      gameStateRef.current.obstacles = JSON.parse(JSON.stringify(level.obstacles));
      gameStateRef.current.lastSpawnedX = 0;
      gameStateRef.current.currentSpeed = level.speed;
    }
    gameStateRef.current.scrollX = 0;
    gameStateRef.current.playerY = 280 - 65;
    gameStateRef.current.playerYVel = 0;
    gameStateRef.current.isJumping = false;
    gameStateRef.current.isAttacking = false;
    gameStateRef.current.attackCooldown = 0;
    gameStateRef.current.isBuilding = false;
    gameStateRef.current.buildCooldown = 0;
    gameStateRef.current.isDead = false;
    gameStateRef.current.screenShake = 0;
    gameStateRef.current.gameFrame = 0;
    particlesRef.current = [];

    setDistanceRun(0);
    setIsGameOver(false);
    setIsVictory(false);
    setIsPlaying(true);
  };

  // Action methods
  const triggerJump = () => {
    const state = gameStateRef.current;
    if (!state.isJumping && !state.isDead) {
      state.isJumping = true;
      state.playerYVel = -13.5; // Upward launch force
      playJumpSound();
      
      // Spawn jump particles at feet
      spawnJumpDust();
    }
  };

  const triggerAttack = () => {
    const state = gameStateRef.current;
    if (state.attackCooldown <= 0 && !state.isDead) {
      state.isAttacking = true;
      state.attackCooldown = 25; // 25 frames action aura
      playAttackSound();
      state.screenShake = 4;

      // Spawn fiery charge particles
      for (let i = 0; i < 15; i++) {
        particlesRef.current.push({
          x: 120 + 35,
          y: state.playerY + 30,
          vx: (Math.random() * 5 + 3),
          vy: (Math.random() - 0.5) * 6,
          size: Math.random() * 4 + 2,
          color: '#ef4444', // Red-rose glow
          alpha: 1,
          life: 0,
          maxLife: 20 + Math.random() * 15,
          shape: 'star'
        });
      }
    }
  };

  const triggerBuild = () => {
    const state = gameStateRef.current;
    if (state.buildCooldown <= 0 && !state.isDead) {
      state.isBuilding = true;
      state.buildCooldown = 30; // 30 frames paving road
      playBuildSound();

      // Check if there is an active PIT in front of us to lock bridge
      let bridgedAny = false;
      state.obstacles.forEach(obs => {
        if (obs.type === 'PIT' && !obs.bridged) {
          // Bounding box range check (distance ahead)
          const absPlayerX = state.scrollX + 120;
          const distanceToPit = obs.x - absPlayerX;
          // If level pit is within reach ahead (up to 200px)
          if (distanceToPit >= -80 && distanceToPit <= 220) {
            obs.bridged = true;
            bridgedAny = true;
            
            // Spawn magical puzzle particles along the bridge
            for (let px = obs.x; px < obs.x + obs.width; px += 15) {
              for (let k = 0; k < 2; k++) {
                particlesRef.current.push({
                  x: px - state.scrollX + 120, // Relative positioning helper
                  y: 280,
                  vx: (Math.random() - 0.5) * 1,
                  vy: -Math.random() * 2 - 1,
                  size: Math.random() * 3 + 1.5,
                  color: '#06b6d5', // beautiful Cyan bridge color
                  alpha: 1,
                  life: 0,
                  maxLife: 30 + Math.random() * 20,
                  gravity: -0.01,
                  shape: 'circle'
                });
              }
            }
          }
        }
      });

      // Sparks from player's magical paving wand
      for (let i = 0; i < 10; i++) {
        particlesRef.current.push({
          x: 120 + 15,
          y: state.playerY + 50,
          vx: (Math.random() - 0.5) * 3,
          vy: Math.random() * 2 + 1,
          size: Math.random() * 3 + 1,
          color: '#22c55e', // Emerald magic
          alpha: 1,
          life: 0,
          maxLife: 25,
          shape: 'circle'
        });
      }
    }
  };

  const spawnJumpDust = () => {
    const state = gameStateRef.current;
    for (let i = 0; i < 8; i++) {
      particlesRef.current.push({
        x: 120,
        y: 280,
        vx: -Math.random() * 3 - 1,
        vy: (Math.random() - 0.5) * 2,
        size: Math.random() * 5 + 3,
        color: 'rgba(255, 255, 255, 0.4)',
        alpha: 0.6,
        life: 0,
        maxLife: 25 + Math.random() * 10
      });
    }
  };

  const handleGameOver = () => {
    setIsPlaying(false);
    setIsGameOver(true);
    playFailSound();
    onGameFinished(false, Math.floor(gameStateRef.current.scrollX));
  };

  const handleVictory = () => {
    setIsPlaying(false);
    setIsVictory(true);
    playVictorySound();
    onGameFinished(true);
  };

  // Main Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let animId: number;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gameLoop = () => {
      const state = gameStateRef.current;

      // Update positions if game is playing
      if (isPlaying && !state.isDead) {
        state.gameFrame++;
        
        if (level.isEndless) {
          // speed increases slightly over time/distance, starting at 4.0, cap at 7.0
          state.currentSpeed = Math.min(7.0, 4.0 + (state.scrollX / 1000) * 0.1);
        } else {
          state.currentSpeed = level.speed;
        }

        state.scrollX += state.currentSpeed;
        setDistanceRun(Math.floor(state.scrollX));

        // Endless Mode Obstacles Generation and Memory Cleanup
        if (level.isEndless) {
          if (state.lastSpawnedX < state.scrollX + 1000) {
            // Determine density & spacing based on progress
            const progressRatio = Math.min(1, state.scrollX / 6000); // Max density at 6000px
            const minSpacing = 400 - progressRatio * 155; // spacing starts at 400px and drops to 245px
            const maxSpacing = 650 - progressRatio * 200; // spacing starts at 650px and drops to 450px
            const chosenSpacing = minSpacing + Math.random() * (maxSpacing - minSpacing);
            
            const nextSpawnX = state.lastSpawnedX + chosenSpacing;
            
            // Choose obstacle type based on game progression
            let possibleObstacles: { type: 'PIT' | 'WALL' | 'ROCK'; isLong?: boolean }[] = [
              { type: 'WALL' },
              { type: 'ROCK' },
              { type: 'PIT', isLong: false }
            ];

            // If player travels further, start offering long pits
            if (progressRatio > 0.15) {
              possibleObstacles.push({ type: 'PIT', isLong: true });
            }
            if (progressRatio > 0.45) {
              // Increase weighted probability of long pits as requested
              possibleObstacles.push({ type: 'PIT', isLong: true });
              possibleObstacles.push({ type: 'WALL' });
            }
            if (progressRatio > 0.75) {
              // High difficulty traps
              possibleObstacles.push({ type: 'PIT', isLong: true });
              possibleObstacles.push({ type: 'ROCK' });
            }

            const chosen = possibleObstacles[Math.floor(Math.random() * possibleObstacles.length)];
            
            // Re-use current obstacle sizes
            let width = 50;
            let height = 60;
            if (chosen.type === 'PIT') {
              width = chosen.isLong ? 180 : 90;
              height = 50;
            } else if (chosen.type === 'WALL') {
              width = 40;
              height = 80;
            } else if (chosen.type === 'ROCK') {
              width = 50;
              height = 45;
            }

            const newObs: Obstacle = {
              id: `dynamic_obs_${chosen.type}_${state.gameFrame}_${Math.floor(Math.random() * 10000)}`,
              x: nextSpawnX,
              type: chosen.type,
              width,
              height,
              destroyed: false,
              bridged: false,
              isLong: chosen.type === 'PIT' ? !!chosen.isLong : undefined
            };

            state.obstacles.push(newObs);
            state.lastSpawnedX = nextSpawnX;
          }

          // Performance GC: filter out obstacles that are far off-screen (e.g., 400px behind screen)
          state.obstacles = state.obstacles.filter(obs => (obs.x - state.scrollX) > -400);
        }

        // 1. Gravity and jumping physics
        if (state.isJumping) {
          state.playerY += state.playerYVel;
          state.playerYVel += 0.55; // Gravity acceleration

          // Landing checks
          if (state.playerY >= 280 - 65) {
            state.playerY = 280 - 65;
            state.playerYVel = 0;
            state.isJumping = false;
            // Landing dust
            spawnJumpDust();
          }
        }

        // 2. Cooldown decays
        if (state.attackCooldown > 0) {
          state.attackCooldown--;
          if (state.attackCooldown <= 0) state.isAttacking = false;
        }
        if (state.buildCooldown > 0) {
          state.buildCooldown--;
          if (state.buildCooldown <= 0) state.isBuilding = false;
        }
        if (state.screenShake > 0) {
          state.screenShake *= 0.9;
          if (state.screenShake < 0.1) state.screenShake = 0;
        }

        // 3. Spawning run dust particles behind feet
        if (!state.isJumping && state.gameFrame % 6 === 0) {
          particlesRef.current.push({
            x: 120,
            y: 280 - 3,
            vx: -state.currentSpeed * 0.4,
            vy: -Math.random() * 1.5,
            size: Math.random() * 4 + 1.5,
            color: 'rgba(255, 255, 255, 0.15)',
            alpha: 0.5,
            life: 0,
            maxLife: 20
          });
        }

        // 4. Collision and Action solver (Synthesized in local visual coordinates)
        // Player local visual bounds on-screen
        const pScreenLeft = 120 - 12; // Corresponding to visual avatar's leftmost start
        const pScreenRight = 120 + 32; // Corresponding to visual avatar's rightmost end
        const pScreenBottom = state.playerY + 65;
        const pScreenTop = state.playerY;

        // Loop and test all level obstacles
        state.obstacles.forEach((obs) => {
          // Obstacle local visual bounds on-screen
          const oScreenLeft = obs.x - state.scrollX + 120;
          const oScreenRight = oScreenLeft + obs.width;
          const oScreenTop = 280 - obs.height;
          const oScreenBottom = 280;

          // STRICT GRAPHICAL SYNCHRONIZATION FILTER:
          // The collision box only registers if the obstacle is currently visible inside the viewport bounds [0, 800].
          // This keeps collision completely silent and closed for elements outside or offscreen.
          const isVisible = (oScreenRight >= 0) && (oScreenLeft <= 800);
          if (!isVisible) {
            return;
          }
          
          // PIT-based holes logic
          if (obs.type === 'PIT') {
            if (!obs.bridged) {
              const isLongPit = !!obs.isLong || obs.width >= 150;
              const isOverPit = pScreenRight > oScreenLeft + 20 && pScreenLeft < oScreenRight - 20;

              // If player reaches an unbridged PIT:
              // - Short Pit allows jump / style bypass
              // - Long Pit always traps the user even if they are in jumping state
              if (isOverPit && (!state.isJumping || isLongPit)) {
                // Drop falling sequence
                state.isDead = true;
                // Animate dropping down pit
                let dFrame = 0;
                const dropTimer = setInterval(() => {
                  state.playerY += 6;
                  dFrame++;
                  if (dFrame > 25) {
                    clearInterval(dropTimer);
                    handleGameOver();
                  }
                }, 20);
                return;
              }
            }
          }

          // WALL obstacles logic (demands Attack)
          if (obs.type === 'WALL' && !obs.destroyed) {
            // Check if within attack sweep
            if (state.isAttacking) {
              const reachDistance = 100; // Attack impact range
              const distToWall = oScreenLeft - 120; // Visual screen distance ahead
              if (distToWall >= -40 && distToWall <= reachDistance) {
                obs.destroyed = true;
                state.screenShake = 8;
                
                // Explode wood blocks particles
                for (let k = 0; k < 20; k++) {
                  particlesRef.current.push({
                    x: oScreenLeft + obs.width / 2,
                    y: 280 - obs.height / 2 + (Math.random() - 0.5) * obs.height,
                    vx: (Math.random() * 6 + 2),
                    vy: (Math.random() - 0.5) * 8 - 3,
                    size: Math.random() * 6 + 4,
                    color: '#f97316', // Orange wood pieces
                    alpha: 1,
                    life: 0,
                    maxLife: 40 + Math.random() * 30,
                    gravity: 0.3,
                    shape: 'rect'
                  });
                }
                return;
              }
            }

            // Standard solid block collision check (strictly aligned with graphic rectangle)
            if (
              pScreenRight > oScreenLeft + 6 && 
              pScreenLeft < oScreenRight - 6 && 
              pScreenBottom > oScreenTop + 6 &&
              pScreenTop < oScreenBottom
            ) {
              state.isDead = true;
              triggerCrashDeathAnimation('#ef4444');
            }
          }

          // ROCK barriers logic (demands Jump)
          if (obs.type === 'ROCK') {
            if (
              pScreenRight > oScreenLeft + 6 && 
              pScreenLeft < oScreenRight - 6 && 
              pScreenBottom > oScreenTop + 6 && 
              pScreenTop < 280
            ) {
              state.isDead = true;
              triggerCrashDeathAnimation('#eab308');
            }
          }
        });

        // 5. Level complete check
        if (!level.isEndless && state.scrollX >= level.length) {
          handleVictory();
        }
      }

      // Update active particles physics
      particlesRef.current = particlesRef.current.filter((p) => {
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        if (p.gravity) {
          p.vy += p.gravity;
        }
        p.alpha = 1 - p.life / p.maxLife;
        return p.life < p.maxLife;
      });

      // Clear design canvas for fresh redraw
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Apply screen shake translate offset
      ctx.save();
      if (state.screenShake > 0) {
        const dx = (Math.random() - 0.5) * state.screenShake;
        const dy = (Math.random() - 0.5) * state.screenShake;
        ctx.translate(dx, dy);
      }

      // ----------------------------------------------------
      // DRAW CANVAS LAYERS
      // ----------------------------------------------------

      // 1. SKY & NEON PARALLAX CITYSCAPE BACKGROUNDS
      drawBackgrounds(ctx, canvas.width, canvas.height, state.scrollX);

      // 2. OBSTACLES (Pits, wood barriers, stone spikes)
      drawObstacles(ctx, state.scrollX, state.obstacles);

      // 3. GLOWING BRIDGES (for bridged Pits)
      drawBridges(ctx, state.scrollX, state.obstacles, state.gameFrame);

      // 4. GLOWING PROGRESS FLAGS (at endpoint)
      drawEndpointFlag(ctx, state.scrollX, level.length);

      // 5. PARTICLES (Shreds, wood splinters, magic dusts)
      drawParticles(ctx);

      // 6. THE CHARACTER RUNNER & EXPRESSIVE AVATAR Face
      if (!isGameOver) {
        drawRunner(ctx, state.playerY, state.gameFrame, state.isJumping, state.isAttacking, state.isBuilding, activeExpression);
      }

      ctx.restore();

      animId = requestAnimationFrame(gameLoop);
    };

    const triggerCrashDeathAnimation = (hexColor: string) => {
      const state = gameStateRef.current;
      state.screenShake = 15;
      
      // Smash character into tiny dynamic blast embers!
      for (let i = 0; i < 40; i++) {
        particlesRef.current.push({
          x: 120,
          y: state.playerY + 30,
          vx: (Math.random() - 0.5) * 12 - 3,
          vy: (Math.random() - 0.7) * 10 - 2,
          size: Math.random() * 8 + 3,
          color: hexColor,
          alpha: 1,
          life: 0,
          maxLife: 40 + Math.random() * 40,
          gravity: 0.25,
          shape: 'circle'
        });
      }
      
      // Delay and trigger game over UI screen
      setTimeout(() => {
        handleGameOver();
      }, 1000);
    };

    animId = requestAnimationFrame(gameLoop);

    return () => cancelAnimationFrame(animId);
  }, [isPlaying, level, activeExpression]);

  // Design parallax scrolling system
  const drawBackgrounds = (ctx: CanvasRenderingContext2D, w: number, h: number, scrollX: number) => {
    // Beautiful sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#7dd3fc'); // sky-300
    skyGrad.addColorStop(0.6, '#bae6fd'); // sky-200
    skyGrad.addColorStop(1, '#f0fdf4'); // green-50
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Drifting puffy white clouds (slowest scroll)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    const offsetClouds = (scrollX * 0.08) % w;
    for (let i = 0; i < 4; i++) {
      const cloudX = ((i * 240) - offsetClouds + w) % w;
      const cloudY = 40 + (i % 2) * 20;
      
      ctx.beginPath();
      ctx.arc(cloudX, cloudY, 16, 0, Math.PI * 2);
      ctx.arc(cloudX + 12, cloudY - 6, 20, 0, Math.PI * 2);
      ctx.arc(cloudX + 28, cloudY, 16, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }

    // Layer 2: Soft Blue Mountain Silhouettes (medium scale)
    ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
    ctx.beginPath();
    const offsetMt = (scrollX * 0.18) % w;
    const mtLeft = -offsetMt;
    ctx.moveTo(mtLeft, 280);
    ctx.lineTo(mtLeft + w * 0.25, 120);
    ctx.lineTo(mtLeft + w * 0.5, 280);
    ctx.lineTo(mtLeft + w * 0.75, 110);
    ctx.lineTo(mtLeft + w, 280);
    ctx.lineTo(mtLeft + w * 1.25, 120);
    ctx.closePath();
    ctx.fill();

    // Layer 3: Soft Green Hills
    ctx.fillStyle = 'rgba(34, 197, 94, 0.15)';
    const offsetHills = (scrollX * 0.35) % w;
    for (let q = 0; q < 5; q++) {
      const hillRadius = 130 + q * 10;
      const hillX = (q * 180 - offsetHills + w) % w;
      ctx.beginPath();
      ctx.arc(hillX + hillRadius / 2, 280, hillRadius, Math.PI, 0);
      ctx.fill();
    }

    // 4. Ground Layer
    ctx.fillStyle = '#22c55e'; // Grass green-500
    ctx.fillRect(0, 280, w, h - 280);

    // Thick border line top (green-700 / grass shadow edge)
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 280);
    ctx.lineTo(w, 280);
    ctx.stroke();

    // Perspective floor lines to look like stylized field grid
    ctx.strokeStyle = 'rgba(21, 128, 61, 0.15)'; // light green grid lines
    ctx.lineWidth = 2.5;
    // Horizontal grid scrolling by
    const gridOffset = (scrollX) % 40;
    for (let lineX = -gridOffset; lineX < w + 50; lineX += 45) {
      ctx.beginPath();
      ctx.moveTo(lineX, 280);
      ctx.lineTo(lineX - 15, h);
      ctx.stroke();
    }
  };

  const drawObstacles = (ctx: CanvasRenderingContext2D, scrollX: number, obstacles: Obstacle[]) => {
    obstacles.forEach((obs) => {
      // Local viewport relative position
      const screenX = obs.x - scrollX + 120;
      
      // Draw only if on screen
      if (screenX < -150 || screenX > 950) return;

      if (obs.type === 'PIT') {
        // Drop standard ground segment
        ctx.fillStyle = '#09090b'; // Hole is deep space black
        ctx.fillRect(screenX, 280 - 1, obs.width, 90);

        // Draw side masonry glow cliffs in red/amber danger aura
        ctx.fillStyle = 'rgba(239, 68, 68, 0.12)';
        ctx.fillRect(screenX, 280, obs.width, 6);
        
        ctx.strokeStyle = '#ef4444'; // Red alarm cliff edges
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(screenX, 280);
        ctx.lineTo(screenX, 320);
        ctx.moveTo(screenX + obs.width, 280);
        ctx.lineTo(screenX + obs.width, 320);
        ctx.stroke();

        // Draw Warning Symbol over deep PIT if not bridged
        if (!obs.bridged) {
          const isLongPit = !!obs.isLong || obs.width >= 150;
          ctx.font = isLongPit ? 'bold 12px monospace' : 'bold 15px monospace';
          ctx.fillStyle = '#f87171';
          ctx.textAlign = 'center';
          ctx.fillText(isLongPit ? '⚠️极长深渊⚠️ 😊' : '😊', screenX + obs.width / 2, 315);
        }
      }

      if (obs.type === 'WALL' && !obs.destroyed) {
        // 3D vector wooden boards fortress barricade
        const hTop = 280 - obs.height;
        ctx.fillStyle = '#7c2d12'; // Rich wood panels
        ctx.fillRect(screenX, hTop, obs.width, obs.height);

        // Grid border accents
        ctx.strokeStyle = '#ea580c';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(screenX, hTop, obs.width, obs.height);

        // Draw X reinforcement brace
        ctx.beginPath();
        ctx.moveTo(screenX + 3, hTop + 3);
        ctx.lineTo(screenX + obs.width - 3, hTop + obs.height - 3);
        ctx.moveTo(screenX + obs.width - 3, hTop + 3);
        ctx.lineTo(screenX + 3, hTop + obs.height - 3);
        ctx.stroke();

        // Anger Icon warning overhead
        ctx.font = '16px serif';
        ctx.textAlign = 'center';
        ctx.fillText('😠', screenX + obs.width / 2, hTop - 12);
      }

      if (obs.type === 'ROCK') {
        const rTop = 280 - obs.height;
        
        // Jagged stone spire paths
        ctx.fillStyle = '#27272a'; // Carbon sharp peaks
        ctx.beginPath();
        ctx.moveTo(screenX, 280);
        ctx.lineTo(screenX + obs.width * 0.2, rTop + 15);
        ctx.lineTo(screenX + obs.width * 0.5, rTop); // Peak point
        ctx.lineTo(screenX + obs.width * 0.8, rTop + 20);
        ctx.lineTo(screenX + obs.width, 280);
        ctx.closePath();
        ctx.fill();

        // Bright neon outlines to suggest high density danger
        ctx.strokeStyle = '#eab308'; // Amber spikes
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(screenX, 280);
        ctx.lineTo(screenX + obs.width * 0.2, rTop + 15);
        ctx.lineTo(screenX + obs.width * 0.5, rTop); 
        ctx.lineTo(screenX + obs.width * 0.8, rTop + 20);
        ctx.lineTo(screenX + obs.width, 280);
        ctx.stroke();

        // Surprise jump cue
        ctx.font = '16px serif';
        ctx.textAlign = 'center';
        ctx.fillText('😮', screenX + obs.width / 2, rTop - 12);
      }
    });
  };

  const drawBridges = (ctx: CanvasRenderingContext2D, scrollX: number, obstacles: Obstacle[], frame: number) => {
    obstacles.forEach((obs) => {
      if (obs.type === 'PIT' && obs.bridged) {
        const screenX = obs.x - scrollX + 120;
        if (screenX < -150 || screenX > 950) return;

        // Draw a glowing fluorescent cyan magical digital web mesh
        ctx.fillStyle = 'rgba(6, 182, 212, 0.22)';
        ctx.fillRect(screenX, 280, obs.width, 8);

        // Core thick lane
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(screenX, 280);
        ctx.lineTo(screenX + obs.width, 280);
        ctx.moveTo(screenX, 288);
        ctx.lineTo(screenX + obs.width, 288);
        ctx.stroke();

        // Cross-hatching laser grid lines
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
        ctx.lineWidth = 1.5;
        for (let ix = screenX + 10; ix < screenX + obs.width; ix += 15) {
          ctx.beginPath();
          ctx.moveTo(ix, 280);
          ctx.lineTo(ix, 288);
          ctx.stroke();
        }

        // Animate grid light pulse
        const pulseRatio = Math.sin(frame * 0.15) * 0.5 + 0.5;
        ctx.strokeStyle = `rgba(164, 244, 255, ${0.4 + pulseRatio * 0.5})`;
        ctx.strokeRect(screenX, 279, obs.width, 10);
      }
    });
  };

  const drawEndpointFlag = (ctx: CanvasRenderingContext2D, scrollX: number, levelLen: number) => {
    const screenX = levelLen - scrollX + 120;
    if (screenX < -150 || screenX > 950) return;

    // Drawing tall neon victory poles & checker flags
    const poleH = 200;
    const pY = 280 - poleH;

    // Tall metal truss
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(screenX, 280);
    ctx.lineTo(screenX, pY);
    ctx.stroke();

    // Checkers flags banner
    const flagW = 65;
    const flagH = 45;
    ctx.fillStyle = '#000000';
    ctx.fillRect(screenX, pY, flagW, flagH);
    
    // Draw white checkers on flag
    ctx.fillStyle = '#ffffff';
    const cellW = flagW / 4;
    const cellH = flagH / 3;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        if ((row + col) % 2 === 0) {
          ctx.fillRect(screenX + col * cellW, pY + row * cellH, cellW, cellH);
        }
      }
    }

    // Portal laser archways underneath
    ctx.strokeStyle = '#a855f7'; // Purple neon victory arch
    ctx.lineWidth = 4;
    ctx.shadowColor = '#c084fc';
    ctx.shadowBlur = 10;
    ctx.strokeRect(screenX - 45, 280 - 110, 90, 110);
    ctx.shadowBlur = 0; // reset
    
    // Banner Title
    ctx.fillStyle = '#f3e8ff';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH🏁', screenX, 280 - 122);
  };

  const drawParticles = (ctx: CanvasRenderingContext2D) => {
    particlesRef.current.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;

      if (p.shape === 'rect') {
        // Draw splintered rectangle block
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.shape === 'star') {
        // Spiky plasma star core
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const angle = (k * Math.PI * 2) / 5 - Math.PI / 2;
          const outerX = p.x + Math.cos(angle) * p.size;
          const outerY = p.y + Math.sin(angle) * p.size;
          const innerAngle = angle + Math.PI / 5;
          const innerX = p.x + Math.cos(innerAngle) * (p.size * 0.4);
          const innerY = p.y + Math.sin(innerAngle) * (p.size * 0.4);

          if (k === 0) ctx.moveTo(outerX, outerY);
          else ctx.lineTo(outerX, outerY);
          ctx.lineTo(innerX, innerY);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        // Classic circular bubble sparkle
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  };

  const drawRunner = (
    ctx: CanvasRenderingContext2D,
    y: number,
    frame: number,
    jumping: boolean,
    attacking: boolean,
    building: boolean,
    expr: ExpressionType
  ) => {
    const rX = 120;
    
    // Oscillate leg angles for animated foot sprint action
    const runCycle = jumping ? 0 : Math.sin(frame * 0.28) * 0.6;
    const bodyBob = jumping ? 0 : Math.cos(frame * 0.56) * 1.8;

    ctx.save();
    ctx.translate(rX, y + bodyBob);

    // Jetpack engine fire trail when jumping vertical launch
    if (jumping && gameStateRef.current.playerYVel < 3) {
      const gradient = ctx.createLinearGradient(-35, 30, -10, 30);
      gradient.addColorStop(0, 'rgba(239, 68, 68, 0.1)');
      gradient.addColorStop(0.5, '#ea580c'); // fiery orange
      gradient.addColorStop(1, '#eab308'); // hot yellow
      ctx.fillStyle = gradient;
      
      ctx.beginPath();
      ctx.moveTo(-15, 35);
      ctx.lineTo(-35 + Math.random() * -10, 48 + Math.random() * 4);
      ctx.lineTo(-11, 44);
      ctx.closePath();
      ctx.fill();
    }

    // 1. LEGS RUNNING
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#a1a1aa'; // Metal gray heavy boots
    ctx.lineCap = 'round';
    
    // Left Leg
    ctx.beginPath();
    ctx.moveTo(5, 48);
    ctx.lineTo(5 + Math.cos(runCycle + Math.PI) * 12, 60 + Math.sin(runCycle + Math.PI) * 3);
    ctx.stroke();

    // Right Leg
    ctx.beginPath();
    ctx.moveTo(15, 48);
    ctx.lineTo(15 + Math.cos(runCycle) * 12, 60 + Math.sin(runCycle) * 3);
    ctx.stroke();

    // 2. MAIN BODY/CHEST (Arcade Mech Astronaut suit)
    ctx.fillStyle = '#22c55e'; // Emerald neon shell
    ctx.fillStyle = building ? '#06b6d4' : attacking ? '#ef4444' : '#10b981'; // Dynamic build/attack colors!
    ctx.beginPath();
    ctx.arc(10, 24, 22, 0, Math.PI * 2);
    ctx.fill();

    // Suit highlights or straps
    ctx.strokeStyle = '#34d399';
    if (building) ctx.strokeStyle = '#22d3ee';
    if (attacking) ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1;
    ctx.strokeRect(-2, 14, 24, 20);

    // 3. ASTRONAUT HELMET GLASS VIZ (Black screen with neon grid)
    ctx.fillStyle = '#09090b'; // Jet black mirror
    ctx.beginPath();
    ctx.roundRect(0, 8, 28, 24, [8]);
    ctx.fill();
    
    ctx.strokeStyle = building ? '#06b6d4' : attacking ? '#ef4444' : '#10b981';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 4. PLAYER EXPRESSION EMOTICONS ENTRANCES
    // Redraw expressions on helmet based on actual detected facial posture!
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';

    if (expr === 'SMILE') {
      // 😊 Emoji eyes curved, mouth upward curve
      ctx.strokeStyle = '#10b981'; // Emerald Smile
      // Eyes
      ctx.beginPath(); ctx.moveTo(6, 17); ctx.quadraticCurveTo(8, 14, 10, 17); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(18, 17); ctx.quadraticCurveTo(20, 14, 22, 17); ctx.stroke();
      // Mouth curve up
      ctx.beginPath(); ctx.moveTo(8, 23); ctx.quadraticCurveTo(14, 29, 20, 23); ctx.stroke();
    } else if (expr === 'ANGER') {
      // 😠 Anger eyes angled down, tight flat bar mouth
      ctx.strokeStyle = '#f43f5e'; // Crimson Anger
      // Brows
      ctx.beginPath(); ctx.moveTo(5, 13); ctx.lineTo(11, 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(23, 13); ctx.lineTo(17, 16); ctx.stroke();
      // Eyes
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(7, 18, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(21, 18, 1.5, 0, Math.PI * 2); ctx.fill();
      // Mouth flat angry
      ctx.beginPath(); ctx.moveTo(9, 24); ctx.lineTo(19, 24); ctx.stroke();
    } else if (expr === 'SURPRISE') {
      // 😮 Surprise: Wide round eye rings and open gasp mouth
      ctx.strokeStyle = '#f59e0b'; // Amber Surprise
      // Eyes helper
      ctx.beginPath(); ctx.arc(7, 16, 2, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(21, 16, 2, 0, Math.PI * 2); ctx.stroke();
      // Big circle gasp
      ctx.beginPath(); ctx.arc(14, 24, 3, 0, Math.PI * 2); ctx.stroke();
    } else {
      // Neutral standard static state (😐)
      ctx.strokeStyle = '#cbd5e1';
      // Eyes dots
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.arc(7, 18, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(21, 18, 1.5, 0, Math.PI * 2); ctx.fill();
      // Flat mouth line
      ctx.beginPath(); ctx.moveTo(10, 24); ctx.lineTo(18, 24); ctx.stroke();
    }

    // 5. WEAPONS OR STAFFS DRAWN ON ACTIVE STATUTES
    if (attacking) {
      // Swinging giant blazing neon light Katana
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3.5;
      
      ctx.beginPath();
      ctx.moveTo(18, 28);
      // Animate sword arc slash
      const swordFrameOffset = Math.sin(frame * 0.5) * 20;
      ctx.quadraticCurveTo(45, 10 + swordFrameOffset, 55, 15);
      ctx.stroke();

      // Sword slash visual crescent spark shear
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(25, 20);
      ctx.arc(22, 18, 30, -Math.PI/6, Math.PI/4);
      ctx.stroke();
    }

    if (building) {
      // Shaking a teal energy bridge builder key staff tool
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(16, 32);
      ctx.lineTo(38, 10);
      ctx.stroke();

      // Glowing wizard build tip
      ctx.fillStyle = '#e0f7fa';
      ctx.beginPath();
      ctx.arc(38, 10, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // Setup game labels
  const endlessBest = stats?.endlessHighScore || 0;
  const isNewRecord = !!level.isEndless && distanceRun > endlessBest;
  const endlessTarget = endlessBest > 0 ? endlessBest : 1000;
  const rawProgress = level.isEndless
    ? Math.min(100, Math.round((distanceRun / endlessTarget) * 100))
    : Math.min(100, Math.round((distanceRun / level.length) * 100));

  return (
    <div className="flex flex-col gap-4 w-full" ref={containerRef} id="game-engine-display">
      
      {/* Game Header Stats Dashboard */}
      <div className="flex flex-wrap justify-between items-center gap-4 bg-white border-4 border-blue-200 p-4 rounded-2xl shadow-md">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {level.isEndless ? (
              <span className="text-xs bg-indigo-900 text-indigo-100 font-sans font-black px-2.5 py-0.5 rounded-lg border-2 border-indigo-750 animate-pulse">
                🌌 无尽模式
              </span>
            ) : (
              <span className="text-xs bg-blue-100 text-blue-800 font-sans font-black px-2.5 py-0.5 rounded-lg border-2 border-blue-200">
                关卡 0{level.id}
              </span>
            )}
            <h2 className="text-sm font-sans font-black text-blue-900 transition-all">{level.name}</h2>
          </div>
          <div className="text-[11px] text-slate-500 font-bold tracking-wide">
            模式: 
            <span className="font-mono text-blue-600 font-extrabold ml-1 uppercase">
              {useCameraControl ? '📹 智能人脸摄像头识别' : '⌨️ 标准键盘托管'}
            </span>
          </div>
        </div>

        {/* Live Distance Meter Progress */}
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[10px] uppercase font-mono text-slate-400 font-black">
              {level.isEndless ? 'Current / Personal Best' : 'Progress / Length'}
            </div>
            <div className="text-sm font-mono font-black text-blue-900 tracking-wider flex items-center gap-1 justify-end">
              {isNewRecord && (
                <span className="text-[10px] bg-amber-400 text-amber-950 px-1.5 py-0.5 rounded font-sans font-black animate-bounce mr-1">
                  🔥 NEW BEST
                </span>
              )}
              {distanceRun}m <span className="text-blue-300">/</span> {level.isEndless ? `${endlessBest}m` : `${level.length}m`}
            </div>
          </div>
          
          <div className="relative w-32 bg-slate-100 h-6.5 rounded-xl px-1.5 flex items-center border-2 border-slate-200 shadow-inner">
            <div 
              className={`h-3.5 rounded-lg transition-all duration-100 ${
                isNewRecord 
                  ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 animate-pulse' 
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400'
              }`}
              style={{ width: `${rawProgress}%` }}
            />
            <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-black text-slate-700">
              {level.isEndless ? (isNewRecord ? "100%+" : `${rawProgress}%`) : `${rawProgress}%`}
            </div>
          </div>
        </div>
      </div>

      {/* Primary HTML5 Rendering Stage Canvas */}
      <div className="relative bg-sky-200 rounded-3xl overflow-hidden border-4 border-blue-250 shadow-2xl flex items-center justify-center min-h-[360px]" style={{ borderColor: '#93C5FD' }}>
        
        <canvas
          ref={canvasRef}
          width={800}
          height={360}
          className="w-full h-auto block"
          id="game-runner-stage"
        />

        {/* Controls Overlay Tips inside the frame corner */}
        {isPlaying && (
          <div className="absolute top-3 left-3 flex gap-2 pointer-events-none" id="live-input-hud-bubbles">
            <div className={`p-1.5 px-3 rounded-xl flex items-center gap-1.5 bg-white/95 border-2 text-[10px] text-slate-800 font-black shadow-sm ${activeExpression === 'SMILE' ? 'border-emerald-500 bg-emerald-50 scale-105 shadow-md' : 'border-slate-100 opacity-65'}`}>
              <span>😊</span> 微笑(铺路)
              <span className="bg-slate-100 px-1 rounded text-emerald-600 border border-slate-200 text-[8px] font-mono font-black ml-1">
                {useCameraControl ? 'SMILE' : 'S/1'}
              </span>
            </div>
            <div className={`p-1.5 px-3 rounded-xl flex items-center gap-1.5 bg-white/95 border-2 text-[10px] text-slate-800 font-black shadow-sm ${activeExpression === 'ANGER' ? 'border-rose-500 bg-rose-50 scale-105 shadow-md' : 'border-slate-100 opacity-65'}`}>
              <span>😠</span> 愤怒(攻击)
              <span className="bg-slate-100 px-1 rounded text-rose-600 border border-slate-200 text-[8px] font-mono font-black ml-1">
                {useCameraControl ? 'ANGER' : 'A/2'}
              </span>
            </div>
            <div className={`p-1.5 px-3 rounded-xl flex items-center gap-1.5 bg-white/95 border-2 text-[10px] text-slate-800 font-black shadow-sm ${activeExpression === 'SURPRISE' ? 'border-amber-400 bg-amber-50 scale-105 shadow-md' : 'border-slate-100 opacity-65'}`}>
              <span>😮</span> 惊讶(跳跃)
              <span className="bg-slate-100 px-1 rounded text-amber-600 border border-slate-200 text-[8px] font-mono font-black ml-1">
                {useCameraControl ? 'SURPRISE' : 'W/3'}
              </span>
            </div>
          </div>
        )}

        {/* Start Game Screen Modal */}
        {!isPlaying && !isGameOver && !isVictory && (
          <div className="absolute inset-0 bg-sky-900/60 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-25 gap-4">
            
            <div className="space-y-1 max-w-sm bg-white p-6 rounded-3xl border-4 border-yellow-400 shadow-xl">
              <span className="text-5xl text-yellow-500 animate-bounce block mb-2">🎮</span>
              <h1 className="text-lg font-sans font-black tracking-tight text-blue-900 uppercase">
                {level.name}
              </h1>
              <p className="text-xs text-slate-500 font-bold leading-relaxed max-w-sm mx-auto">
                {level.description}
              </p>
            </div>

            <button
              onClick={startGame}
              className="flex items-center gap-2 bg-yellow-400 hover:bg-yellow-500 text-yellow-950 font-sans font-black text-sm py-3.5 px-8 rounded-2xl cursor-pointer shadow-[0_4px_0_0_#92400E] border-2 border-yellow-600 active:translate-y-1 active:shadow-none transition-all"
              id="game-launch-btn"
            >
              <Play className="w-4 h-4 fill-current text-yellow-955" />
              开始跑酷运行
            </button>

            {/* Quick calibration shortcut info */}
            <div className="flex gap-2 text-xs mt-1.5 font-bold">
              <span className="flex items-center gap-1.5 bg-white border-2 border-blue-200 text-blue-900 px-3 py-1.5 rounded-xl">
                <Keyboard className="w-3.5 h-3.5 text-blue-600" />
                键盘支持: W(跳) | A(攻) | S(铺)
              </span>
              <span 
                className="flex items-center gap-1.5 bg-white border-2 border-blue-200 text-blue-900 px-3 py-1.5 rounded-xl hover:text-blue-600 hover:border-blue-300 transition cursor-pointer"
                onClick={onToggleControlMode}
              >
                <Camera className="w-3.5 h-3.5 text-emerald-600" />
                切换为: {useCameraControl ? '键盘' : '摄像头'}
              </span>
            </div>
          </div>
        )}

        {/* Game Over Screen */}
        {isGameOver && (
          <div className="absolute inset-0 bg-red-900/60 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-25 gap-4">
            <div className="bg-white border-4 border-rose-500 p-6 rounded-3xl max-w-sm shadow-2xl relative space-y-3">
              <span className="text-5xl text-rose-500 animate-[bounce_2s_infinite] block">💀</span>
              
              {level.isEndless ? (
                <>
                  <h2 className="text-lg font-sans font-black text-rose-600 uppercase tracking-widest">无尽虚空止步</h2>
                  
                  <div className="bg-slate-50 border-2 border-slate-100 p-4 rounded-2xl space-y-1.5 font-bold">
                    <p className="text-xs text-slate-550 text-slate-400">本次行进距离</p>
                    <p className="text-3xl font-mono font-black text-blue-900 leading-none">{distanceRun}m</p>
                    
                    {distanceRun > endlessBest ? (
                      <p className="text-xs text-amber-600 font-sans font-black mt-2 animate-pulse">
                        🎉 刷新历史最高纪录！
                      </p>
                    ) : (
                      <p className="text-[10px] text-slate-401 text-slate-400 mt-2">
                        历史最高纪录: {endlessBest}m
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-lg font-sans font-black text-rose-600 uppercase tracking-widest">能量碎裂 （遭遇碰撞失败）</h2>
                  <p className="text-xs text-slate-500 font-bold">别气馁！调整脸部表情，做出正确的表情手势来扫除危难吧。</p>
                </>
              )}
            </div>
            
            <button
              onClick={startGame}
              className="flex items-center justify-center gap-1.5 bg-yellow-400 hover:bg-yellow-500 border-2 border-yellow-600 text-yellow-955 font-sans font-black text-xs py-3 px-8 rounded-2xl shadow-[0_4px_0_0_#92400e] transition active:translate-y-1 active:shadow-none cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {level.isEndless ? '重新载入无尽挑战' : '重新挑战本关'}
            </button>
          </div>
        )}

        {/* Victory Screen */}
        {isVictory && (
          <div className="absolute inset-0 bg-emerald-900/60 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center z-25 gap-4">
            <div className="bg-white border-4 border-emerald-500 p-6 rounded-3xl max-w-sm shadow-2xl relative space-y-2">
              <div className="relative inline-block animate-bounce">
                <Award className="w-14 h-14 text-amber-500 mx-auto" />
                <Sparkles className="w-6 h-6 text-emerald-500 absolute -top-1 -right-1 animate-pulse" />
              </div>
              <h2 className="text-xl font-sans font-black text-emerald-600 tracking-wider">凯旋通关！表情大师</h2>
              <p className="text-xs text-slate-500 font-bold">恭喜您！您的表情反应完美契合了跑酷需求，顺利通关此关卡！</p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={startGame}
                className="bg-yellow-400 hover:bg-yellow-500 border-2 border-yellow-600 text-yellow-955 font-sans font-black text-xs py-2.5 px-6 rounded-xl shadow-[0_3.5px_0_0_#92400E] active:translate-y-0.5 active:shadow-none transition cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                再玩一次
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Control Tutorial Panel */}
      {showTutorial && (
        <div className="bg-white border-4 border-blue-200 p-5 rounded-[24px] shadow-lg relative" id="tutorial-rules-card">
          <div className="flex justify-between items-center mb-1 pb-2 border-b border-slate-100">
            <h4 className="text-sm font-sans font-black text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-blue-600 animate-pulse" />
              表情手势控制速查手册 (Core Gameplay Guides)
            </h4>
            <button
              onClick={() => setShowTutorial(false)}
              className="text-xs text-blue-600 font-bold hover:text-blue-800 cursor-pointer underline"
            >
              我知道了，隐藏
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
            {/* Smile to Pave */}
            <div className="bg-slate-50 p-4 rounded-2xl border-2 border-slate-100 flex gap-2.5 items-start">
              <span className="text-3xl mt-0.5">😊</span>
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <span>面露微笑 (SMILE)</span>
                  <span className="text-[9px] font-mono bg-blue-105 text-blue-800 px-1.5 py-0.5 rounded border border-blue-200">S / 1</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
                  <span className="text-emerald-600 font-bold">铺设路桥</span>：遇到地面断崖深坑时，在边缘前微笑，能凌空铺设一条浅蓝色能量桥安全走过去。
                </p>
              </div>
            </div>

            {/* Anger to Attack */}
            <div className="bg-slate-50 p-4 rounded-2xl border-2 border-slate-100 flex gap-2.5 items-start">
              <span className="text-3xl mt-0.5">😠</span>
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <span>眉头紧锁 (ANGER)</span>
                  <span className="text-[9px] font-mono bg-blue-105 text-blue-800 px-1.5 py-0.5 rounded border border-blue-200">A / 2</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
                  <span className="text-rose-600 font-bold">发动攻击</span>：前方遇到高大的木箱和围栏拦路时，拉拢眉头，能挥出能量气流斩击碎障碍。
                </p>
              </div>
            </div>

            {/* Surprise to Jump */}
            <div className="bg-slate-50 p-4 rounded-2xl border-2 border-slate-100 flex gap-2.5 items-start">
              <span className="text-3xl mt-0.5">😮</span>
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <span>张嘴惊讶 (SURPRISE)</span>
                  <span className="text-[9px] font-mono bg-blue-105 text-blue-800 px-1.5 py-0.5 rounded border border-blue-200">W / 3</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
                  <span className="text-amber-600 font-bold">绝地跳跃</span>：前方遇到趴在地面、不可破坏的尖锐岩石或者岩浆刺时，张大嘴巴激活足部飞行气团，腾空跃过。
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
