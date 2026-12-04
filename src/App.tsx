import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sparkles, 
  Gamepad2, 
  Sliders, 
  Layers, 
  Volume2, 
  VolumeX, 
  ArrowLeft, 
  HelpCircle, 
  Camera, 
  Keyboard, 
  Info,
  X
} from 'lucide-react';
import { GameState, CalibrationThresholds, PlayerStats, GameLevel, ExpressionType } from './types';
import CalibrationScreen from './components/CalibrationScreen';
import LevelSelector from './components/LevelSelector';
import GameCanvas from './components/GameCanvas';
import CameraTracker from './components/CameraTracker';

const LOCAL_STORAGE_STATS_KEY = 'face_runner_stats';
const LOCAL_STORAGE_THRESHOLDS_KEY = 'face_runner_thresholds';

// Solid standard default thresholds in case calibration is skipped
const DEFAULT_THRESHOLDS: CalibrationThresholds = {
  smile: 0.38,
  anger: 0.32,
  surprise: 0.38,
  neutralSmile: 0.05,
  neutralAnger: 0.05,
  neutralSurprise: 0.05
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>('MENU');
  const [selectedLevel, setSelectedLevel] = useState<GameLevel | null>(null);
  
  // Game control and calibration thresholds
  const [useCameraControl, setUseCameraControl] = useState(true);
  const [thresholds, setThresholds] = useState<CalibrationThresholds>(DEFAULT_THRESHOLDS);
  
  // Active states fed from camera stream
  const [liveExpression, setLiveExpression] = useState<ExpressionType>('NEUTRAL');
  const [lastActionTriggered, setLastActionTriggered] = useState<Exclude<ExpressionType, 'NEUTRAL'> | null>(null);

  // Player progress stats loaded from local persistent key-value store
  const [stats, setStats] = useState<PlayerStats>({
    unlockedLevel: 1,
    completedCount: 0,
    highScore: 0,
    endlessHighScore: 0
  });

  // Sound effects enabled toggle
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Instruction help modal toggle
  const [showHelpModal, setShowHelpModal] = useState(false);

  // Load stats and thresholds on mount
  useEffect(() => {
    const savedStatsStr = localStorage.getItem(LOCAL_STORAGE_STATS_KEY);
    if (savedStatsStr) {
      try {
        const parsed = JSON.parse(savedStatsStr);
        setStats({
          unlockedLevel: parsed.unlockedLevel || 1,
          completedCount: parsed.completedCount || 0,
          highScore: parsed.highScore || 0,
          endlessHighScore: parsed.endlessHighScore || 0
        });
      } catch (err) {
        console.warn('Failed reading saved stats (handled):', err);
      }
    }

    const savedThresholdsStr = localStorage.getItem(LOCAL_STORAGE_THRESHOLDS_KEY);
    if (savedThresholdsStr) {
      try {
        setThresholds(JSON.parse(savedThresholdsStr));
      } catch (err) {
        console.warn('Failed reading saved thresholds (handled):', err);
      }
    }
  }, []);

  // Sync stats back to store
  const saveStats = (newStats: PlayerStats) => {
    setStats(newStats);
    localStorage.setItem(LOCAL_STORAGE_STATS_KEY, JSON.stringify(newStats));
  };

  // Skip calibration handler
  const handleSkipCalibration = () => {
    setThresholds(DEFAULT_THRESHOLDS);
    localStorage.setItem(LOCAL_STORAGE_THRESHOLDS_KEY, JSON.stringify(DEFAULT_THRESHOLDS));
    setGameState('LEVELS');
  };

  // Calibration completed callback
  const handleCalibrationComplete = (calValues: CalibrationThresholds) => {
    setThresholds(calValues);
    localStorage.setItem(LOCAL_STORAGE_THRESHOLDS_KEY, JSON.stringify(calValues));
    setGameState('LEVELS');
  };

  // Handle Level chosen
  const handleSelectLevel = (level: GameLevel) => {
    setSelectedLevel(level);
    setGameState('PLAYING');
  };

  // Run game completion trigger
  const handleGameFinished = (success: boolean, finalScore?: number) => {
    if (selectedLevel?.isEndless) {
      const score = finalScore || 0;
      const updatedStats: PlayerStats = {
        ...stats,
        endlessHighScore: Math.max(stats.endlessHighScore || 0, score)
      };
      saveStats(updatedStats);
    } else if (success && selectedLevel) {
      // Advance unlock criteria
      const nextLevelId = selectedLevel.id + 1;
      const isNewUnlock = nextLevelId > stats.unlockedLevel && nextLevelId <= 3; // Max level is 3
      
      const updatedStats: PlayerStats = {
        ...stats,
        unlockedLevel: isNewUnlock ? nextLevelId : stats.unlockedLevel,
        completedCount: stats.completedCount + 1,
        highScore: Math.max(stats.highScore, selectedLevel.length)
      };
      saveStats(updatedStats);
    }
  };

  return (
    <div className="bg-sky-100 min-h-screen text-slate-800 flex flex-col justify-between selection:bg-blue-500 selection:text-white font-sans" style={{ backgroundColor: '#E0F2FE' }}>
      
      {/* Header Bar */}
      <header className="border-b-4 border-blue-200 bg-white sticky top-0 z-30 px-8 py-5 flex items-center justify-between shadow-sm">
        <div 
          className="flex items-center gap-3.5 cursor-pointer hover:opacity-85 transition"
          onClick={() => {
            if (gameState === 'PLAYING') {
              setGameState('LEVELS');
            } else {
              setGameState('MENU');
            }
          }}
        >
          <div className="w-11 h-11 bg-yellow-400 rounded-full border-4 border-yellow-600 flex items-center justify-center text-xl shadow-[0_2px_0_0_#92400E]">🎭</div>
          <div>
            <h1 className="text-base font-sans font-black tracking-tight text-blue-900 uppercase sm:text-xl flex items-center gap-2 leading-none">
              表情操控大师
              <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded uppercase font-extrabold tracking-widest hidden sm:inline-block">MVP V1.0</span>
            </h1>
            <p className="text-[10px] font-mono font-semibold text-blue-400 tracking-wider mt-0.5">EXPRESSION RUNNER MASTER</p>
          </div>
        </div>

        {/* Global Toolbar buttons */}
        <div className="flex items-center gap-2.5">
          {/* Quick Sound Toggle wrapper */}
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border-2 border-blue-200 text-slate-500 hover:text-blue-600 transition-all cursor-pointer shadow-[0_2px_0_0_#93c5fd] active:translate-y-0.5 active:shadow-none"
            title={soundEnabled ? "静音音效" : "开启音效"}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-500" /> : <VolumeX className="w-4 h-4 text-rose-500" />}
          </button>

          {/* Quick instructions trigger */}
          <button
            onClick={() => {
              setShowHelpModal(true);
            }}
            className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border-2 border-blue-200 text-slate-500 hover:text-blue-600 transition-all cursor-pointer shadow-[0_2px_0_0_#93c5fd] active:translate-y-0.5 active:shadow-none"
            title="查看游戏说明"
          >
            <HelpCircle className="w-4 h-4 text-blue-500" />
          </button>
        </div>
      </header>

      {/* Main Interactive Screen Controller */}
      <main className="flex-grow flex items-center justify-center relative overflow-hidden">
        <AnimatePresence mode="wait">
          
          {/* Screen 1: MENU landing page */}
          {gameState === 'MENU' && (
            <motion.div
              key="menu"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              transition={{ duration: 0.25 }}
              className="px-6 py-12 flex flex-col items-center justify-center text-center max-w-xl mx-auto gap-8"
              id="main-landing-menu"
            >
              <div className="relative">
                {/* Floating graphic decorations */}
                <div className="absolute top-[-30px] left-[-45px] text-5xl animate-bounce" style={{ animationDuration: '3.5s' }}>😊</div>
                <div className="absolute bottom-[-20px] right-[-40px] text-5xl animate-bounce" style={{ animationDuration: '4.5s' }}>😠</div>
                <div className="absolute top-[-15px] right-[-50px] text-4xl animate-bounce" style={{ animationDuration: '3.1s' }}>😮</div>
                
                <div className="w-24 h-24 bg-yellow-400 rounded-3xl flex items-center justify-center shadow-xl mx-auto transform rotate-6 border-4 border-yellow-600 shadow-[0_8px_0_0_#92400E]">
                  <span className="text-4xl">🎭</span>
                </div>
              </div>

              <div className="space-y-4">
                <h1 className="text-4xl md:text-6xl font-sans font-black tracking-tight text-blue-900 leading-none">
                  表情操控大师
                </h1>
                <p className="text-sm text-slate-650 max-w-sm mx-auto leading-relaxed text-slate-600">
                  通过实时面部微笑、愤怒、惊讶，释放特殊指令克服物理关卡阻力！将面部拟合演化为纯物理的游戏摇杆。
                </p>
              </div>

              {/* Start Buttons Stack */}
              <div className="flex flex-col gap-4 w-full max-w-xs" id="menu-action-buttons">
                <button
                  onClick={() => setGameState('CALIBRATION')}
                  className="flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-500 text-yellow-905 font-sans font-black text-sm py-3.5 px-6 rounded-2xl cursor-pointer shadow-[0_4px_0_0_#92400E] active:translate-y-1 active:shadow-none transition-all border-2 border-yellow-600 text-yellow-900"
                >
                  <Sliders className="w-4 h-4 text-yellow-900" />
                  开启专属表情校准 (推荐)
                </button>

                <button
                  onClick={() => setGameState('LEVELS')}
                  className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-sans font-black text-sm py-3.5 px-6 rounded-2xl cursor-pointer shadow-[0_4px_0_0_#1e3a8a] active:translate-y-1 active:shadow-none transition-all"
                >
                  <Layers className="w-4 h-4 text-blue-200" />
                  进入街机赛道选择
                </button>
              </div>

              <div className="text-[11px] text-blue-500 font-mono font-bold uppercase tracking-wider bg-white/60 px-4 py-2 rounded-full border border-blue-200">
                * 完美支持现代 Chrome / Safari 浏览器。推荐在光线充足的环境中游玩。
              </div>
            </motion.div>
          )}

          {/* Screen 2: CALIBRATION Screen */}
          {gameState === 'CALIBRATION' && (
            <motion.div
              key="calib"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full"
            >
              <CalibrationScreen
                onCalibrationComplete={handleCalibrationComplete}
                onSkip={handleSkipCalibration}
              />
            </motion.div>
          )}

          {/* Screen 3: LEVELS Catalog Selection */}
          {gameState === 'LEVELS' && (
            <motion.div
              key="levels"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="w-full h-full"
            >
              <LevelSelector
                stats={stats}
                onSelectLevel={handleSelectLevel}
                onNavigateToCalibration={() => setGameState('CALIBRATION')}
              />
            </motion.div>
          )}

          {/* Screen 4: ACTIVE PLAY RUNNING MODULE */}
          {gameState === 'PLAYING' && selectedLevel && (
            <motion.div
              key="playing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full max-w-7xl mx-auto px-6 py-6 flex flex-col gap-6 h-full justify-center"
              id="playing-stage-wrapper"
            >
              {/* Back navigation buttons */}
              <div className="flex items-center justify-between bg-white/75 p-3.5 rounded-2xl border-2 border-blue-200">
                <button
                  onClick={() => {
                    setGameState('LEVELS');
                  }}
                  className="flex items-center gap-1.5 text-xs text-blue-900 font-bold hover:text-blue-600 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  返回关卡菜单
                </button>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 font-bold">操控源 (Control Source):</span>
                  <button
                    onClick={() => setUseCameraControl(!useCameraControl)}
                    className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full border-2 text-xs font-sans font-black transition-all cursor-pointer shadow-sm active:translate-y-0.5 ${
                      useCameraControl 
                        ? 'bg-emerald-100 border-emerald-400 text-emerald-800 shadow-[0_2px_0_0_#15803d]' 
                        : 'bg-indigo-100 border-indigo-400 text-indigo-800 shadow-[0_2px_0_0_#4338ca]'
                    }`}
                  >
                    {useCameraControl ? <Camera className="w-3.5 h-3.5" /> : <Keyboard className="w-3.5 h-3.5" />}
                    {useCameraControl ? '人脸摄像头 (Cam)' : '单人键盘托管 (Keys)'}
                  </button>
                </div>
              </div>

              {/* Dynamic Side-by-Side Flex Layout containing Tracker + Canvas */}
              <div className="flex flex-col lg:flex-row gap-6 items-start justify-center">
                
                {useCameraControl && (
                  <div className="w-full lg:w-auto flex-shrink-0 mx-auto" id="side-webcam-panel">
                    <CameraTracker
                      onExpressionChange={(exprs) => {
                        // Monitor the live signals and parse active categories
                        let active: ExpressionType = 'NEUTRAL';
                        if (exprs.surprise >= thresholds.surprise) {
                          active = 'SURPRISE';
                        } else if (exprs.anger >= thresholds.anger) {
                          active = 'ANGER';
                        } else if (exprs.smile >= thresholds.smile) {
                          active = 'SMILE';
                        }
                        setLiveExpression(active);
                      }}
                      onActionTriggered={(act) => {
                        // Pass single-trigger commands to Canvas engine
                        setLastActionTriggered(act);
                      }}
                      thresholds={thresholds}
                      isActive={gameState === 'PLAYING'}
                      onKeyboardFallback={() => setUseCameraControl(false)}
                    />
                  </div>
                )}

                {/* Main runner component */}
                <div className="flex-grow w-full max-w-4xl" id="center-game-canvas">
                  <GameCanvas
                    level={selectedLevel}
                    thresholds={thresholds}
                    activeExpression={useCameraControl ? liveExpression : 'NEUTRAL'}
                    lastTriggeredAction={lastActionTriggered}
                    onClearAction={() => setLastActionTriggered(null)}
                    onGameFinished={handleGameFinished}
                    useCameraControl={useCameraControl}
                    onToggleControlMode={() => setUseCameraControl(!useCameraControl)}
                    stats={stats}
                  />
                </div>
              </div>

            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* Page Footer Credits */}
      <footer className="border-t-4 border-blue-200 bg-blue-900 py-4 text-center text-xs text-blue-100 flex flex-col sm:flex-row items-center justify-between px-8 gap-3">
        <p className="text-blue-105 font-bold">© 2026 表情操控大师. Powered by React, Vite, Tailwind CSS & MediaPipe.</p>
        <div className="flex gap-4 items-center text-blue-200 font-bold text-[11px] tracking-wide">
          <span className="flex items-center gap-1.5"><Info className="w-3.5 h-3.5 text-yellow-400" /> 🛡️ 纯本地离线神经网络，零隐私外泄风险</span>
          <span className="text-blue-700">|</span>
          <span className="bg-blue-950/40 px-2.5 py-1 rounded border border-blue-800 text-blue-300">HTML5 Canvas MVP Edition</span>
        </div>
      </footer>

      {/* Beautiful in-app modal instruction panel replacing native alert dialog */}
      <AnimatePresence>
        {showHelpModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white border-4 border-blue-350 p-6 rounded-[28px] max-w-lg w-full shadow-2xl relative"
              style={{ borderColor: '#60A5FA' }}
            >
              {/* Close Button Button */}
              <button
                onClick={() => setShowHelpModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 mb-4 pb-2 border-b-2 border-slate-100">
                <div className="text-3xl">🕹️</div>
                <div>
                  <h3 className="text-base font-sans font-black text-blue-900">表情控制器：游戏说明</h3>
                  <p className="text-[10px] font-mono font-bold text-blue-400 uppercase tracking-wider">Gameplay Guides & Rules</p>
                </div>
              </div>

              <div className="space-y-3.5 text-xs text-slate-600 leading-relaxed font-bold">
                <div className="flex gap-3 bg-blue-50 border-2 border-blue-100 p-3 rounded-2xl items-start">
                  <span className="text-xl mt-0.5">📹</span>
                  <div>
                    <strong className="text-blue-900 block mb-0.5">1. 允许访问摄像头：</strong>
                    请保证环境光线充足。点击开启摄像头，检测并实时识别人脸的三项特征数值。
                  </div>
                </div>

                <div className="flex gap-3 bg-emerald-50 border-2 border-emerald-100 p-3 rounded-2xl items-start">
                  <span className="text-xl mt-0.5">😊</span>
                  <div>
                    <strong className="text-emerald-950 block mb-0.5">2. SMILE (微笑铺路)：</strong>
                    【笑脸】能在前方遭遇断裂深渊（PIT）时自动变色修筑出平坦的安全石桥。
                  </div>
                </div>

                <div className="flex gap-3 bg-rose-50 border-2 border-rose-100 p-3 rounded-2xl items-start">
                  <span className="text-xl mt-0.5">😠</span>
                  <div>
                    <strong className="text-rose-950 block mb-0.5">3. ANGER (愤怒轰爆)：</strong>
                    【皱眉或作严肃愤怒表情】角色会发出高能横扫红激光，将前方的木障堡垒秒速坍塌砸碎。
                  </div>
                </div>

                <div className="flex gap-3 bg-amber-50 border-2 border-amber-100 p-3 rounded-2xl items-start">
                  <span className="text-xl mt-0.5">😮</span>
                  <div>
                    <strong className="text-amber-950 block mb-0.5">4. SURPRISE (嘴部张开惊讶跳跃)：</strong>
                    【下巴向下大张嘴呈现惊讶表情】触发角色超级二段大跳，腾空越过所有尖刺碎石。
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowHelpModal(false)}
                className="mt-5 w-full bg-blue-600 hover:bg-blue-700 text-white font-sans font-black text-xs py-3 rounded-xl transition cursor-pointer text-center shadow-md shadow-blue-200"
              >
                我知道了，进入挑战！
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
