import React, { useState, useEffect, useRef } from 'react';
import { Smile, Angry, Zap, Check, AlertCircle, Play, Sparkles, RefreshCw, ChevronRight } from 'lucide-react';
import { CalibrationThresholds, ExpressionType } from '../types';
import CameraTracker from './CameraTracker';

interface CalibrationScreenProps {
  onCalibrationComplete: (thresholds: CalibrationThresholds) => void;
  onSkip: () => void;
}

type CalibrationStep = 'INTRO' | 'NEUTRAL' | 'SMILE' | 'ANGER' | 'SURPRISE' | 'SUMMARY';

export default function CalibrationScreen({ onCalibrationComplete, onSkip }: CalibrationScreenProps) {
  const [step, setStep] = useState<CalibrationStep>('INTRO');
  const [countdown, setCountdown] = useState(0);
  const [captureProgress, setCaptureProgress] = useState(0);

  // Live trackers recorded during calibration windows
  const currentLiveWeights = useRef({ smile: 0, anger: 0, surprise: 0 });
  const recordedSamples = useRef<{ smile: number[]; anger: number[]; surprise: number[] }>({
    smile: [], anger: [], surprise: []
  });

  // Threshold builders
  const [sessionBaselines, setSessionBaselines] = useState({ smile: 0.1, anger: 0.1, surprise: 0.1 });
  const [sessionMaxs, setSessionMaxs] = useState({ smile: 0.6, anger: 0.6, surprise: 0.6 });
  const [calculatedThresholds, setCalculatedThresholds] = useState<CalibrationThresholds | null>(null);

  // Sound effects simulator or visual triggers
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const frameRef = useRef<NodeJS.Timeout | null>(null);

  // Monitor the webcam tracker data
  const handleLiveExpressionChange = (expr: { smile: number; anger: number; surprise: number }) => {
    currentLiveWeights.current = expr;
  };

  // Start a 3-second calibration recording window
  const startRecordingStep = (targetStep: CalibrationStep, nextStep: CalibrationStep) => {
    setStep(targetStep);
    setCountdown(3);
    setCaptureProgress(0);
    recordedSamples.current = { smile: [], anger: [], surprise: [] };

    let remSeconds = 3;
    let ticks = 0;
    const tickRate = 50; // Record values every 50ms (20hz)
    const totalTicks = 3000 / tickRate;

    // Tick recorder
    if (frameRef.current) clearInterval(frameRef.current);
    frameRef.current = setInterval(() => {
      ticks++;
      setCaptureProgress((ticks / totalTicks) * 100);

      // Push active values
      recordedSamples.current.smile.push(currentLiveWeights.current.smile);
      recordedSamples.current.anger.push(currentLiveWeights.current.anger);
      recordedSamples.current.surprise.push(currentLiveWeights.current.surprise);
    }, tickRate);

    // Countdown timer
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      remSeconds--;
      setCountdown(remSeconds);

      if (remSeconds <= 0) {
        clearInterval(timerRef.current!);
        clearInterval(frameRef.current!);
        processSampledMetrics(targetStep, nextStep);
      }
    }, 1000);
  };

  // Process data for a completed calibration step
  const processSampledMetrics = (completedStep: CalibrationStep, nextStep: CalibrationStep) => {
    // Sort samples to get high-quality maximums or averages
    const smileSamples = recordedSamples.current.smile.sort((a, b) => b - a);
    const angerSamples = recordedSamples.current.anger.sort((a, b) => b - a);
    const surpriseSamples = recordedSamples.current.surprise.sort((a, b) => b - a);

    // Find reasonable peak (taking 90th percentile to ignore brief spikes)
    const getPeak = (samples: number[]) => {
      if (samples.length === 0) return 0.2;
      const index = Math.floor(samples.length * 0.1);
      return samples[index];
    };

    const getAverage = (samples: number[]) => {
      if (samples.length === 0) return 0.05;
      return samples.reduce((acc, v) => acc + v, 0) / samples.length;
    };

    const peakSmile = getPeak(smileSamples);
    const peakAnger = getPeak(angerSamples);
    const peakSurprise = getPeak(surpriseSamples);

    const avgSmile = getAverage(smileSamples);
    const avgAnger = getAverage(angerSamples);
    const avgSurprise = getAverage(surpriseSamples);

    if (completedStep === 'NEUTRAL') {
      // Record idle noise
      setSessionBaselines({
        smile: Math.max(0.02, avgSmile),
        anger: Math.max(0.02, avgAnger),
        surprise: Math.max(0.02, avgSurprise)
      });
      // Proceed
      startRecordingStep('SMILE', 'ANGER');
    } else if (completedStep === 'SMILE') {
      setSessionMaxs(prev => ({ ...prev, smile: Math.max(prev.smile, peakSmile) }));
      startRecordingStep('ANGER', 'SURPRISE');
    } else if (completedStep === 'ANGER') {
      setSessionMaxs(prev => ({ ...prev, anger: Math.max(prev.anger, peakAnger) }));
      startRecordingStep('SURPRISE', 'SUMMARY');
    } else if (completedStep === 'SURPRISE') {
      const finalMaxSurprise = Math.max(sessionMaxs.surprise, peakSurprise);
      setSessionMaxs(prev => ({ ...prev, surprise: finalMaxSurprise }));
      
      // Calculate final thresholds
      // Formula: baseline + (peak - baseline) * scale, capped within safe intervals
      const calculatedSmile = Math.max(0.2, sessionBaselines.smile + (peakSmile - sessionBaselines.smile) * 0.55);
      const calculatedAnger = Math.max(0.18, sessionBaselines.anger + (peakAnger - sessionBaselines.anger) * 0.5);
      const calculatedSurprise = Math.max(0.22, sessionBaselines.surprise + (finalMaxSurprise - sessionBaselines.surprise) * 0.5);

      const finalThresholds: CalibrationThresholds = {
        smile: Math.min(0.85, calculatedSmile),
        anger: Math.min(0.8, calculatedAnger),
        surprise: Math.min(0.85, calculatedSurprise),
        neutralSmile: sessionBaselines.smile,
        neutralAnger: sessionBaselines.anger,
        neutralSurprise: sessionBaselines.surprise,
      };

      setCalculatedThresholds(finalThresholds);
      setStep('SUMMARY');
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (frameRef.current) clearInterval(frameRef.current);
    };
  }, []);

  const handleFinishCalibration = () => {
    if (calculatedThresholds) {
      onCalibrationComplete(calculatedThresholds);
    } else {
      // Fallback
      onCalibrationComplete({
        smile: 0.35,
        anger: 0.30,
        surprise: 0.35,
        neutralSmile: 0.05,
        neutralAnger: 0.05,
        neutralSurprise: 0.05,
      });
    }
  };

  return (
    <div className="flex flex-col items-center justify-center p-6 bg-sky-100 min-h-[calc(100vh-140px)] text-slate-800" id="calibration-screen">
      <div className="w-full max-w-4xl bg-white border-4 border-blue-200 rounded-[32px] p-6 md:p-8 flex flex-col md:flex-row gap-8 shadow-2xl">
        
        {/* Left Side: Video Stream & Live Track Feedback */}
        <div className="w-full md:w-1/2 flex flex-col items-center justify-center gap-4">
          <CameraTracker
            onExpressionChange={handleLiveExpressionChange}
            onActionTriggered={() => {}} // No game actions triggered during calibration
            thresholds={{
              smile: 1.0, // Set extremely high thresholds to prevent actions during calibration
              anger: 1.0,
              surprise: 1.0,
              neutralSmile: 0,
              neutralAnger: 0,
              neutralSurprise: 0
            }}
            isActive={step !== 'INTRO' && step !== 'SUMMARY'}
          />
        </div>

        {/* Right Side: Interactive Wizard Controls */}
        <div className="w-full md:w-1/2 flex flex-col justify-between">
          
          {/* Header */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-blue-600 font-bold">
              <Sparkles className="w-5 h-5 text-blue-600 animate-pulse" />
              <span className="text-xs uppercase tracking-widest font-mono font-black">ARCADE SYSTEM CALIBRATION</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-sans font-black tracking-tight text-blue-900 leading-tight">面部表情手势校准</h1>
            <p className="text-xs text-slate-500 font-medium">
              校准可以根据您当前环境里的光线、以及您的个人面部特征，量身定制最灵敏的检测阈值。
            </p>
          </div>

          {/* Active Flow Panel */}
          <div className="my-6 min-h-[220px] flex flex-col justify-center bg-slate-50 p-6 rounded-2xl border-2 border-slate-100 relative overflow-hidden">
            
            {/* Step: Intro */}
            {step === 'INTRO' && (
              <div className="space-y-4 animate-fade-in">
                <p className="text-xs text-slate-600 leading-relaxed font-semibold">
                  校准过程非常快捷。我们将会在 3 秒的计时窗口内，采集您在四种状态下的面部细节。请遵循指示，并在计时环激活时保持相应的表情。
                </p>
                <div className="flex flex-col gap-2.5 text-xs text-slate-700 font-bold">
                  <div className="flex items-center gap-2"><span className="text-green-600 font-black font-mono">1.</span> 😐 保持面部中性平静 3 秒</div>
                  <div className="flex items-center gap-2"><span className="text-green-600 font-black font-mono">2.</span> 😊 嘴角宽阔咧嘴微笑 3 秒</div>
                  <div className="flex items-center gap-2"><span className="text-green-600 font-black font-mono">3.</span> 😠 皱眉做出愤怒表情 3 秒</div>
                  <div className="flex items-center gap-2"><span className="text-green-600 font-black font-mono">4.</span> 😮 张大嘴巴表现出惊讶 3 秒</div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => startRecordingStep('NEUTRAL', 'SMILE')}
                    className="flex-1 flex items-center justify-center gap-1.5 bg-yellow-400 hover:bg-yellow-500 text-yellow-950 font-sans font-black text-xs py-2.5 px-4 rounded-xl shadow-[0_3px_0_0_#92400E] border-2 border-yellow-600 cursor-pointer transition active:translate-y-0.5 active:shadow-none"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    开始核心校准
                  </button>
                  <button
                    onClick={onSkip}
                    className="bg-white hover:bg-slate-50 border-2 border-slate-200 font-black text-xs text-slate-650 px-4 py-2.5 rounded-xl cursor-pointer transition active:translate-y-0.5 text-slate-600"
                  >
                    跳过
                  </button>
                </div>
              </div>
            )}

            {/* Steps: Capture Recording Action */}
            {(step === 'NEUTRAL' || step === 'SMILE' || step === 'ANGER' || step === 'SURPRISE') && (
              <div className="flex flex-col items-center justify-center text-center space-y-4">
                
                {/* Huge Face Prompt Emoji & Text */}
                <div className="space-y-1.5 step-prompt-block">
                  <span className="text-5xl block animate-bounce" style={{ animationDuration: '2s' }}>
                    {step === 'NEUTRAL' && '😐'}
                    {step === 'SMILE' && '😊'}
                    {step === 'ANGER' && '😠'}
                    {step === 'SURPRISE' && '😮'}
                  </span>
                  <h3 className="text-base font-sans font-black text-blue-900 uppercase tracking-wide">
                    {step === 'NEUTRAL' && '请保持平静 ( neutral )'}
                    {step === 'SMILE' && '请尽情微笑 ( smile )'}
                    {step === 'ANGER' && '请皱眉生气 ( frown / anger )'}
                    {step === 'SURPRISE' && '请张大嘴巴 ( surprise )'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium max-w-xs leading-relaxed">
                    {step === 'NEUTRAL' && '请目视前方摄像头，脸部放松，保持日常常态。'}
                    {step === 'SMILE' && '露齿笑或抿嘴大笑，将嘴角大幅度向两侧和上方提拉。'}
                    {step === 'ANGER' && '皱起眉头，眉毛向下压，像生气或者发力攻击。'}
                    {step === 'SURPRISE' && '将嘴巴张到最大、眉毛抬高，做出非常诧异惊讶的动作。'}
                  </p>
                </div>

                {/* Progress bar and counter */}
                <div className="w-full max-w-sm space-y-1.5">
                  <div className="flex justify-between items-center text-xs font-bold">
                    <span className="font-mono text-blue-600">采集进度...</span>
                    <span className="font-mono text-blue-900 text-lg">{countdown}s</span>
                  </div>
                  <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden border-2 border-slate-300">
                    <div 
                      className="bg-gradient-to-r from-blue-500 to-emerald-500 h-full transition-all duration-75"
                      style={{ width: `${captureProgress}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step: Summary / Complete */}
            {step === 'SUMMARY' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 text-emerald-800 bg-emerald-50 border-2 border-emerald-250 px-3.5 py-2.5 rounded-xl">
                  <Check className="w-5 h-5 flex-shrink-0 text-emerald-600 stroke-[3]" />
                  <div>
                    <h4 className="text-xs font-sans font-black text-emerald-900">校准引擎解析完毕!</h4>
                    <p className="text-[10px] text-emerald-750 font-semibold text-emerald-700">已成功生成专属面部特征识别参数映射。</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center font-bold" id="calibrated-limits">
                  <div className="bg-white border-2 border-slate-200 p-2 rounded-xl">
                    <div className="text-[10px] text-slate-500 uppercase">微笑门槛</div>
                    <div className="text-sm font-mono font-black text-emerald-600 mt-0.5">
                      {calculatedThresholds?.smile.toFixed(2)}
                    </div>
                  </div>
                  <div className="bg-white border-2 border-slate-200 p-2 rounded-xl">
                    <div className="text-[10px] text-slate-500 uppercase">愤怒攻击</div>
                    <div className="text-sm font-mono font-black text-rose-600 mt-0.5">
                      {calculatedThresholds?.anger.toFixed(2)}
                    </div>
                  </div>
                  <div className="bg-white border-2 border-slate-200 p-2 rounded-xl">
                    <div className="text-[10px] text-slate-500 uppercase">惊讶跳跃</div>
                    <div className="text-sm font-mono font-black text-amber-600 mt-0.5">
                      {calculatedThresholds?.surprise.toFixed(2)}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleFinishCalibration}
                    className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-sans font-black text-xs py-2.5 rounded-xl shadow-[0_3px_0_0_#1e3a8a] transition active:translate-y-0.5 active:shadow-none cursor-pointer"
                  >
                    完成并进入关卡
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => startRecordingStep('NEUTRAL', 'SMILE')}
                    className="flex items-center gap-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-xs text-slate-600 px-3.5 py-2.5 rounded-xl transition cursor-pointer font-bold active:translate-y-0.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-450" />
                    重测
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Indicators navigation list */}
          <div className="flex items-center justify-between border-t-2 border-slate-100 pt-4" id="calibration-milestones">
            <div className="flex gap-1.5">
              {(['NEUTRAL', 'SMILE', 'ANGER', 'SURPRISE'] as CalibrationStep[]).map((s, idx) => {
                const stepOrder = ['INTRO', 'NEUTRAL', 'SMILE', 'ANGER', 'SURPRISE', 'SUMMARY'];
                const activeIdx = stepOrder.indexOf(step);
                const currentIdx = stepOrder.indexOf(s);
                const isFinished = activeIdx > currentIdx;
                const isCurrent = step === s;

                return (
                  <div
                    key={s}
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${
                      isFinished 
                        ? 'bg-emerald-500 text-white border border-emerald-600' 
                        : isCurrent 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-slate-100 text-slate-400 border-2 border-slate-200'
                    }`}
                  >
                    {isFinished ? '✓' : idx + 1}
                  </div>
                );
              })}
            </div>
            {step !== 'SUMMARY' && (
              <button
                onClick={onSkip}
                className="text-xs text-blue-605 font-bold hover:text-blue-700 hover:underline transition cursor-pointer text-blue-600"
              >
                直接玩，使用标准参数
              </button>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
