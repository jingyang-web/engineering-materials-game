import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import { Camera, VideoOff, Sparkles, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { CalibrationThresholds, ExpressionType } from '../types';

// Global stream containers to prevent dual-initialization and race conditions in React Strict Mode or fast tab toggling
let globalActiveStream: MediaStream | null = null;
let globalStreamPromise: Promise<MediaStream> | null = null;
let activeInstanceCount = 0;
let stopStreamTimeoutId: any = null;

async function getGlobalCameraStream(): Promise<MediaStream> {
  if (globalActiveStream) {
    const hasActiveTracks = globalActiveStream.getTracks().some(t => t.readyState === 'live');
    if (hasActiveTracks) {
      return globalActiveStream;
    } else {
      globalActiveStream = null;
    }
  }

  if (globalStreamPromise) {
    return globalStreamPromise;
  }

  globalStreamPromise = navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: 640 },
      height: { ideal: 480 },
      facingMode: 'user'
    },
    audio: false
  }).catch(() => {
    // Fail-safe default constraint fallback for headless browser pipelines or virtual devices missing facingMode/ideals
    return navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false
    });
  }).then(stream => {
    globalActiveStream = stream;
    globalStreamPromise = null;
    return stream;
  }).catch(err => {
    globalActiveStream = null;
    globalStreamPromise = null;
    throw err;
  });

  return globalStreamPromise;
}

function releaseGlobalCameraStream() {
  if (stopStreamTimeoutId) clearTimeout(stopStreamTimeoutId);
  
  stopStreamTimeoutId = setTimeout(() => {
    if (activeInstanceCount === 0 && globalActiveStream) {
      globalActiveStream.getTracks().forEach(track => track.stop());
      globalActiveStream = null;
    }
    stopStreamTimeoutId = null;
  }, 400); // 400ms is perfect for fast hot-mount/unmount updates in Strict Mode
}

interface CameraTrackerProps {
  onExpressionChange: (expressions: { smile: number; anger: number; surprise: number }) => void;
  onActionTriggered: (action: Exclude<ExpressionType, 'NEUTRAL'>) => void;
  thresholds: CalibrationThresholds;
  isActive: boolean;
  onKeyboardFallback?: () => void;
}

export default function CameraTracker({
  onExpressionChange,
  onActionTriggered,
  thresholds,
  isActive,
  onKeyboardFallback
}: CameraTrackerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef<boolean>(true);

  const [loadingState, setLoadingState] = useState<
    'idle' | 'loading-model' | 'initializing-camera' | 'active' | 'error' | 'permission-denied'
  >('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [loadingProgress, setLoadingProgress] = useState(0);

  // States for live display values
  const [liveSmile, setLiveSmile] = useState(0);
  const [liveAnger, setLiveAnger] = useState(0);
  const [liveSurprise, setLiveSurprise] = useState(0);

  // Prevent multiple double-triggers (mis-trigger guard)
  const lastTriggeredRef = useRef<{ [key: string]: number }>({
    SMILE: 0,
    ANGER: 0,
    SURPRISE: 0
  });
  const expressionActiveRef = useRef<{ [key: string]: boolean }>({
    SMILE: false,
    ANGER: false,
    SURPRISE: false
  });

  // Load FaceLandmarker Model
  useEffect(() => {
    isMountedRef.current = true;
    activeInstanceCount++;

    if (stopStreamTimeoutId) {
      clearTimeout(stopStreamTimeoutId);
      stopStreamTimeoutId = null;
    }

    let active = true;

    async function initModel() {
      try {
        setLoadingState('loading-model');
        setLoadingProgress(15);
        
        // Load fileset resolver from high speed CDN
        const filesetResolver = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/wasm'
        );
        
        setLoadingProgress(50);
        
        if (!active || !isMountedRef.current) return;

        // Create Face Landmarker with options
        const landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU'
          },
          outputFaceBlendshapes: true,
          runningMode: 'VIDEO',
          numFaces: 1
        });

        if (!active || !isMountedRef.current) {
          landmarker.close();
          return;
        }

        landmarkerRef.current = landmarker;
        setLoadingProgress(80);
        setLoadingState('initializing-camera');
        
        // Start camera
        await startCamera();
      } catch (err: any) {
        if (!isMountedRef.current) return;
        console.warn('Failed to load Face Landmarker (suppressed):', err);
        setErrorMessage(err.message || '模型加载失败，请检查网络或重试');
        setLoadingState('error');
      }
    }

    initModel();

    return () => {
      isMountedRef.current = false;
      active = false;
      activeInstanceCount--;
      stopAll();
      releaseGlobalCameraStream();
    };
  }, []);

  // Handle active stream updates
  useEffect(() => {
    if (loadingState === 'active') {
      if (isActive) {
        startTrackingLoop();
      } else {
        stopTrackingLoop();
      }
    }
    return () => stopTrackingLoop();
  }, [loadingState, isActive, thresholds]);

  // Request & Start Camera stream with auto-retry and mount-guards
  async function startCamera(attemptVal: any = 1) {
    if (!isMountedRef.current) return;
    const attempt = typeof attemptVal === 'number' ? attemptVal : 1;
    
    try {
      // Retrieve or instantiate global shared single camera stream
      const stream = await getGlobalCameraStream();

      if (!isMountedRef.current) {
        // Unmounted during prompt consent
        releaseGlobalCameraStream();
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        
        const onLoaded = () => {
          if (!isMountedRef.current) return;
          setLoadingState('active');
          setLoadingProgress(100);
          startTrackingLoop();
        };

        // If metadata is already loaded, fire immediately
        if (videoRef.current.readyState >= 2) {
          onLoaded();
        } else {
          videoRef.current.addEventListener('loadeddata', onLoaded, { once: true });
        }

        // Try playing video stream smoothly matching hardware frame loops
        try {
          await videoRef.current.play();
        } catch (playErr) {
          console.warn('Play stream promise interrupted safely:', playErr);
        }
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      console.warn(`Camera initialization attempt ${attempt} failed:`, err);

      // Permission rejection is terminal, don't retry and harass user
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setLoadingState('permission-denied');
        return;
      }

      // Transient errors like device-in-use should be auto-retried gracefully
      if (attempt < 5) {
        setLoadingState('initializing-camera');
        setErrorMessage(`摄像头启动中，存在占用冲突，正在自动重试... (恢复尝试: ${attempt}/5)`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        await startCamera(attempt + 1);
      } else {
        console.warn('Camera startup failed permanently after all retries (suppressed):', err);
        setErrorMessage(err.message || '摄像头启动失败，由于设备正在占用或硬件异常，请确保没有其他窗口开启摄像头');
        setLoadingState('error');
      }
    }
  }

  function stopAll() {
    stopTrackingLoop();
    streamRef.current = null;
    if (landmarkerRef.current) {
      landmarkerRef.current.close();
      landmarkerRef.current = null;
    }
  }

  function stopTrackingLoop() {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }

  function startTrackingLoop() {
    stopTrackingLoop();
    
    function update() {
      if (!isActive) {
        animationFrameRef.current = requestAnimationFrame(update);
        return;
      }
      
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;

      if (video && video.readyState >= 2 && landmarker) {
        const timestamp = performance.now();
        const results = landmarker.detectForVideo(video, timestamp);

        // Process Blendshapes
        if (results.faceBlendshapes && results.faceBlendshapes.length > 0) {
          const blendshapes = results.faceBlendshapes[0].categories;
          
          // Map to expressions
          let smileLeft = 0;
          let smileRight = 0;
          let jawOpen = 0;
          let browDownLeft = 0;
          let browDownRight = 0;

          for (const item of blendshapes) {
            if (item.categoryName === 'mouthSmileLeft') smileLeft = item.score;
            if (item.categoryName === 'mouthSmileRight') smileRight = item.score;
            if (item.categoryName === 'jawOpen') jawOpen = item.score;
            if (item.categoryName === 'browDownLeft') browDownLeft = item.score;
            if (item.categoryName === 'browDownRight') browDownRight = item.score;
          }

          const smileVal = (smileLeft + smileRight) / 2;
          const angerVal = (browDownLeft + browDownRight) / 2;
          const surpriseVal = jawOpen;

          // Update live hooks
          setLiveSmile(smileVal);
          setLiveAnger(angerVal);
          setLiveSurprise(surpriseVal);
          onExpressionChange({ smile: smileVal, anger: angerVal, surprise: surpriseVal });

          // Trigger Game Actions based on Calibration Thresholds
          const now = Date.now();
          const cooldownDuration = 800; // 800ms cooldown for triggers to feel pacing correct

          // SMILE -> BUILD BRIDGE
          if (smileVal >= thresholds.smile) {
            if (!expressionActiveRef.current.SMILE && now - lastTriggeredRef.current.SMILE > cooldownDuration) {
              onActionTriggered('SMILE');
              lastTriggeredRef.current.SMILE = now;
              expressionActiveRef.current.SMILE = true;
            }
          } else if (smileVal < thresholds.smile - 0.1) {
            // Anti-jitter: must fall below target threshold minus hysteresis to re-enable
            expressionActiveRef.current.SMILE = false;
          }

          // ANGER -> ATTACK
          if (angerVal >= thresholds.anger) {
            if (!expressionActiveRef.current.ANGER && now - lastTriggeredRef.current.ANGER > cooldownDuration) {
              onActionTriggered('ANGER');
              lastTriggeredRef.current.ANGER = now;
              expressionActiveRef.current.ANGER = true;
            }
          } else if (angerVal < thresholds.anger - 0.05) {
            expressionActiveRef.current.ANGER = false;
          }

          // SURPRISE -> JUMP
          if (surpriseVal >= thresholds.surprise) {
            if (!expressionActiveRef.current.SURPRISE && now - lastTriggeredRef.current.SURPRISE > cooldownDuration) {
              onActionTriggered('SURPRISE');
              lastTriggeredRef.current.SURPRISE = now;
              expressionActiveRef.current.SURPRISE = true;
            }
          } else if (surpriseVal < thresholds.surprise - 0.1) {
            expressionActiveRef.current.SURPRISE = false;
          }
        }

        // Render high-tech landmark overlay on Canvas
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            if (results.facialLandmarks && results.facialLandmarks.length > 0) {
              const landmarks = results.facialLandmarks[0];
              
              // Draw delicate dots
              ctx.fillStyle = 'rgba(6, 182, 212, 0.7)'; // beautiful neon cyan
              
              // Loop through face landmarks and build vector connections
              // We'll draw key structures: Lips, Eyes, Eyebrows
              // Mouth indices typically: 78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191
              // For high-tech scanning, let's draw beautiful small dots for all points
              landmarks.forEach((pt) => {
                const px = (1 - pt.x) * canvas.width; // Flip horizontally for mirror effect
                const py = pt.y * canvas.height;
                ctx.beginPath();
                ctx.arc(px, py, 1.2, 0, 2 * Math.PI);
                ctx.fill();
              });

              // Add a high-tech corner brackets around detection box
              ctx.strokeStyle = '#06b6d4';
              ctx.lineWidth = 1.5;
              const padding = 15;
              // Simple bounding box logic from face limits
              let minX = canvas.width, maxX = 0, minY = canvas.height, maxY = 0;
              landmarks.forEach(pt => {
                const px = (1 - pt.x) * canvas.width;
                const py = pt.y * canvas.height;
                if (px < minX) minX = px;
                if (px > maxX) maxX = px;
                if (py < minY) minY = py;
                if (py > maxY) maxY = py;
              });

              // Draw stylized cyan target corners around the face
              const w = maxX - minX + padding * 2;
              const h = maxY - minY + padding * 2;
              const x = minX - padding;
              const y = minY - padding;
              const len = Math.min(25, w * 0.2);

              // Top Left
              ctx.beginPath(); ctx.moveTo(x + len, y); ctx.lineTo(x, y); ctx.lineTo(x, y + len); ctx.stroke();
              // Top Right
              ctx.beginPath(); ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len); ctx.stroke();
              // Bottom Left
              ctx.beginPath(); ctx.moveTo(x + len, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - len); ctx.stroke();
              // Bottom Right
              ctx.beginPath(); ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len); ctx.stroke();
            }
          }
        }
      }
      animationFrameRef.current = requestAnimationFrame(update);
    }
    
    animationFrameRef.current = requestAnimationFrame(update);
  }

  // Get active UI triggers color utilities
  const getExprColorWidth = (val: number, req: number, color: string) => {
    const fillPercent = Math.min(100, Math.round((val / (req || 0.3)) * 100));
    const isReady = val >= req;
    return {
      width: `${fillPercent}%`,
      bgColor: isReady ? `${color} shadow-lg shadow-cyan-500/50` : 'bg-zinc-600',
      isReady
    };
  };

  const smileStatus = getExprColorWidth(liveSmile, thresholds.smile, 'bg-emerald-500');
  const angerStatus = getExprColorWidth(liveAnger, thresholds.anger, 'bg-rose-500');
  const surpriseStatus = getExprColorWidth(liveSurprise, thresholds.surprise, 'bg-amber-400');

  return (
    <div className="flex flex-col gap-4 bg-white border-4 border-blue-200 p-5 rounded-[24px] shadow-xl w-full max-w-sm" id="camera-tracker-box">
      {/* Title Header with blinking Status indicator */}
      <div className="flex items-center justify-between border-b pb-3 border-slate-100">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-blue-600 animate-pulse" />
          <span className="font-sans font-black text-sm text-blue-900">表情追踪引擎</span>
        </div>
        <div className="flex items-center gap-1.5 bg-green-100 border-2 border-green-300 px-2.5 py-0.5 rounded-full">
          <span className={`w-2.5 h-2.5 rounded-full ${loadingState === 'active' ? 'bg-green-500 animate-ping' : 'bg-slate-400'}`}></span>
          <span className="text-[10px] font-mono font-black text-green-800">
            {loadingState === 'active' ? 'ACTIVE' : 'OFFLINE'}
          </span>
        </div>
      </div>

      {/* Camera Preview Video + Overlay Frame */}
      <div className="relative aspect-video bg-slate-900 rounded-2xl overflow-hidden border-4 border-blue-100 shadow-inner group" id="video-preview-frame">
        {/* Mirror effect video stream */}
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover transform -scale-x-100"
          id="webcam-video"
        />

        {/* Canvas for dynamic landmarker sketch */}
        <canvas
          ref={canvasRef}
          width={320}
          height={240}
          className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
        />

        {/* Dynamic Scanline Overlay */}
        {loadingState === 'active' && (
          <div className="absolute inset-x-0 h-0.5 bg-cyan-500/15 top-0 animate-[scan_3s_infinite_linear] pointer-events-none z-0"></div>
        )}

        {/* Loading Overlay */}
        {(loadingState === 'idle' || loadingState === 'loading-model' || loadingState === 'initializing-camera') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 z-20 gap-3 px-6 text-center">
            <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
            <div className="space-y-1.5">
              <p className="text-xs text-cyan-400 font-medium font-mono">
                {loadingState === 'loading-model' ? '正在装载面部识别引擎...' : '正在开启摄像头...'}
              </p>
              <div className="w-36 bg-zinc-800 h-1 rounded-full overflow-hidden mx-auto">
                <div 
                  className="bg-cyan-400 h-full transition-all duration-300"
                  style={{ width: `${loadingProgress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Permission Denied Panel */}
        {loadingState === 'permission-denied' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 z-20 p-4 text-center">
            <VideoOff className="w-8 h-8 text-rose-500 mb-1" />
            <h4 className="text-sm font-sans font-medium text-zinc-200">未获得摄像头权限</h4>
            <p className="text-[11px] text-zinc-400 mt-1 max-w-[240px] leading-relaxed">
              请允许访问摄像头，或一键切换至键盘键位，通过 W/A/S 或数字键玩转极速跑酷！
            </p>
            <div className="flex gap-2 mt-3">
              <button
                onClick={startCamera}
                className="bg-cyan-500 hover:bg-cyan-600 text-white text-[11px] px-2.5 py-1.5 rounded transition font-sans cursor-pointer font-bold flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                重新绑定
              </button>
              {onKeyboardFallback && (
                <button
                  onClick={onKeyboardFallback}
                  className="bg-zinc-800 hover:bg-zinc-700 border border-zinc-750 text-cyan-400 text-[11px] px-2.5 py-1.5 rounded transition font-sans cursor-pointer font-bold"
                >
                  键盘代管
                </button>
              )}
            </div>
          </div>
        )}

        {/* Generic Error Panel */}
        {loadingState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950 z-20 p-4 text-center">
            <AlertCircle className="w-8 h-8 text-rose-500 mb-1" />
            <h4 className="text-xs font-sans font-medium text-zinc-200">检测设备异常</h4>
            <p className="text-[10px] text-zinc-450 mt-1 max-w-[220px] line-clamp-2 text-zinc-450">
              设备被占用或未检测到可用摄像头。我们将引导您使用键盘键位控制：
            </p>
            <div className="flex gap-1.5 mt-3">
              <button
                onClick={() => window.location.reload()}
                className="bg-zinc-850 border border-zinc-700 text-zinc-200 text-[10px] px-2 py-1 rounded transition cursor-pointer font-bold"
              >
                刷新
              </button>
              {onKeyboardFallback && (
                <button
                  onClick={onKeyboardFallback}
                  className="bg-zinc-850 border-2 border-cyan-500 hover:bg-zinc-800 text-cyan-400 text-[10px] px-2.5 py-1 rounded transition cursor-pointer font-black"
                >
                  优先顺延：切至键盘控制 ⌨️
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Expressions Signal Level Bars */}
      <div className="space-y-4" id="expression-indicators-grid">
        {/* Smile / Pave Road */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <div className="flex items-center gap-1.5 font-bold">
              <span className="text-lg">😊</span>
              <span className="font-sans text-slate-800">微笑 (铺路修桥)</span>
            </div>
            <div className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <span>门限 {thresholds.smile.toFixed(2)}</span>
              <span className={`font-bold ${smileStatus.isReady ? 'text-green-600' : 'text-slate-400'}`}>
                ({liveSmile.toFixed(2)})
              </span>
            </div>
          </div>
          <div className="h-3.5 bg-slate-100 rounded-full overflow-hidden p-0.5 border-2 border-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-75 ${smileStatus.bgColor} shadow-inner`}
              style={{ width: smileStatus.width }}
            />
          </div>
        </div>

        {/* Anger / Attack */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <div className="flex items-center gap-1.5 font-bold">
              <span className="text-lg">😠</span>
              <span className="font-sans text-slate-800">愤怒 (聚能攻击)</span>
            </div>
            <div className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <span>门限 {thresholds.anger.toFixed(2)}</span>
              <span className={`font-bold ${angerStatus.isReady ? 'text-rose-600' : 'text-slate-400'}`}>
                ({liveAnger.toFixed(2)})
              </span>
            </div>
          </div>
          <div className="h-3.5 bg-slate-100 rounded-full overflow-hidden p-0.5 border-2 border-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-75 ${angerStatus.bgColor} shadow-inner`}
              style={{ width: angerStatus.width }}
            />
          </div>
        </div>

        {/* Surprise / Jump */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-xs">
            <div className="flex items-center gap-1.5 font-bold">
              <span className="text-lg">😮</span>
              <span className="font-sans text-slate-800">惊讶 (极速跳跃)</span>
            </div>
            <div className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <span>门限 {thresholds.surprise.toFixed(2)}</span>
              <span className={`font-bold ${surpriseStatus.isReady ? 'text-amber-600' : 'text-slate-400'}`}>
                ({liveSurprise.toFixed(2)})
              </span>
            </div>
          </div>
          <div className="h-3.5 bg-slate-100 rounded-full overflow-hidden p-0.5 border-2 border-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-75 ${surpriseStatus.bgColor} shadow-inner`}
              style={{ width: surpriseStatus.width }}
            />
          </div>
        </div>
      </div>

      <div className="mt-1 bg-yellow-50 border-2 border-yellow-100 p-3 rounded-xl text-xs leading-relaxed text-slate-600 flex gap-2 items-start">
        <Sparkles className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
        <p className="font-medium">
          <span className="text-yellow-905 font-bold block mb-0.5 text-yellow-900">防误触极速冷却：</span>
          单次动作触发后有短时装填，且需脸部表情一度回到<span className="text-blue-600 font-bold">平静常态</span>，方可连招。识别不准可随时退出重测。
        </p>
      </div>
    </div>
  );
}
