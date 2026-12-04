import React from 'react';
import { Award, Lock, Play, Star, Sparkles, Sliders } from 'lucide-react';
import { GameLevel, PlayerStats } from '../types';
import { LEVELS, ENDLESS_LEVEL } from '../utils/levels';

interface LevelSelectorProps {
  stats: PlayerStats;
  onSelectLevel: (level: GameLevel) => void;
  onNavigateToCalibration: () => void;
}

export default function LevelSelector({
  stats,
  onSelectLevel,
  onNavigateToCalibration
}: LevelSelectorProps) {
  return (
    <div className="flex flex-col items-center justify-center p-6 bg-sky-100 min-h-[calc(100vh-140px)] text-slate-800" id="level-selection-screen">
      <div className="w-full max-w-4xl space-y-8">
        
        {/* Header Branding Container */}
        <div className="text-center space-y-3 max-w-xl mx-auto">
          <div className="inline-flex items-center gap-1.5 bg-blue-100 border-2 border-blue-200 text-blue-800 px-3.5 py-1 rounded-full text-xs font-semibold uppercase tracking-widest animate-pulse">
            <Sparkles className="w-4 h-4 text-blue-600" />
            人脸表情体感跑酷游戏
          </div>
          <h1 className="text-3xl md:text-5xl font-sans font-black tracking-tight text-blue-900 uppercase leading-none">
            表情操控大师 <span className="text-blue-600">MVP</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
            这是一款利用摄像头实时捕捉面部表情控制角色动作的超体感跑酷！微笑铺路、皱眉攻击、张嘴跳跃。体验人脸物理神经的新奇律动吧。
          </p>
        </div>

        {/* Global Statistics Dashboard in retro arcade grid */}
        <div className="grid grid-cols-3 gap-4 bg-white border-4 border-blue-200 p-5 rounded-2xl max-w-lg mx-auto text-center shadow-lg" id="global-stats-board">
          <div className="space-y-1">
            <span className="text-[10px] text-slate-450 uppercase font-mono font-bold text-slate-500 block">最高关卡</span>
            <span className="text-lg font-sans font-black text-blue-600">Level 0{stats.unlockedLevel}</span>
          </div>
          <div className="space-y-1 border-x-2 border-slate-100 px-2">
            <span className="text-[10px] text-slate-455 uppercase font-mono font-bold text-slate-500 block">全部通关</span>
            <span className="text-lg font-sans font-black text-emerald-600">{stats.completedCount} 次</span>
          </div>
          <div className="space-y-1">
            <span className="text-[10px] text-slate-450 uppercase font-mono font-bold text-slate-500 block">人脸参数</span>
            <button
              onClick={onNavigateToCalibration}
              className="text-[11px] font-sans font-bold text-slate-700 hover:text-blue-600 flex items-center justify-center gap-1 mx-auto bg-slate-50 hover:bg-slate-100 border-2 border-slate-200 px-3 py-0.5 rounded-lg transition-all cursor-pointer shadow-sm active:translate-y-0.5"
            >
              <Sliders className="w-3 h-3 text-blue-650" />
              重新校准
            </button>
          </div>
        </div>

        {/* Game Levels cassette list */}
        <div className="space-y-4" id="levels-container">
          <h3 className="text-xs font-sans font-black uppercase tracking-widest text-slate-500 text-center md:text-left">
            🏁 跑酷关卡档案 (Select Level Mode)
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {LEVELS.map((lvl) => {
              const isLocked = lvl.id > stats.unlockedLevel;
              
              return (
                <div
                  key={lvl.id}
                  className={`group relative bg-white rounded-3xl border-4 ${
                    isLocked 
                      ? 'border-slate-200 opacity-60 saturate-50 shadow-none' 
                      : 'border-blue-200 hover:border-yellow-400 hover:shadow-xl shadow-md'
                  } p-5 flex flex-col justify-between min-h-[230px] transition-all duration-300 transform hover:-translate-y-1.5 overflow-hidden`}
                >
                  {/* Card Background Neon Corner Accent on hovering */}
                  {!isLocked && (
                    <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-bl from-yellow-400/10 to-transparent pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity" />
                  )}

                  <div className="space-y-3.5">
                    {/* ID / Star Score Indicators */}
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-mono font-black text-blue-600 py-0.5 px-2 bg-blue-50 rounded-lg border-2 border-blue-105 uppercase tracking-wide">
                        STAGE 0{lvl.id}
                      </span>
                      
                      {/* Difficulty Stars */}
                      <div className="flex gap-0.5">
                        {Array.from({ length: 3 }).map((_, stIdx) => (
                          <Star
                            key={stIdx}
                            className={`w-4 h-4 ${
                              stIdx < lvl.difficultyScore 
                                ? 'text-yellow-500 fill-current' 
                                : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Level branding metadata */}
                    <div className="space-y-1">
                      <h4 className="text-lg font-sans font-bold text-blue-900 group-hover:text-blue-600 transition-colors leading-tight">
                        {lvl.name}
                      </h4>
                      <p className="text-xs text-slate-500 leading-relaxed font-medium line-clamp-3">
                        {lvl.description}
                      </p>
                    </div>
                  </div>

                  {/* Operational Button Row */}
                  <div className="pt-4 border-t-2 border-slate-50 mt-4 flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      长度: {lvl.length}m / 速度: {lvl.speed.toFixed(1)}x
                    </span>

                    {isLocked ? (
                      <div className="flex items-center gap-1 text-xs text-slate-401 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-400 font-bold">
                        <Lock className="w-3.5 h-3.5" />
                        未解锁
                      </div>
                    ) : (
                      <button
                        onClick={() => onSelectLevel(lvl)}
                        className="flex items-center gap-1.5 text-xs font-sans font-black text-yellow-950 bg-yellow-400 hover:bg-yellow-500 border-2 border-yellow-600 shadow-[0_2.5px_0_0_#92400E] px-4.5 py-1.5 rounded-xl cursor-pointer transition-all active:translate-y-0.5 active:shadow-none"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        载入赛道
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Endless Mode Custom Card Segment */}
        <div className="space-y-4" id="endless-mode-section">
          <h3 className="text-xs font-sans font-black uppercase tracking-widest text-slate-500 text-center md:text-left flex items-center gap-2">
            🌌 极限无尽挑战 (Endless Challenge Mode)
            <span className="bg-indigo-600 text-white text-[9px] px-2 py-0.5 rounded-full font-black animate-pulse">HOT 新增</span>
          </h3>

          <div className="bg-slate-900 text-slate-100 rounded-[28px] border-4 border-indigo-500 p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl relative overflow-hidden group">
            {/* Ambient Background Glow Elements */}
            <div className="absolute top-[-40px] right-[-40px] w-32 h-32 bg-indigo-505/20 blur-2xl rounded-full pointer-events-none group-hover:bg-indigo-505/35 transition" style={{ backgroundColor: 'rgba(99, 102, 241, 0.15)' }} />
            <div className="absolute bottom-[-30px] left-[-30px] w-24 h-24 bg-purple-505/20 blur-xl rounded-full pointer-events-none" style={{ backgroundColor: 'rgba(168, 85, 247, 0.1)' }} />

            <div className="space-y-4 max-w-xl text-center md:text-left">
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5">
                <span className="text-xs font-mono font-black text-indigo-300 py-1 px-2.5 bg-indigo-950/60 rounded-xl border border-indigo-800/80 uppercase tracking-widest">
                  ENDLESS RUNNER
                </span>
                
                {/* Endless Mode Lifelong High Score */}
                <div className="bg-gradient-to-r from-amber-500 to-yellow-405 text-slate-950 text-xs font-sans font-black px-3 py-1 rounded-full shadow-md shadow-amber-950/20 flex items-center gap-1">
                  <span>🏆 最高纪录:</span>
                  <span className="font-mono text-xs">{stats.endlessHighScore || 0}m</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xl md:text-2xl font-sans font-black text-white flex items-center justify-center md:justify-start gap-2">
                  <span>{ENDLESS_LEVEL.name}</span>
                  <span className="text-2xl animate-spin" style={{ animationDuration: '10s' }}>🌀</span>
                </h4>
                <p className="text-slate-400 text-xs md:text-sm leading-relaxed font-bold">
                  {ENDLESS_LEVEL.description}
                </p>
              </div>
            </div>

            <div className="flex-shrink-0 w-full md:w-auto text-center">
              <button
                onClick={() => onSelectLevel(ENDLESS_LEVEL)}
                className="w-full md:w-auto flex items-center justify-center gap-2 text-sm font-sans font-black text-slate-900 bg-gradient-to-b from-yellow-300 to-yellow-400 hover:from-yellow-400 hover:to-yellow-500 border-2 border-yellow-600 shadow-[0_4px_0_0_#92400E] hover:shadow-[0_5px_0_0_#92400E] px-8 py-4 rounded-2xl cursor-pointer transition-all active:translate-y-1 active:shadow-none"
              >
                <Play className="w-4 h-4 fill-current text-slate-900" />
                载入无尽挑战
              </button>
              <div className="text-[10px] text-indigo-400 font-mono font-semibold uppercase mt-2.5 tracking-wider">
                * 无终点、无限随机机制、失败即刻结算
              </div>
            </div>
          </div>
        </div>

        {/* Action controls buttons */}
        <div className="flex flex-col sm:flex-row gap-4 pt-4 justify-center items-center">
          <button
            onClick={onNavigateToCalibration}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-white text-blue-900 hover:bg-slate-50 border-4 border-blue-200 font-sans font-black text-xs py-3 px-6 rounded-2xl shadow-[0_4px_0_0_#93c5fd] active:translate-y-1 active:shadow-none transition-all cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-blue-600 animate-pulse" />
            进入人脸表情参数校准
          </button>
          
          <p className="text-xs text-slate-500 font-bold text-center sm:text-left mt-2 sm:mt-0">
            * 随时可以在游戏中点击画面底端切换 键盘/摄像头 控制模式。
          </p>
        </div>

      </div>
    </div>
  );
}
