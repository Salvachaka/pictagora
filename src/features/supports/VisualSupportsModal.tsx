import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../core/i18n';
import { playAudioCue } from '../../core/speech/audioCues';
import { LOCAL_SYMBOLS } from '../../core/symbols/catalog';
import { speakText, supportTabSignal, type SupportTab } from '../../state/appStore';
import { SymbolView } from '../communicator/SymbolView';

export default function VisualSupportsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<SupportTab>(supportTabSignal.value);

  // First-Then state
  const [firstItem, setFirstItem] = useState({ label: 'Trabajo / Escuela', symbolId: 'school' });
  const [thenItem, setThenItem] = useState({ label: 'Jugar', symbolId: 'play' });

  // Visual Timer state
  const [minutes, setMinutes] = useState(2);
  const [seconds, setSeconds] = useState(0);
  const [remainingSec, setRemainingSec] = useState(120);
  const [totalSec, setTotalSec] = useState(120);
  const [running, setRunning] = useState(false);

  // Mini Schedule state
  const [schedule, setSchedule] = useState([
    { id: 's1', text: 'Saludar', done: false },
    { id: 's2', text: 'Actividad principal', done: false },
    { id: 's3', text: 'Descanso y agua', done: false },
  ]);
  const [newStepText, setNewStepText] = useState('');

  // Whiteboard Aphasia state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Array<{ color: string; size: number; points: Array<[number, number]> }>>([]);
  const drawingRef = useRef(false);
  const [brushColor, setBrushColor] = useState('#0F172A');
  const [brushSize, setBrushSize] = useState(4);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playAudioCue('timer_done');
          speakText(t('supports.timerDone'), true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokesRef.current) {
      if (stroke.points.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(stroke.points[0][0], stroke.points[0][1]);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i][0], stroke.points[i][1]);
      }
      ctx.stroke();
    }
  };

  useEffect(() => {
    if (tab === 'whiteboard') {
      redrawCanvas();
    }
  }, [tab]);

  const getCanvasCoords = (e: PointerEvent): [number, number] => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    return [x, y];
  };

  const handlePointerDown = (e: PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasCoords(e);
    strokesRef.current.push({ color: brushColor, size: brushSize, points: [pt, pt] });
    redrawCanvas();
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!drawingRef.current) return;
    const current = strokesRef.current[strokesRef.current.length - 1];
    if (!current) return;
    current.points.push(getCanvasCoords(e));
    redrawCanvas();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const pct = totalSec > 0 ? remainingSec / totalSec : 0;
  const dashOffset = 283 * (1 - pct);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('supports.title')}
      class="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xl"
    >
      <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 class="text-base font-bold sm:text-lg">{t('supports.title')}</h2>
        <button
          type="button"
          onClick={onClose}
          class="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
        >
          {t('app.close')}
        </button>
      </div>

      <div class="flex gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold">
        {(
          [
            ['first_then', t('supports.tabFirstThen')],
            ['visual_timer', t('supports.tabTimer')],
            ['mini_schedule', t('supports.tabSchedule')],
            ['whiteboard', t('supports.tabWhiteboard')],
          ] as Array<[SupportTab, string]>
        ).map(([id, name]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            class={`shrink-0 rounded-xl px-3 py-1.5 ${
              tab === id ? 'bg-[var(--accent-speak)] text-slate-950' : 'bg-[var(--bg-surface)]'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div class="flex-1 overflow-y-auto p-4">
        {tab === 'first_then' && (
          <div class="space-y-4">
            <div class="grid gap-4 sm:grid-cols-2">
              <div class="rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-center text-slate-900">
                <p class="text-sm font-bold text-amber-800">{t('supports.firstLabel')}</p>
                <div class="my-3 flex justify-center">
                  <SymbolView symbol={{ provider: 'local', id: firstItem.symbolId }} className="h-20 w-20" />
                </div>
                <input
                  type="text"
                  value={firstItem.label}
                  onInput={(e) => setFirstItem({ ...firstItem, label: (e.target as HTMLInputElement).value })}
                  class="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-center font-bold"
                />
                <select
                  value={firstItem.symbolId}
                  onChange={(e) => setFirstItem({ ...firstItem, symbolId: (e.target as HTMLSelectElement).value })}
                  class="mt-2 w-full rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs"
                >
                  {LOCAL_SYMBOLS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div class="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-4 text-center text-slate-900">
                <p class="text-sm font-bold text-emerald-800">{t('supports.thenLabel')}</p>
                <div class="my-3 flex justify-center">
                  <SymbolView symbol={{ provider: 'local', id: thenItem.symbolId }} className="h-20 w-20" />
                </div>
                <input
                  type="text"
                  value={thenItem.label}
                  onInput={(e) => setThenItem({ ...thenItem, label: (e.target as HTMLInputElement).value })}
                  class="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-center font-bold"
                />
                <select
                  value={thenItem.symbolId}
                  onChange={(e) => setThenItem({ ...thenItem, symbolId: (e.target as HTMLSelectElement).value })}
                  class="mt-2 w-full rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs"
                >
                  {LOCAL_SYMBOLS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                speakText(`${t('supports.firstLabel')} ${firstItem.label}, ${t('supports.thenLabel')} ${thenItem.label}`, true)
              }
              class="w-full rounded-xl bg-[var(--accent-speak)] py-3 text-sm font-bold text-slate-950"
            >
              {t('supports.speakFirstThen')}
            </button>
          </div>
        )}

        {tab === 'visual_timer' && (
          <div class="flex flex-col items-center gap-4">
            <div class="relative flex h-48 w-48 items-center justify-center">
              <svg viewBox="0 0 100 100" class="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="45" fill="none" stroke="#CBD5E1" stroke-width="8" />
                <circle
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke={remainingSec <= 10 ? '#DC2626' : '#0D9488'}
                  stroke-width="8"
                  stroke-dasharray="283"
                  stroke-dashoffset={dashOffset}
                  stroke-linecap="round"
                />
              </svg>
              <span class="absolute text-3xl font-extrabold tabular-nums">
                {String(Math.floor(remainingSec / 60)).padStart(2, '0')}:
                {String(remainingSec % 60).padStart(2, '0')}
              </span>
            </div>

            <div class="flex items-center gap-3 text-xs font-bold">
              <label class="flex items-center gap-1.5">
                <span>{t('supports.timerMinutes')}</span>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={minutes}
                  onInput={(e) => {
                    const m = Number.parseInt((e.target as HTMLInputElement).value, 10) || 0;
                    setMinutes(m);
                    const total = m * 60 + seconds;
                    setTotalSec(total);
                    setRemainingSec(total);
                    setRunning(false);
                  }}
                  class="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1"
                />
              </label>
              <label class="flex items-center gap-1.5">
                <span>{t('supports.timerSeconds')}</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={seconds}
                  onInput={(e) => {
                    const s = Number.parseInt((e.target as HTMLInputElement).value, 10) || 0;
                    setSeconds(s);
                    const total = minutes * 60 + s;
                    setTotalSec(total);
                    setRemainingSec(total);
                    setRunning(false);
                  }}
                  class="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1"
                />
              </label>
            </div>

            <div class="flex gap-2">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                class="rounded-xl bg-[var(--accent-speak)] px-5 py-2 text-sm font-bold text-slate-950"
              >
                {running ? t('supports.timerPause') : t('supports.timerStart')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  const total = minutes * 60 + seconds;
                  setTotalSec(total);
                  setRemainingSec(total);
                }}
                class="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm font-bold"
              >
                {t('supports.timerReset')}
              </button>
            </div>
          </div>
        )}

        {tab === 'mini_schedule' && (
          <div class="space-y-3">
            <div class="flex gap-2">
              <input
                type="text"
                value={newStepText}
                onInput={(e) => setNewStepText((e.target as HTMLInputElement).value)}
                placeholder={t('supports.scheduleAddPlaceholder')}
                class="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newStepText.trim()) return;
                  setSchedule([...schedule, { id: `s-${Date.now()}`, text: newStepText.trim(), done: false }]);
                  setNewStepText('');
                }}
                class="rounded-xl bg-[var(--accent-speak)] px-4 py-2 text-sm font-bold text-slate-950"
              >
                {t('supports.scheduleAdd')}
              </button>
            </div>

            <ul class="space-y-2">
              {schedule.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      const nextDone = !item.done;
                      setSchedule(schedule.map((s) => (s.id === item.id ? { ...s, done: nextDone } : s)));
                      speakText(item.text, true);
                    }}
                    class={`flex w-full items-center justify-between rounded-xl border-2 px-4 py-3 text-left font-bold ${
                      item.done
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 line-through'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <span>{item.text}</span>
                    <span>{item.done ? '✓' : '○'}</span>
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => setSchedule(schedule.map((s) => ({ ...s, done: false })))}
              class="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold"
            >
              {t('supports.scheduleClearDone')}
            </button>
          </div>
        )}

        {tab === 'whiteboard' && (
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-1.5">
                {['#0F172A', '#DC2626', '#2563EB', '#16A34A', '#D97706'].map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={`${t('supports.whiteboardColor')} ${col}`}
                    onClick={() => setBrushColor(col)}
                    class={`h-7 w-7 rounded-full border-2 ${
                      brushColor === col ? 'border-slate-900 scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
                <input
                  type="range"
                  min="2"
                  max="14"
                  value={brushSize}
                  aria-label={t('supports.whiteboardSize')}
                  onInput={(e) => setBrushSize(Number.parseInt((e.target as HTMLInputElement).value, 10))}
                  class="ml-2 w-20"
                />
              </div>
              <div class="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    strokesRef.current.pop();
                    redrawCanvas();
                  }}
                  class="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-bold"
                >
                  {t('supports.whiteboardUndo')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    strokesRef.current = [];
                    redrawCanvas();
                  }}
                  class="rounded-lg border border-red-300 px-2.5 py-1 text-xs font-bold text-red-700"
                >
                  {t('supports.whiteboardClear')}
                </button>
              </div>
            </div>

            <canvas
              ref={canvasRef}
              width={640}
              height={280}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              class="w-full touch-none rounded-xl border-2 border-[var(--border-subtle)] bg-white"
            />

            {/* Aphasia 1-5 quick visual rating scale */}
            <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <p class="mb-2 text-xs font-bold">{t('supports.whiteboardScaleTitle')}</p>
              <div class="grid grid-cols-5 gap-2">
                {[
                  { n: 1, bg: '#DCFCE7', text: '1' },
                  { n: 2, bg: '#FEF9C3', text: '2' },
                  { n: 3, bg: '#FFEDD5', text: '3' },
                  { n: 4, bg: '#FECACA', text: '4' },
                  { n: 5, bg: '#FCA5A5', text: '5' },
                ].map((lvl) => (
                  <button
                    key={lvl.n}
                    type="button"
                    onClick={() => speakText(t('supports.whiteboardSpeakScale', { level: lvl.n }), true)}
                    style={{ backgroundColor: lvl.bg }}
                    class="rounded-xl border-2 border-slate-700 py-2.5 text-lg font-extrabold text-slate-900"
                  >
                    {lvl.text}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
