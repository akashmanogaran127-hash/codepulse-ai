import React, { useEffect, useRef } from 'react';

interface VoiceWaveformProps {
  isListening: boolean;
  isSpeaking: boolean;
  isStreaming: boolean;
}

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({
  isListening,
  isSpeaking,
  isStreaming,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let stream: MediaStream | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;
    let phase = 0;

    const setupMic = async () => {
      if (!isListening || !navigator.mediaDevices?.getUserMedia) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        // Gracefully animate synthetic mic bars if mic permission is denied
      }
    };
    setupMic();

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 28;
      const gap = 3;
      const barWidth = (w - gap * (bars - 1)) / bars;
      phase += 0.14;

      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
      }

      for (let i = 0; i < bars; i++) {
        let ratio = 0.12;
        if (isListening && dataArray) {
          const val = dataArray[i % dataArray.length] / 255;
          ratio = Math.max(0.15, val * 0.95);
        } else if (isListening) {
          ratio = 0.25 + Math.abs(Math.sin(phase * 1.4 + i * 0.5)) * 0.58;
        } else if (isSpeaking || isStreaming) {
          ratio =
            0.22 +
            Math.abs(Math.sin(phase * 1.15 + i * 0.42)) * 0.52 *
              (1 - Math.abs(i - bars / 2) / (bars * 0.72));
        } else {
          ratio = 0.1 + Math.abs(Math.sin(phase * 0.35 + i * 0.35)) * 0.12;
        }

        const bh = Math.max(4, ratio * (h - 6));
        const x = i * (barWidth + gap);
        const y = (h - bh) / 2;

        const grad = ctx.createLinearGradient(0, y, 0, y + bh);
        if (isListening) {
          grad.addColorStop(0, '#fb7185');
          grad.addColorStop(1, '#f43f5e');
        } else if (isSpeaking || isStreaming) {
          grad.addColorStop(0, '#22d3ee');
          grad.addColorStop(1, '#6366f1');
        } else {
          grad.addColorStop(0, '#334155');
          grad.addColorStop(1, '#1e293b');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, bh, 3);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) audioCtx.close().catch(() => {});
    };
  }, [isListening, isSpeaking, isStreaming]);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={36}
      className="h-9 w-[180px] opacity-95"
      aria-label="Audio waveform visualizer"
    />
  );
};
