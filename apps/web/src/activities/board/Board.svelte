<script lang="ts">
  /**
   * 協作白板（規格第 3 節）：固定 16:9 畫格、多頁、便利貼、文字、手寫、圖形。
   * 第 2 期：點點投票、圖片（背景或素材）、便利貼之間的連線箭頭、框選分群並命名、表情貼紙。
   * DOM + SVG 渲染（不用 canvas），文字清晰、輸入法正常。
   * 手機：大的「＋ 便利貼」按鈕、雙指縮放與平移、單指拖便利貼。
   * 拖曳中只送暫時位置（每 100 毫秒一次），放手才寫入；復原、重做只對自己的操作有效。
   */
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import {
    BOARD_H,
    BOARD_W,
    INK_COLORS,
    MAX_FRAMES,
    NOTE_COLORS,
    NOTE_TEXT_MAX,
    BG_TEMPLATES,
    STICKERS,
    bgRegions,
    freeSpot,
    simplifyPoints,
    type ActivityInfo,
    type BoardConfig,
    type BoardObj,
    type BoardOp,
    type NewObj,
  } from '@irs/shared';
  import { onDestroy, untrack } from 'svelte';
  import { ackMessage, type RoomClient } from '../../lib/room.svelte';
  import { t } from '../../lib/strings';
  import { lang } from '../../lib/i18n';
  import { uid } from '../../lib/util';
  import Dialog from '../../lib/ui/Dialog.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Confirm from '../../lib/ui/Confirm.svelte';
  import { arrowHead, bbox, centerIn, hits, linkLine, noteFont, overlaps, pathD, relPoints } from './geom';
  import { exportPng } from './png';
  import { compressImage, imageSize } from '../../lib/image';

  let { act, room, role }: { act: ActivityInfo; room: RoomClient; role: 'host' | 'stage' | 'participant' } =
    $props();

  const cfg = $derived(act.config as BoardConfig);
  const host = $derived(role === 'host');
  const stage = $derived(role === 'stage');
  const open = $derived(act.status === 'open');
  type Tool =
    | 'select'
    | 'note'
    | 'text'
    | 'pen'
    | 'hl'
    | 'eraser'
    | 'rect'
    | 'ellipse'
    | 'line'
    | 'arrow'
    | 'link'
    | 'sticker';
  let tool = $state<Tool>('select');
  let ink = $state<string>(INK_COLORS[0]);
  let noteColor = $state<string>(NOTE_COLORS[0]);
  let sticker = $state<string>(STICKERS[0]);
  let note = $state('');
  const sid = $derived(room.session?.id ?? '');
  const fileUrl = (id: string) => `/f/${sid}/${id}`;

  /* ---------- 頁 ---------- */
  let localPage = $state(0);
  let hostPage = $state<number | null>(null);
  /** 分組白板：學員固定在自己組的那一頁 */
  const groupPage = $derived(cfg.groups && role === 'participant' ? (room.you?.group?.i ?? null) : null);
  const following = $derived(stage || (role === 'participant' && cfg.follow && groupPage == null));
  const pageIdx = $derived(
    Math.max(
      0,
      Math.min(
        cfg.frames.length - 1,
        host ? (hostPage ?? cfg.page) : groupPage != null ? groupPage : following ? cfg.page : localPage,
      ),
    ),
  );
  const frame = $derived(cfg.frames[pageIdx]!);
  $effect(() => {
    if (hostPage != null && cfg.page === hostPage) hostPage = null;
  });
  function goPage(i: number) {
    const n = Math.max(0, Math.min(cfg.frames.length - 1, i));
    selected = [];
    if (host) {
      hostPage = n;
      void room.send({ t: 'host.update', aid: act.id, config: { page: n } });
    } else localPage = n;
  }

  /* ---------- 物件 ---------- */
  let localPos = $state<Record<string, { x: number; y: number }>>({});
  let localSize = $state<Record<string, { w: number; h: number }>>({});
  const objs = $derived(
    room.boardItems.filter((o) => o.frame === frame.id).sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)),
  );
  // 分群框在最底下、連線畫在一層 SVG 裡、其餘照 z 排
  const groups = $derived(objs.filter((o) => o.kind === 'group'));
  const links = $derived(objs.filter((o) => o.kind === 'link'));
  const plain = $derived(objs.filter((o) => o.kind !== 'group' && o.kind !== 'link'));
  function box(o: BoardObj) {
    const p = localPos[o.id] ?? room.drag[o.id] ?? o;
    const sz = localSize[o.id] ?? o;
    return { x: p.x, y: p.y, w: sz.w, h: sz.h };
  }
  const canAdd = $derived(host || (open && cfg.mode !== 'readonly'));
  function canEdit(o: BoardObj): boolean {
    if (host) return true;
    if (!open || o.locked) return false;
    if (cfg.mode === 'all') return true;
    if (cfg.mode === 'own') return o.own;
    return false;
  }

  /* ---------- 檢視：縮放與平移 ---------- */
  let vp: HTMLDivElement | undefined = $state();
  let vpW = $state(0);
  let vpH = $state(0);
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  const fit = $derived(vpW && vpH ? Math.min(vpW / BOARD_W, vpH / BOARD_H) : 0.4);
  const s = $derived(fit * zoom);
  const tx = $derived((vpW - BOARD_W * s) / 2 + panX);
  const ty = $derived((vpH - BOARD_H * s) / 2 + panY);
  function clampPan() {
    const mx = Math.max(0, (BOARD_W * s - vpW) / 2 + 40);
    const my = Math.max(0, (BOARD_H * s - vpH) / 2 + 40);
    panX = Math.max(-mx, Math.min(mx, panX));
    panY = Math.max(-my, Math.min(my, panY));
  }
  function setZoom(z: number, cx = vpW / 2, cy = vpH / 2) {
    const nz = Math.max(1, Math.min(5, z));
    const bx = (cx - tx) / s;
    const by = (cy - ty) / s;
    const ns = fit * nz;
    zoom = nz;
    panX = cx - bx * ns - (vpW - BOARD_W * ns) / 2;
    panY = cy - by * ns - (vpH - BOARD_H * ns) / 2;
    if (nz === 1) panX = panY = 0;
    clampPan();
  }
  /**
   * 手機直立時白板（16:9）會變成一條細長條，便利貼只有指甲大，手指拖不動。
   * 學員一進來先放大到白板填滿高度（便利貼約 90px）；單指拖空白處＝平移、拖自己的便利貼＝移動。
   */
  const fillZoom = $derived(
    role === 'participant' && vpW && vpH > vpW ? Math.min(5, vpH / BOARD_H / (vpW / BOARD_W)) : 1,
  );
  let autoZoomed = false;
  $effect(() => {
    if (autoZoomed || fillZoom <= 1.05) return;
    autoZoomed = true;
    untrack(() => setZoom(fillZoom));
  });
  function toBoard(e: { clientX: number; clientY: number }) {
    const r = vp!.getBoundingClientRect();
    return { x: (e.clientX - r.left - tx) / s, y: (e.clientY - r.top - ty) / s };
  }

  /* ---------- 送出（樂觀更新 + 復原堆疊） ---------- */
  type Hist = { redo: BoardOp[]; undo: BoardOp[] };
  let undoStack = $state<Hist[]>([]);
  let redoStack = $state<Hist[]>([]);

  function applyLocal(op: BoardOp) {
    if (op.k === 'add') {
      const z = Math.max(0, ...room.boardItems.map((o) => o.z)) + 1;
      room.items[op.obj.id] = {
        ...op.obj,
        z,
        ver: 0,
        own: true,
        locked: false,
        hidden: false,
        pinned: false,
      };
    } else if (op.k === 'set') {
      const o = room.items[op.id] as BoardObj | undefined;
      if (!o) return;
      const { top, back, ...patch } = op.patch;
      const z = back
        ? Math.min(0, ...room.boardItems.map((x) => x.z)) - 1
        : top
          ? Math.max(0, ...room.boardItems.map((x) => x.z)) + 1
          : o.z;
      room.items[op.id] = { ...o, ...patch, z };
    } else delete room.items[op.id];
  }

  async function apply(ops: BoardOp[], undo: BoardOp[] | null) {
    if (!ops.length) return;
    for (const op of ops) applyLocal(op);
    if (undo) {
      undoStack = [...undoStack.slice(-49), { redo: ops, undo }];
      redoStack = [];
    }
    const a = await room.send({ t: 'board.op', aid: act.id, ops });
    if (!a.ok) {
      note = ackMessage(a);
      room.resync();
    } else note = '';
  }
  function asNew(o: BoardObj): NewObj {
    const {
      z: _z,
      ver: _v,
      own: _o,
      locked: _l,
      hidden: _h,
      pinned: _p,
      name: _n,
      dots: _d,
      dotted: _dd,
      ...rest
    } = o;
    return rest;
  }
  function undo() {
    const h = undoStack.at(-1);
    if (!h) return;
    undoStack = undoStack.slice(0, -1);
    redoStack = [...redoStack, h];
    void apply(h.undo, null);
  }
  function redo() {
    const h = redoStack.at(-1);
    if (!h) return;
    redoStack = redoStack.slice(0, -1);
    undoStack = [...undoStack, h];
    void apply(h.redo, null);
  }
  function setOps(
    ids: string[],
    patchOf: (o: BoardObj) => Partial<BoardObj> & { top?: boolean; back?: boolean },
  ) {
    const ops: BoardOp[] = [];
    const inv: BoardOp[] = [];
    for (const id of ids) {
      const o = room.items[id] as BoardObj | undefined;
      if (!o) continue;
      const patch = patchOf(o);
      const prev: Record<string, unknown> = {};
      for (const k of Object.keys(patch))
        if (k !== 'top' && k !== 'back') prev[k] = (o as unknown as Record<string, unknown>)[k];
      ops.push({ k: 'set', id, patch: patch as never });
      inv.push({ k: 'set', id, patch: prev as never });
    }
    void apply(ops, inv);
  }
  function removeIds(ids: string[]) {
    const os = ids
      .map((id) => room.items[id] as BoardObj | undefined)
      .filter((o): o is BoardObj => !!o && canEdit(o));
    // 連到被刪物件的箭頭由房間一併刪除；畫面先藏起來
    const gone = new Set(os.map((o) => o.id));
    for (const l of links) if (gone.has(l.from ?? '') || gone.has(l.to ?? '')) delete room.items[l.id];
    void apply(
      os.map((o) => ({ k: 'del', id: o.id })),
      os.map((o) => ({ k: 'add', obj: asNew(o) })),
    );
    selected = selected.filter((id) => !ids.includes(id));
  }
  function addObj(obj: NewObj) {
    void apply([{ k: 'add', obj }], [{ k: 'del', id: obj.id }]);
  }

  /* ---------- 選取 ---------- */
  let selected = $state<string[]>([]);
  const selObjs = $derived(
    selected.map((id) => room.items[id] as BoardObj | undefined).filter((o): o is BoardObj => !!o),
  );
  const selEditable = $derived(selObjs.filter(canEdit));

  /* ---------- 便利貼與文字的編輯對話框 ---------- */
  let dlgOpen = $state(false);
  let dlg = $state<{
    id: string | null;
    kind: 'note' | 'text' | 'group';
    x: number;
    y: number;
    text: string;
    color: string;
    /** 分群框的大小 */
    w?: number;
    h?: number;
  }>({
    id: null,
    kind: 'note',
    x: 0,
    y: 0,
    text: '',
    color: NOTE_COLORS[0],
  });
  let autoPlace = false;
  function openCreate(kind: 'note' | 'text', x?: number, y?: number) {
    if (!canAdd) return;
    // 按鈕新增：送出時才從畫面中央往外找空位（見 saveDlg），免得大家的便利貼疊成一張
    autoPlace = x === undefined || y === undefined;
    const cx = x ?? (vpW / 2 - tx) / s - 80 + (Math.random() * 60 - 30);
    const cy = y ?? (vpH / 2 - ty) / s - 80 + (Math.random() * 60 - 30);
    dlg = { id: null, kind, x: cx, y: cy, text: '', color: kind === 'note' ? noteColor : ink };
    dlgOpen = true;
  }
  function openEdit(o: BoardObj) {
    if (!canEdit(o) || (o.kind !== 'note' && o.kind !== 'text' && o.kind !== 'group')) return;
    dlg = { id: o.id, kind: o.kind, x: o.x, y: o.y, text: o.text ?? '', color: o.color ?? NOTE_COLORS[0] };
    dlgOpen = true;
    room.transient({ t: 'board.editing', aid: act.id, id: o.id });
  }
  $effect(() => {
    if (!dlgOpen && dlg.id) room.transient({ t: 'board.editing', aid: act.id, id: null });
  });
  function saveDlg() {
    const text = dlg.text.slice(0, NOTE_TEXT_MAX);
    if (dlg.id) {
      const o = room.items[dlg.id] as BoardObj | undefined;
      if (o) setOps([o.id], () => (o.kind === 'group' ? { text } : { text, color: dlg.color }));
    } else if (dlg.kind === 'group') {
      addObj({
        id: uid(12),
        frame: frame.id,
        kind: 'group',
        x: Math.round(dlg.x),
        y: Math.round(dlg.y),
        w: Math.round(dlg.w ?? 400),
        h: Math.round(dlg.h ?? 300),
        text: text.trim() || t.board.groupDefault,
      });
    } else if (text.trim() || dlg.kind === 'note') {
      const w = dlg.kind === 'note' ? 160 : Math.min(600, Math.max(120, text.length * 30));
      const h = dlg.kind === 'note' ? 160 : 50 * Math.max(1, Math.ceil((text.length * 30) / 600));
      const p = autoPlace ? freeSpot(objs.map(box), dlg.x, dlg.y, w, h) : dlg;
      const x = Math.max(0, Math.min(BOARD_W - w, p.x));
      const y = Math.max(0, Math.min(BOARD_H - h, p.y));
      addObj({
        id: uid(12),
        frame: frame.id,
        kind: dlg.kind,
        x: Math.round(x),
        y: Math.round(y),
        w,
        h,
        text,
        color: dlg.color,
      });
      noteColor = dlg.kind === 'note' ? dlg.color : noteColor;
    }
    dlgOpen = false;
    tool = 'select';
  }

  /* ---------- 指標（滑鼠、觸控、手寫筆） ---------- */
  type Gesture =
    | { k: 'none' }
    | {
        k: 'drag';
        ids: string[];
        start: { x: number; y: number };
        orig: Map<string, { x: number; y: number }>;
        moved: boolean;
        primary: string;
      }
    | { k: 'pan'; sx: number; sy: number; px: number; py: number; moved: boolean }
    | { k: 'draw' }
    | { k: 'shape'; start: { x: number; y: number } }
    | { k: 'erase' }
    | { k: 'resize'; id: string; start: { x: number; y: number }; orig: { w: number; h: number } }
    | { k: 'marquee'; start: { x: number; y: number }; add: boolean }
    | { k: 'pinch'; d0: number; mx: number; my: number; z0: number; bx: number; by: number };
  let g: Gesture = { k: 'none' };
  const pointers = new Map<number, { x: number; y: number }>();
  let drawPts = $state<number[]>([]);
  let shapeBox = $state<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  let marquee = $state<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  /** 連線工具：第一個點到的物件 */
  let linkFrom = $state<string | null>(null);
  let lastTap = { id: '', at: 0 };
  let lastDragSent = 0;
  const erased = new Set<string>();

  function cancelGesture() {
    if (g.k === 'drag') for (const id of g.ids) delete localPos[id];
    if (g.k === 'resize') delete localSize[g.id];
    drawPts = [];
    shapeBox = null;
    marquee = null;
    g = { k: 'none' };
  }

  function onDown(e: PointerEvent) {
    if (stage || dlgOpen) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    vp!.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      cancelGesture();
      const [a, b] = [...pointers.values()];
      const r = vp!.getBoundingClientRect();
      const mx = (a!.x + b!.x) / 2 - r.left;
      const my = (a!.y + b!.y) / 2 - r.top;
      g = {
        k: 'pinch',
        d0: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
        mx,
        my,
        z0: zoom,
        bx: (mx - tx) / s,
        by: (my - ty) / s,
      };
      return;
    }
    if (pointers.size > 2) return;
    const p = toBoard(e);
    const el = e.target as Element;
    const handle = el.closest('[data-handle]')?.getAttribute('data-handle');
    const oid = el.closest('[data-oid]')?.getAttribute('data-oid');
    const o = oid ? (room.items[oid] as BoardObj | undefined) : undefined;
    const dotId = el.closest('[data-dot]')?.getAttribute('data-dot');
    if (dotId) {
      void toggleDot(dotId);
      return;
    }
    if (tool === 'link') {
      if (!canAdd) return;
      if (!o || o.kind === 'link') linkFrom = null;
      else if (!linkFrom || !room.items[linkFrom]) linkFrom = o.id;
      else if (linkFrom !== o.id) {
        addObj({
          id: uid(12),
          frame: frame.id,
          kind: 'link',
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          from: linkFrom,
          to: o.id,
          color: ink,
        });
        linkFrom = null;
      }
      return;
    }
    if (tool === 'sticker') {
      if (!canAdd) return;
      addObj({
        id: uid(12),
        frame: frame.id,
        kind: 'sticker',
        x: Math.round(Math.max(0, Math.min(BOARD_W - 80, p.x - 40))),
        y: Math.round(Math.max(0, Math.min(BOARD_H - 80, p.y - 40))),
        w: 80,
        h: 80,
        text: sticker,
      });
      return;
    }

    if (handle) {
      const ho = room.items[handle] as BoardObj | undefined;
      if (ho && canEdit(ho)) {
        g = { k: 'resize', id: handle, start: p, orig: { w: ho.w, h: ho.h } };
        return;
      }
    }
    if (tool === 'pen' || tool === 'hl') {
      if (!canAdd) return;
      g = { k: 'draw' };
      drawPts = [p.x, p.y];
      return;
    }
    if (tool === 'eraser') {
      g = { k: 'erase' };
      erased.clear();
      erase(p);
      return;
    }
    if (tool === 'rect' || tool === 'ellipse' || tool === 'line' || tool === 'arrow') {
      if (!canAdd) return;
      g = { k: 'shape', start: p };
      shapeBox = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      return;
    }
    if (tool === 'note' || tool === 'text') {
      if (!o) {
        openCreate(tool, p.x - (tool === 'note' ? 80 : 10), p.y - (tool === 'note' ? 80 : 25));
        return;
      }
    }
    // 選取工具
    if (o) {
      const multi = host && (e.shiftKey || e.metaKey || e.ctrlKey);
      if (multi) {
        selected = selected.includes(o.id) ? selected.filter((x) => x !== o.id) : [...selected, o.id];
        return;
      }
      if (!selected.includes(o.id)) selected = [o.id];
      if (o.kind === 'link') return;
      if (canEdit(o)) {
        const ids = selected.filter((id) => {
          const x = room.items[id] as BoardObj | undefined;
          return x && x.kind !== 'link' && canEdit(x);
        });
        // 拖分群框時，框裡的物件一起移動
        for (const gid of [...ids]) {
          const gr = room.items[gid] as BoardObj;
          if (gr.kind !== 'group') continue;
          for (const x of plain)
            if (!ids.includes(x.id) && canEdit(x) && centerIn(box(x), box(gr))) ids.push(x.id);
        }
        const orig = new Map(
          ids.map((id) => [id, { x: (room.items[id] as BoardObj).x, y: (room.items[id] as BoardObj).y }]),
        );
        g = { k: 'drag', ids, start: p, orig, moved: false, primary: o.id };
        return;
      }
    }
    const add = e.shiftKey || e.metaKey || e.ctrlKey;
    if (!o && (zoom === 1 || e.pointerType !== 'touch')) {
      // 拖曳空白處：框選
      if (!add) selected = [];
      g = { k: 'marquee', start: p, add };
      marquee = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      return;
    }
    if (!o && !add) selected = [];
    g = { k: 'pan', sx: e.clientX, sy: e.clientY, px: panX, py: panY, moved: false };
  }

  function onMove(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.k === 'pinch') {
      const [a, b] = [...pointers.values()];
      if (!a || !b) return;
      const r = vp!.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      const nz = Math.max(1, Math.min(5, (g.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0));
      const ns = fit * nz;
      zoom = nz;
      panX = mx - g.bx * ns - (vpW - BOARD_W * ns) / 2;
      panY = my - g.by * ns - (vpH - BOARD_H * ns) / 2;
      clampPan();
      return;
    }
    const p = toBoard(e);
    if (g.k === 'drag') {
      const dx = p.x - g.start.x;
      const dy = p.y - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) * s < 4) return;
      g.moved = true;
      for (const [id, o] of g.orig) {
        const it = room.items[id] as BoardObj;
        localPos[id] = {
          x: Math.round(Math.max(-it.w / 2, Math.min(BOARD_W - it.w / 2, o.x + dx))),
          y: Math.round(Math.max(-it.h / 2, Math.min(BOARD_H - it.h / 2, o.y + dy))),
        };
      }
      const now = performance.now();
      if (now - lastDragSent >= 100) {
        lastDragSent = now;
        for (const id of g.ids.slice(0, 5)) {
          const lp = localPos[id];
          if (lp) room.transient({ t: 'board.drag', aid: act.id, id, x: lp.x, y: lp.y });
        }
      }
    } else if (g.k === 'pan') {
      if (zoom === 1) return;
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      if (Math.hypot(dx, dy) > 4) g.moved = true;
      panX = g.px + dx;
      panY = g.py + dy;
      clampPan();
    } else if (g.k === 'draw') {
      const lx = drawPts[drawPts.length - 2]!;
      const ly = drawPts[drawPts.length - 1]!;
      if (Math.hypot(p.x - lx, p.y - ly) * s >= 2 && drawPts.length < 4000) drawPts = [...drawPts, p.x, p.y];
    } else if (g.k === 'shape') {
      shapeBox = { x1: g.start.x, y1: g.start.y, x2: p.x, y2: p.y };
    } else if (g.k === 'marquee') {
      marquee = { x1: g.start.x, y1: g.start.y, x2: p.x, y2: p.y };
    } else if (g.k === 'erase') {
      erase(p);
    } else if (g.k === 'resize') {
      localSize[g.id] = {
        w: Math.round(Math.max(60, Math.min(BOARD_W, g.orig.w + p.x - g.start.x))),
        h: Math.round(Math.max(40, Math.min(BOARD_H, g.orig.h + p.y - g.start.y))),
      };
    }
  }

  function onUp(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (g.k === 'pinch') {
      if (pointers.size === 0) g = { k: 'none' };
      return;
    }
    const gest = g;
    g = { k: 'none' };
    if (gest.k === 'drag') {
      if (gest.moved) {
        const ids = gest.ids.filter((id) => localPos[id]);
        const pos = new Map(ids.map((id) => [id, localPos[id]!]));
        setOps(ids, (o) => ({
          x: pos.get(o.id)!.x,
          y: pos.get(o.id)!.y,
          ...(o.id === gest.primary ? { top: true } : {}),
        }));
        for (const id of ids) delete localPos[id];
      } else {
        // 點兩下編輯
        const now = Date.now();
        if (lastTap.id === gest.primary && now - lastTap.at < 400) {
          const o = room.items[gest.primary] as BoardObj | undefined;
          if (o) openEdit(o);
          lastTap = { id: '', at: 0 };
        } else lastTap = { id: gest.primary, at: now };
      }
    } else if (gest.k === 'draw') {
      finishStroke();
    } else if (gest.k === 'shape') {
      finishShape();
    } else if (gest.k === 'marquee') {
      const m = marquee;
      marquee = null;
      if (m && Math.hypot(m.x2 - m.x1, m.y2 - m.y1) * s > 6) {
        const r = {
          x: Math.min(m.x1, m.x2),
          y: Math.min(m.y1, m.y2),
          w: Math.abs(m.x2 - m.x1),
          h: Math.abs(m.y2 - m.y1),
        };
        const hit = plain.filter((o) => (host || canEdit(o)) && overlaps(box(o), r)).map((o) => o.id);
        selected = gest.add ? [...new Set([...selected, ...hit])] : hit;
      }
    } else if (gest.k === 'resize') {
      const sz = localSize[gest.id];
      if (sz) setOps([gest.id], () => ({ w: sz.w, h: sz.h }));
      delete localSize[gest.id];
    } else if (gest.k === 'erase') {
      const ids = [...erased];
      erased.clear();
      if (ids.length) removeIds(ids);
    }
  }

  function erase(p: { x: number; y: number }) {
    for (const o of objs) {
      if ((o.kind !== 'stroke' && o.kind !== 'shape') || erased.has(o.id) || !canEdit(o)) continue;
      if (hits(o, p.x, p.y, 10 / s)) {
        erased.add(o.id);
        localPos[o.id] = { x: -99999, y: -99999 };
      }
    }
  }
  $effect(() => {
    // 橡皮擦擦掉的物件在伺服器確認前先藏起來
    for (const id of Object.keys(localPos)) if (!room.items[id]) delete localPos[id];
  });

  function finishStroke() {
    const pts = drawPts;
    drawPts = [];
    if (pts.length < 2) return;
    const sw = tool === 'hl' ? 24 : 5;
    const simple = simplifyPoints(pts, 1.2);
    const b = bbox(simple, sw);
    addObj({
      id: uid(12),
      frame: frame.id,
      kind: 'stroke',
      ...b,
      points: relPoints(simple, b.x, b.y),
      tool: tool === 'hl' ? 'hl' : 'pen',
      sw,
      color: ink,
    });
  }
  function finishShape() {
    const sb = shapeBox;
    shapeBox = null;
    if (!sb || Math.hypot(sb.x2 - sb.x1, sb.y2 - sb.y1) < 8) return;
    const sw = 5;
    const shape = tool as 'rect' | 'ellipse' | 'line' | 'arrow';
    if (shape === 'line' || shape === 'arrow') {
      const abs = [sb.x1, sb.y1, sb.x2, sb.y2];
      const b = bbox(abs, sw + 12);
      addObj({
        id: uid(12),
        frame: frame.id,
        kind: 'shape',
        shape,
        ...b,
        points: relPoints(abs, b.x, b.y),
        sw,
        color: ink,
      });
    } else {
      const x = Math.min(sb.x1, sb.x2);
      const y = Math.min(sb.y1, sb.y2);
      addObj({
        id: uid(12),
        frame: frame.id,
        kind: 'shape',
        shape,
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(Math.abs(sb.x2 - sb.x1)),
        h: Math.round(Math.abs(sb.y2 - sb.y1)),
        sw,
        color: ink,
      });
    }
    tool = 'select';
  }

  function onWheel(e: WheelEvent) {
    if (stage) return;
    const r = vp!.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(zoom * Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
    } else if (zoom > 1) {
      e.preventDefault();
      panX -= e.deltaX;
      panY -= e.deltaY;
      clampPan();
    }
  }

  function onKey(e: KeyboardEvent) {
    if (stage || dlgOpen) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (!selEditable.length) {
      if (e.key === 'Escape') selected = [];
      return;
    }
    const step = e.shiftKey ? 1 : 10;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[
      e.key
    ];
    if (d) {
      e.preventDefault();
      setOps(
        selEditable.map((o) => o.id),
        (o) => ({ x: o.x + d[0]!, y: o.y + d[1]! }),
      );
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeIds(selEditable.map((o) => o.id));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      openEdit(selEditable[0]!);
    } else if (e.key === 'Escape') selected = [];
  }

  function duplicate() {
    if (!canAdd) return;
    for (const o of selObjs.filter((x) => x.kind !== 'link'))
      addObj({
        ...asNew(o),
        id: uid(12),
        x: Math.min(BOARD_W - 40, o.x + 24),
        y: Math.min(BOARD_H - 40, o.y + 24),
      });
  }

  /* ---------- 第 2 期：點點投票、分群、圖片 ---------- */
  const myDots = $derived(room.boardItems.filter((o) => o.dotted).length);
  const dotsOn = $derived(cfg.dots > 0);
  async function toggleDot(id: string) {
    const o = room.items[id] as BoardObj | undefined;
    if (!o || !dotsOn || stage || (!host && !open)) return;
    const on = !o.dotted;
    if (on && myDots >= cfg.dots) {
      note = t.board.dotsLeft(0, cfg.dots);
      return;
    }
    room.items[id] = { ...o, dotted: on, dots: Math.max(0, (o.dots ?? 0) + (on ? 1 : -1)) };
    const a = await room.send({ t: 'react', aid: act.id, id, on });
    if (!a.ok) {
      note = ackMessage(a);
      room.resync();
    } else note = '';
  }
  const dotRank = $derived(
    room.boardItems
      .filter((o) => o.kind === 'note' && (o.dots ?? 0) > 0)
      .sort((a, b) => (b.dots ?? 0) - (a.dots ?? 0))
      .slice(0, 10),
  );

  function makeGroup() {
    const os = selObjs.filter((o) => o.kind !== 'link' && o.kind !== 'group');
    if (!os.length || !canAdd) return;
    const bs = os.map(box);
    const x = Math.max(0, Math.min(...bs.map((b) => b.x)) - 30);
    const y = Math.max(0, Math.min(...bs.map((b) => b.y)) - 60);
    const x2 = Math.min(BOARD_W, Math.max(...bs.map((b) => b.x + b.w)) + 30);
    const y2 = Math.min(BOARD_H, Math.max(...bs.map((b) => b.y + b.h)) + 30);
    dlg = { id: null, kind: 'group', x, y, w: x2 - x, h: y2 - y, text: '', color: '' };
    dlgOpen = true;
  }

  const canUpload = $derived(host || (open && cfg.studentImages && cfg.mode !== 'readonly'));
  let fileInput: HTMLInputElement | undefined = $state();
  let uploadMode: 'obj' | 'bg' = 'obj';
  let uploading = $state(false);
  function pickImage(mode: 'obj' | 'bg') {
    uploadMode = mode;
    fileInput?.click();
  }
  async function onFile() {
    const f = fileInput?.files?.[0];
    if (fileInput) fileInput.value = '';
    if (!f) return;
    uploading = true;
    note = '';
    const mode = uploadMode;
    const fr = frame;
    try {
      const blob = await compressImage(f);
      const r = await room.upload(act.id, blob);
      if (!r.ok) {
        note =
          r.error === 'limit'
            ? t.board.imageLimit
            : r.error === 'too_large'
              ? t.board.imageTooBig
              : t.board.uploadFailed;
        return;
      }
      if (mode === 'bg') {
        void updateCfg({ frames: cfg.frames.map((x) => (x.id === fr.id ? { ...x, img: r.id } : x)) });
        return;
      }
      const sz = await imageSize(fileUrl(r.id));
      const k = Math.min(1, 480 / sz.w, 360 / sz.h);
      const w = Math.max(40, Math.round(sz.w * k));
      const h = Math.max(40, Math.round(sz.h * k));
      const pos = freeSpot(objs.map(box), (vpW / 2 - tx) / s - w / 2, (vpH / 2 - ty) / s - h / 2, w, h);
      addObj({ id: uid(12), frame: fr.id, kind: 'image', ...pos, w, h, src: r.id });
    } catch {
      note = t.board.imageTooBig;
    } finally {
      uploading = false;
    }
  }
  function removeBg() {
    void updateCfg({
      frames: cfg.frames.map((x) => (x.id === frame.id ? { id: x.id, bg: x.bg } : x)),
    });
  }

  /* ---------- 講師工具 ---------- */
  const moderate = (ids: string[], patch: { locked?: boolean; hidden?: boolean; pinned?: boolean }) =>
    ids.forEach((id) => room.send({ t: 'host.moderate', aid: act.id, id, ...patch }));
  const updateCfg = (patch: Partial<BoardConfig>) =>
    room.send({ t: 'host.update', aid: act.id, config: patch });
  function addPage() {
    if (cfg.frames.length >= MAX_FRAMES) return;
    const frames = [...cfg.frames];
    frames.splice(pageIdx + 1, 0, { id: 'f' + uid(6), bg: frame.bg });
    hostPage = pageIdx + 1;
    void updateCfg({ frames, page: pageIdx + 1 });
  }
  let removeAsk = $state(false);
  let clearAsk = $state(false);
  function removePage() {
    if (cfg.frames.length <= 1) return;
    const frames = cfg.frames.filter((f) => f.id !== frame.id);
    hostPage = Math.max(0, pageIdx - 1);
    void updateCfg({ frames, page: hostPage });
  }
  function setBg(bg: string) {
    void updateCfg({ frames: cfg.frames.map((f) => (f.id === frame.id ? { ...f, bg: bg as never } : f)) });
  }
  function clearPage() {
    void room.send({ t: 'host.clear', aid: act.id, frame: frame.id });
  }
  const arrange = (by: 'color' | 'region') =>
    room.send({ t: 'host.arrange', aid: act.id, frame: frame.id, by });
  function png() {
    void exportPng(objs, frame, sid, t.misc.boardPng(pageIdx + 1));
  }

  const regions = $derived(bgRegions(frame.bg, lang));
  onDestroy(() => {
    if (dlgOpen && dlg.id) room.transient({ t: 'board.editing', aid: act.id, id: null });
  });

  const tools: { k: Tool; icon: IconName }[] = [
    { k: 'select', icon: 'cursor' },
    { k: 'note', icon: 'board' },
    { k: 'text', icon: 'text' },
    { k: 'pen', icon: 'pen' },
    { k: 'hl', icon: 'highlighter' },
    { k: 'eraser', icon: 'eraser' },
    { k: 'rect', icon: 'rect' },
    { k: 'ellipse', icon: 'ellipse' },
    { k: 'line', icon: 'line' },
    { k: 'arrow', icon: 'arrow' },
    { k: 'link', icon: 'link' },
    { k: 'sticker', icon: 'smile' },
  ];
  const inkTool = $derived(['pen', 'hl', 'rect', 'ellipse', 'line', 'arrow', 'text', 'link'].includes(tool));
  $effect(() => {
    if (tool !== 'link') linkFrom = null;
  });
</script>

<div class="board-wrap no-select flex flex-col gap-2 {stage ? 'h-full' : ''}">
  {#if !stage}
    <!-- 工具列 -->
    <div class="toolbar flex flex-wrap items-center gap-1" role="toolbar" aria-label={t.misc.boardTools}>
      <div class="flex max-w-full min-w-0 flex-[1_1_9rem] gap-1 overflow-x-auto pb-1">
        {#each tools as tl (tl.k)}
          <button
            type="button"
            class="tool {tool === tl.k ? 'on' : ''}"
            aria-pressed={tool === tl.k}
            title={t.board.tools[tl.k]}
            aria-label={t.board.tools[tl.k]}
            disabled={tl.k !== 'select' && tl.k !== 'eraser' && !canAdd}
            onclick={() => (tool = tl.k)}><Icon name={tl.icon} /></button
          >
        {/each}
      </div>
      {#if tool === 'sticker'}
        <div class="flex max-w-full gap-1 overflow-x-auto" role="radiogroup" aria-label={t.board.sticker}>
          {#each STICKERS as st (st)}
            <button
              type="button"
              role="radio"
              aria-checked={sticker === st}
              aria-label={st}
              class="tool {sticker === st ? 'on' : ''}"
              onclick={() => (sticker = st)}>{st}</button
            >
          {/each}
        </div>
      {/if}
      {#if canUpload}
        <button
          type="button"
          class="tool"
          title={t.board.uploadImage}
          aria-label={t.board.uploadImage}
          disabled={uploading}
          onclick={() => pickImage('obj')}><Icon name={uploading ? 'loading' : 'image'} /></button
        >
      {/if}
      {#if inkTool}
        <div class="flex gap-1" role="radiogroup" aria-label={t.board.color}>
          {#each INK_COLORS as c (c)}
            <button
              type="button"
              role="radio"
              aria-checked={ink === c}
              aria-label={c}
              class="swatch {ink === c ? 'on' : ''}"
              style="background:{c}"
              onclick={() => (ink = c)}
            ></button>
          {/each}
        </div>
      {/if}
      <span class="flex-1"></span>
      <button
        type="button"
        class="tool"
        title={t.board.undo}
        aria-label={t.board.undo}
        disabled={!undoStack.length}
        onclick={undo}><Icon name="undo" /></button
      >
      <button
        type="button"
        class="tool"
        title={t.board.redo}
        aria-label={t.board.redo}
        disabled={!redoStack.length}
        onclick={redo}><Icon name="redo" /></button
      >
      <button
        type="button"
        class="tool {role === 'participant' ? 'phone-hide' : ''}"
        title={t.board.zoomOut}
        aria-label={t.board.zoomOut}
        disabled={zoom <= 1}
        onclick={() => setZoom(zoom / 1.4)}><Icon name="minus" /></button
      >
      <button
        type="button"
        class="tool"
        title={t.board.fit}
        aria-label={t.board.fit}
        onclick={() => setZoom(zoom === 1 ? fillZoom : 1)}><Icon name="fit" /></button
      >
      <button
        type="button"
        class="tool {role === 'participant' ? 'phone-hide' : ''}"
        title={t.board.zoomIn}
        aria-label={t.board.zoomIn}
        disabled={zoom >= 5}
        onclick={() => setZoom(zoom * 1.4)}>＋</button
      >
    </div>

    {#if selObjs.length}
      <div
        class="toolbar flex flex-wrap items-center gap-1 rounded-[var(--radius)] bg-surface-2 p-1"
        aria-label={t.misc.boardSelected}
      >
        {#if selEditable.some((o) => o.kind === 'note')}
          {#each NOTE_COLORS as c (c)}
            <button
              type="button"
              class="swatch"
              style="background:{c}"
              aria-label="{t.board.color} {c}"
              onclick={() =>
                setOps(
                  selEditable.filter((o) => o.kind === 'note').map((o) => o.id),
                  () => ({ color: c }),
                )}
            ></button>
          {/each}
        {/if}
        {#if selEditable.length === 1 && (selEditable[0]!.kind === 'note' || selEditable[0]!.kind === 'text')}
          <Button variant="ghost" onclick={() => openEdit(selEditable[0]!)}>{t.edit}</Button>
        {/if}
        {#if canAdd}<Button variant="ghost" onclick={duplicate}>{t.board.duplicate}</Button>{/if}
        {#if canAdd && selObjs.some((o) => o.kind !== 'link' && o.kind !== 'group')}
          <Button variant="ghost" onclick={makeGroup}>▢ {t.board.group}</Button>
        {/if}
        {#if host}<Button
            variant="ghost"
            onclick={() =>
              setOps(
                selObjs.filter((o) => o.kind !== 'link').map((o) => o.id),
                () => ({ back: true }),
              )}>{t.board.toBack}</Button
          >{/if}
        {#if selEditable.length}<Button
            variant="ghost"
            onclick={() => removeIds(selEditable.map((o) => o.id))}>{t.delete}</Button
          >{/if}
        {#if host}
          {@const ids = selObjs.map((o) => o.id)}
          {@const allLocked = selObjs.every((o) => o.locked)}
          {@const allHidden = selObjs.every((o) => o.hidden)}
          <Button variant="ghost" onclick={() => moderate(ids, { locked: !allLocked })}
            >{allLocked ? t.board.unlock : t.board.lock}</Button
          >
          <Button variant="ghost" onclick={() => moderate(ids, { hidden: !allHidden })}
            >{allHidden ? t.host.unhide : t.host.hide}</Button
          >
          <Button variant="ghost" onclick={() => moderate(ids, { pinned: !selObjs[0]!.pinned })}
            ><Icon name="pin" /> {selObjs[0]!.pinned ? t.host.unpin : t.host.pin}</Button
          >
        {/if}
        {#if selObjs.length === 1 && selObjs[0]!.name}
          <span class="px-2 text-[length:var(--fs-small)] text-muted"
            >{t.board.author}{t.misc.colon}{selObjs[0]!.name}</span
          >
        {/if}
      </div>
    {/if}
  {/if}

  {#if !stage}
    <div class="flex flex-wrap gap-2 text-[length:var(--fs-small)]">
      {#if !open && !host}<span class="chip rounded-full bg-warn-soft px-3 py-1 font-semibold text-warn"
          ><Icon name="closed" /> {t.status[act.status]}</span
        >{/if}
      {#if open && cfg.mode === 'readonly' && !host}<span
          class="chip rounded-full bg-surface-2 px-3 py-1 font-semibold text-muted"
          ><Icon name="eye" /> {t.board.readOnly}</span
        >{/if}
      {#if cfg.blind && !cfg.revealed}<span
          class="chip rounded-full bg-primary-soft px-3 py-1 font-semibold text-on-primary-soft"
          ><Icon name="eyeoff" /> {host ? t.board.blind : t.board.blindHint}</span
        >{/if}
      {#if dotsOn && (host || open)}<span
          class="chip rounded-full bg-primary-soft px-3 py-1 font-semibold text-on-primary-soft"
          >● {host
            ? t.board.dotsHost(cfg.dots)
            : t.board.dotsLeft(Math.max(0, cfg.dots - myDots), cfg.dots)}</span
        >{/if}
      {#if tool === 'link'}<span class="chip rounded-full bg-surface-2 px-3 py-1 font-semibold text-muted"
          >⤳ {linkFrom ? t.board.linkPick : t.board.linkHint}</span
        >{/if}
      {#if note}<span
          class="chip rounded-full bg-danger-soft px-3 py-1 font-semibold text-danger"
          role="alert"><Icon name="warn" /> {note}</span
        >{/if}
    </div>
  {/if}

  <!-- 畫格 -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={vp}
    bind:clientWidth={vpW}
    bind:clientHeight={vpH}
    class="viewport no-select relative overflow-hidden rounded-[var(--radius)] {stage
      ? 'h-full flex-1'
      : role === 'participant'
        ? 'h-[72dvh] min-h-80'
        : 'aspect-video'} tool-{tool}"
    role="application"
    aria-label="{t.misc.boardLabel} {t.board.page(pageIdx + 1, cfg.frames.length)}"
    tabindex={stage ? -1 : 0}
    onpointerdown={onDown}
    onpointermove={onMove}
    onpointerup={onUp}
    onpointercancel={onUp}
    onwheel={onWheel}
    onkeydown={onKey}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <div
      class="layer absolute top-0 left-0 origin-top-left"
      style="width:{BOARD_W}px;height:{BOARD_H}px;transform:translate({tx}px,{ty}px) scale({s});--s:{s}"
    >
      <!-- 背景範本 -->
      <div class="absolute inset-0 bg-board {frame.bg === 'grid' ? 'grid-bg' : ''}"></div>
      {#if frame.img}
        <img
          class="pointer-events-none absolute inset-0 h-full w-full object-contain"
          src={fileUrl(frame.img)}
          alt=""
          draggable="false"
        />
      {/if}
      {#if frame.bg !== 'blank' && frame.bg !== 'grid'}
        {#each regions as r, i (i)}
          <div class="region absolute" style="left:{r.x}px;top:{r.y}px;width:{r.w}px;height:{r.h}px">
            {#if r.label}<div class="region-label">{r.label}</div>{/if}
          </div>
        {/each}
      {/if}

      {#each groups as o, i (o.id)}
        {@const b = box(o)}
        <div
          data-oid={o.id}
          class="obj group-box absolute {selected.includes(o.id) ? 'sel' : ''} {o.hidden
            ? 'is-hidden'
            : ''} {canEdit(o) ? 'movable' : ''}"
          style="left:{b.x}px;top:{b.y}px;width:{b.w}px;height:{b.h}px;z-index:{i + 1}"
        >
          <div class="group-label">{o.text}</div>
          {#if selected.includes(o.id) && canEdit(o)}
            <span class="handle" data-handle={o.id} aria-hidden="true"></span>
          {/if}
        </div>
      {/each}

      {#if links.length}
        <svg
          class="links pointer-events-none absolute inset-0"
          width={BOARD_W}
          height={BOARD_H}
          style="z-index:{groups.length + 1}"
          aria-hidden="true"
        >
          {#each links as l (l.id)}
            {@const a = l.from ? (room.items[l.from] as BoardObj | undefined) : undefined}
            {@const z = l.to ? (room.items[l.to] as BoardObj | undefined) : undefined}
            {#if a && z && a.frame === frame.id && z.frame === frame.id}
              {@const ln = linkLine(box(a), box(z))}
              {@const sel = selected.includes(l.id)}
              <g data-oid={l.id} class={l.hidden ? 'is-hidden' : ''}>
                <path
                  d="M{ln.x1} {ln.y1}L{ln.x2} {ln.y2}"
                  stroke="transparent"
                  stroke-width="22"
                  class={stage ? '' : 'hit'}
                />
                <path
                  d="M{ln.x1} {ln.y1}L{ln.x2} {ln.y2}{arrowHead(ln.x1, ln.y1, ln.x2, ln.y2)}"
                  fill="none"
                  style:stroke={sel ? 'var(--c-focus)' : (l.color ?? 'var(--c-ink)')}
                  stroke-width={sel ? 6 : 4}
                  stroke-linecap="round"
                />
              </g>
            {/if}
          {/each}
        </svg>
      {/if}

      {#each plain as o, i (o.id)}
        {@const b = box(o)}
        {@const sel = selected.includes(o.id) || linkFrom === o.id}
        {@const who = room.editing[o.id]}
        <div
          data-oid={o.id}
          class="obj absolute {o.kind} {sel ? 'sel' : ''} {o.hidden ? 'is-hidden' : ''} {canEdit(o)
            ? 'movable'
            : ''}"
          style="left:{b.x}px;top:{b.y}px;width:{b.w}px;height:{b.h}px;z-index:{groups.length + 2 + i}"
        >
          {#if o.kind === 'note'}
            <div
              class="note-body"
              style="background:{o.color ?? NOTE_COLORS[0]};font-size:{noteFont(o.text ?? '', b.w)}px"
            >
              <span class="note-text">{o.text}</span>
              {#if o.name}<span class="note-name">{o.name}</span>{/if}
            </div>
            <!-- 舞台只顯示有點的便利貼，滿版的「● 0」太雜 -->
            {#if (dotsOn && !stage) || o.dots}
              <span
                class="dot {o.dotted ? 'on' : ''}"
                data-dot={!stage && dotsOn ? o.id : undefined}
                role={stage ? undefined : 'button'}
                tabindex={stage ? undefined : -1}
                aria-label={o.dotted ? t.board.undot : t.board.dot}
                aria-pressed={stage ? undefined : !!o.dotted}>● {o.dots ?? 0}</span
              >
            {/if}
          {:else if o.kind === 'image'}
            {#if o.src}<img
                class="pointer-events-none h-full w-full object-contain"
                src={fileUrl(o.src)}
                alt={t.board.image}
                draggable="false"
              />{/if}
          {:else if o.kind === 'sticker'}
            <div class="sticker-body" style="font-size:{Math.round(b.h * 0.8)}px">{o.text}</div>
          {:else if o.kind === 'text'}
            <div class="text-body" style="color:{o.color ?? 'var(--c-ink)'}">{o.text}</div>
          {:else}
            <svg width={b.w} height={b.h} viewBox="0 0 {b.w} {b.h}" overflow="visible" aria-hidden="true">
              {#if o.points}
                <path
                  d={pathD(o.points)}
                  fill="none"
                  style:stroke={o.color ?? 'var(--c-ink)'}
                  stroke-width={o.sw ?? 5}
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  opacity={o.tool === 'hl' ? 0.35 : 1}
                  class="hit"
                />
                {#if o.shape === 'arrow' && o.points.length >= 4}
                  {@const p = o.points}
                  {@const a = Math.atan2(p[3]! - p[1]!, p[2]! - p[0]!)}
                  {@const L = 10 + (o.sw ?? 5) * 3}
                  <path
                    d="M{p[2]} {p[3]}L{p[2]! - L * Math.cos(a - 0.45)} {p[3]! -
                      L * Math.sin(a - 0.45)}M{p[2]} {p[3]}L{p[2]! - L * Math.cos(a + 0.45)} {p[3]! -
                      L * Math.sin(a + 0.45)}"
                    fill="none"
                    style:stroke={o.color ?? 'var(--c-ink)'}
                    stroke-width={o.sw ?? 5}
                    stroke-linecap="round"
                    class="hit"
                  />
                {/if}
              {:else if o.shape === 'ellipse'}
                <ellipse
                  cx={b.w / 2}
                  cy={b.h / 2}
                  rx={Math.max(1, b.w / 2 - 3)}
                  ry={Math.max(1, b.h / 2 - 3)}
                  fill="none"
                  style:stroke={o.color ?? 'var(--c-ink)'}
                  stroke-width={o.sw ?? 5}
                  class="hit"
                />
              {:else}
                <rect
                  x="2.5"
                  y="2.5"
                  width={Math.max(1, b.w - 5)}
                  height={Math.max(1, b.h - 5)}
                  fill="none"
                  style:stroke={o.color ?? 'var(--c-ink)'}
                  stroke-width={o.sw ?? 5}
                  class="hit"
                />
              {/if}
            </svg>
          {/if}
          {#if o.locked || o.pinned || o.hidden}
            <span class="badges">{o.pinned ? '📌' : ''}{o.locked ? '🔒' : ''}{o.hidden ? '🙈' : ''}</span>
          {/if}
          {#if who}<span class="editing-by">✎ {t.board.editingBy(who)}</span>{/if}
          {#if selected.includes(o.id) && canEdit(o) && o.kind !== 'stroke' && !(o.kind === 'shape' && o.points)}
            <span class="handle" data-handle={o.id} aria-hidden="true"></span>
          {/if}
        </div>
      {/each}

      {#if drawPts.length >= 2}
        <svg class="pointer-events-none absolute inset-0" width={BOARD_W} height={BOARD_H} aria-hidden="true">
          <path
            d={pathD(drawPts)}
            fill="none"
            style:stroke={ink}
            stroke-width={tool === 'hl' ? 24 : 5}
            stroke-linecap="round"
            stroke-linejoin="round"
            opacity={tool === 'hl' ? 0.35 : 1}
          />
        </svg>
      {/if}
      {#if marquee}
        {@const m = marquee}
        <div
          class="marquee pointer-events-none absolute"
          style="left:{Math.min(m.x1, m.x2)}px;top:{Math.min(m.y1, m.y2)}px;width:{Math.abs(
            m.x2 - m.x1,
          )}px;height:{Math.abs(m.y2 - m.y1)}px;z-index:99999"
        ></div>
      {/if}
      {#if shapeBox}
        {@const sb = shapeBox}
        <svg class="pointer-events-none absolute inset-0" width={BOARD_W} height={BOARD_H} aria-hidden="true">
          {#if tool === 'line' || tool === 'arrow'}
            <line
              x1={sb.x1}
              y1={sb.y1}
              x2={sb.x2}
              y2={sb.y2}
              style:stroke={ink}
              stroke-width="5"
              stroke-linecap="round"
            />
          {:else if tool === 'ellipse'}
            <ellipse
              cx={(sb.x1 + sb.x2) / 2}
              cy={(sb.y1 + sb.y2) / 2}
              rx={Math.abs(sb.x2 - sb.x1) / 2}
              ry={Math.abs(sb.y2 - sb.y1) / 2}
              fill="none"
              style:stroke={ink}
              stroke-width="5"
            />
          {:else}
            <rect
              x={Math.min(sb.x1, sb.x2)}
              y={Math.min(sb.y1, sb.y2)}
              width={Math.abs(sb.x2 - sb.x1)}
              height={Math.abs(sb.y2 - sb.y1)}
              fill="none"
              style:stroke={ink}
              stroke-width="5"
            />
          {/if}
        </svg>
      {/if}
    </div>

    {#if !stage && canAdd}
      <button
        type="button"
        class="fab absolute bottom-3 left-3 z-[5] rounded-full bg-primary px-5 font-bold text-on-primary shadow-[var(--shadow)]"
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => openCreate('note')}>{t.board.addNote}</button
      >
    {/if}
  </div>

  <!-- 頁 -->
  {#if stage && frame.label}
    <div class="flex">
      <span class="chip tape text-[length:var(--fs-stage-body)] font-bold">{frame.label}</span>
    </div>
  {:else if groupPage != null}
    <div class="toolbar flex flex-wrap items-center gap-2">
      <span class="chip tape font-bold">{frame.label || t.groups.yours(room.you?.group?.name ?? '')}</span>
      <span class="text-[length:var(--fs-small)] text-muted">{t.groups.boardHint}</span>
    </div>
  {:else if cfg.groups && role === 'participant'}
    <p class="m-0 font-semibold text-warn">{t.groups.notYet}</p>
  {/if}
  {#if !stage && groupPage == null}
    <div class="toolbar flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        aria-label={t.board.prev}
        disabled={pageIdx === 0 || (following && !host)}
        onclick={() => goPage(pageIdx - 1)}>‹</Button
      >
      <span class="font-semibold tabular-nums"
        >{t.board.page(pageIdx + 1, cfg.frames.length)}{#if frame.label}
          · {frame.label}{/if}</span
      >
      <Button
        variant="secondary"
        aria-label={t.board.next}
        disabled={pageIdx >= cfg.frames.length - 1 || (following && !host)}
        onclick={() => goPage(pageIdx + 1)}>›</Button
      >
      {#if host}
        <Button variant="ghost" disabled={cfg.frames.length >= MAX_FRAMES} onclick={addPage}
          >{t.board.addPage}</Button
        >
        <label class="flex items-center gap-1">
          <span class="text-[length:var(--fs-small)] text-muted">{t.board.bg}</span>
          <select
            class="min-h-10 rounded-lg border-2 border-border bg-surface px-2 text-text"
            value={frame.bg}
            onchange={(e) => setBg((e.target as HTMLSelectElement).value)}
          >
            {#each BG_TEMPLATES as bg (bg)}<option value={bg}>{t.board.bgs[bg]}</option>{/each}
          </select>
        </label>
        {#if frame.img}
          <Button variant="ghost" onclick={removeBg}>{t.board.removeBg}</Button>
        {:else}
          <Button variant="ghost" disabled={uploading} onclick={() => pickImage('bg')}
            ><Icon name="image" /> {t.board.uploadBg}</Button
          >
        {/if}
        <Button variant="ghost" onclick={() => arrange('color')}>{t.board.arrangeColor}</Button>
        {#if frame.bg !== 'blank' && frame.bg !== 'grid'}<Button
            variant="ghost"
            onclick={() => arrange('region')}>{t.board.arrangeRegion}</Button
          >{/if}
        {#if cfg.blind}
          <Button
            variant={cfg.revealed ? 'secondary' : 'primary'}
            onclick={() => updateCfg({ revealed: !cfg.revealed })}
          >
            {cfg.revealed ? t.board.unreveal : t.board.reveal}
          </Button>
        {/if}
        <Button variant="ghost" onclick={png}>{t.board.exportPng}</Button>
        <Button variant="ghost" onclick={() => (clearAsk = true)}>{t.board.clearPage}</Button>
        <Button variant="ghost" disabled={cfg.frames.length <= 1} onclick={() => (removeAsk = true)}
          >{t.board.removePage}</Button
        >
      {:else}
        <Button variant="ghost" onclick={png}>{t.board.exportPng}</Button>
      {/if}
    </div>
    {#if host && dotsOn}
      <section class="rounded-[var(--radius)] bg-surface-2 p-3" aria-label={t.board.dotRanking}>
        <h3 class="m-0 mb-2 font-bold">● {t.board.dotRanking}</h3>
        {#if !dotRank.length}<p class="m-0 text-muted">{t.board.dotNone}</p>{/if}
        <ol class="m-0 flex flex-col gap-1 pl-6">
          {#each dotRank as o (o.id)}
            <li>
              <button
                type="button"
                class="w-full border-0 bg-transparent p-0 text-left text-text"
                onclick={() => {
                  const i = cfg.frames.findIndex((f) => f.id === o.frame);
                  if (i >= 0 && i !== pageIdx) goPage(i);
                  selected = [o.id];
                }}
              >
                <b class="tabular-nums">{o.dots}</b> · {o.text || '…'}
                {#if cfg.frames.length > 1}<span class="text-muted"
                    >（{t.board.page(
                      cfg.frames.findIndex((f) => f.id === o.frame) + 1,
                      cfg.frames.length,
                    )}）</span
                  >{/if}
              </button>
            </li>
          {/each}
        </ol>
      </section>
    {/if}
  {/if}
  <input
    bind:this={fileInput}
    type="file"
    accept="image/*"
    class="hidden"
    aria-hidden="true"
    tabindex="-1"
    onchange={onFile}
  />
</div>

<Confirm
  bind:open={removeAsk}
  title={t.board.removePage}
  message={t.board.removePageConfirm}
  onconfirm={removePage}
/>
<Confirm
  bind:open={clearAsk}
  title={t.board.clearPage}
  message={t.board.clearPageConfirm}
  confirmLabel={t.board.clearPage}
  onconfirm={clearPage}
/>
<Dialog
  bind:open={dlgOpen}
  title={dlg.id ? t.edit : dlg.kind === 'note' ? t.board.tools.note! : t.board.tools.text!}
>
  <form
    class="flex flex-col gap-3"
    onsubmit={(e) => {
      e.preventDefault();
      saveDlg();
    }}
  >
    <label class="sr-only" for="note-text">{t.board.notePlaceholder}</label>
    <!-- svelte-ignore a11y_autofocus -->
    <textarea
      id="note-text"
      bind:value={dlg.text}
      maxlength={NOTE_TEXT_MAX}
      rows="4"
      autofocus
      placeholder={t.board.notePlaceholder}
      class="rounded-[var(--radius)] border-2 border-border p-3 text-[length:var(--fs-button)] text-ink outline-none focus:border-primary"
      style="background:{dlg.kind === 'note' ? dlg.color : 'var(--c-surface)'};{dlg.kind === 'text'
        ? `color:${dlg.color}`
        : ''}"
    ></textarea>
    <div class="text-right text-[length:var(--fs-small)] text-muted">{dlg.text.length} / {NOTE_TEXT_MAX}</div>
    <div class="flex flex-wrap gap-2" role="radiogroup" aria-label={t.board.color}>
      {#each dlg.kind === 'note' ? NOTE_COLORS : INK_COLORS as c (c)}
        <button
          type="button"
          role="radio"
          aria-checked={dlg.color === c}
          aria-label="{t.board.color} {c}"
          class="swatch big {dlg.color === c ? 'on' : ''}"
          style="background:{c}"
          onclick={() => (dlg.color = c)}
        ></button>
      {/each}
    </div>
    <div class="flex justify-end gap-2">
      <Button variant="secondary" onclick={() => (dlgOpen = false)}>{t.cancel}</Button>
      <Button type="submit">{dlg.id ? t.save : t.submit}</Button>
    </div>
  </form>
</Dialog>

<style>
  .viewport {
    background: var(--c-surface-2);
    touch-action: none;
    outline-offset: 2px;
  }
  .viewport.tool-pen,
  .viewport.tool-hl,
  .viewport.tool-rect,
  .viewport.tool-ellipse,
  .viewport.tool-line,
  .viewport.tool-arrow {
    cursor: crosshair;
  }
  .viewport.tool-eraser {
    cursor: cell;
  }
  .layer {
    box-shadow: 0 2px 12px rgb(0 0 0 / 0.15);
  }
  .grid-bg {
    background-image:
      linear-gradient(var(--c-board-line) 1px, transparent 1px),
      linear-gradient(90deg, var(--c-board-line) 1px, transparent 1px);
    background-size: 50px 50px;
  }
  .region {
    border: 2px solid var(--c-board-line);
    pointer-events: none;
  }
  .region-label {
    padding: 12px 20px;
    font-size: 28px;
    font-weight: 700;
    color: var(--c-board-label);
  }
  .obj.stroke,
  .obj.shape {
    pointer-events: none;
  }
  .obj :global(.hit) {
    pointer-events: stroke;
  }
  .obj.movable {
    cursor: grab;
  }
  .obj.sel {
    outline: calc(3px / var(--s)) solid var(--c-focus);
    outline-offset: calc(3px / var(--s));
  }
  .obj.is-hidden {
    opacity: 0.4;
  }
  .note-body {
    width: 100%;
    height: 100%;
    padding: 10px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: center;
    color: var(--c-ink);
    font-family: var(--font-display);
    font-weight: 700;
    line-height: 1.3;
    box-shadow: 0 3px 8px rgb(0 0 0 / 0.18);
    overflow: hidden;
    word-break: break-word;
    white-space: pre-wrap;
  }
  .note-text {
    overflow: hidden;
  }
  .note-name {
    margin-top: auto;
    font-size: 13px;
    font-weight: 400;
    opacity: 0.6;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .group-box {
    border: 3px dashed var(--c-primary);
    border-radius: 18px;
    background: color-mix(in srgb, var(--c-primary-soft) 55%, transparent);
  }
  .group-label {
    padding: 8px 16px;
    font-size: 28px;
    font-weight: 700;
    color: var(--c-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .links :global(.hit) {
    pointer-events: stroke;
    cursor: pointer;
  }
  .links :global(.is-hidden) {
    opacity: 0.35;
  }
  .sticker-body {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    line-height: 1;
  }
  /* 點點按鈕：一般大小至少約 32 px 方便點 */
  .dot {
    position: absolute;
    right: -10px;
    bottom: -12px;
    /* 上限約半張便利貼，手機縮很小時才不會把整張便利貼蓋住（要投票可以放大白板） */
    min-width: clamp(44px, calc(40px / var(--s)), 76px);
    height: clamp(36px, calc(32px / var(--s)), 56px);
    padding: 0 10px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    font-size: clamp(18px, calc(15px / var(--s)), 28px);
    font-weight: 700;
    background: var(--c-surface);
    color: var(--c-primary);
    border: 3px solid var(--c-primary);
    box-shadow: 0 2px 6px rgb(0 0 0 / 0.2);
    cursor: pointer;
  }
  .dot.on {
    background: var(--c-primary);
    color: var(--c-on-primary);
  }
  .marquee {
    border: calc(2px / var(--s)) dashed var(--c-focus);
    background: color-mix(in srgb, var(--c-focus) 12%, transparent);
  }
  .text-body {
    font-size: 32px;
    font-weight: 600;
    line-height: 1.3;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .badges {
    position: absolute;
    top: -14px;
    right: -6px;
    font-size: 20px;
  }
  .editing-by {
    position: absolute;
    left: 0;
    top: -30px;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--c-primary);
    color: var(--c-on-primary);
    font-size: 16px;
    white-space: nowrap;
  }
  .handle {
    position: absolute;
    right: calc(-10px / var(--s));
    bottom: calc(-10px / var(--s));
    width: calc(22px / var(--s));
    height: calc(22px / var(--s));
    border-radius: 50%;
    background: var(--c-focus);
    border: calc(3px / var(--s)) solid var(--c-surface);
    cursor: nwse-resize;
    pointer-events: auto;
  }
  .tool {
    display: inline-grid;
    place-items: center;
    min-width: 44px;
    height: 44px;
    border-radius: 12px;
    border: 2px solid var(--c-border);
    background: var(--c-surface);
    color: var(--c-text);
    font-size: 20px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
  }
  .tool.on {
    border-color: var(--c-primary);
    background: var(--c-primary-soft);
    color: var(--c-on-primary-soft);
  }
  .tool:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .swatch {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    border: 2px solid var(--c-border);
    cursor: pointer;
    flex-shrink: 0;
  }
  .swatch.big {
    width: 44px;
    height: 44px;
  }
  .swatch.on {
    outline: 3px solid var(--c-focus);
    outline-offset: 2px;
  }
  .fab {
    min-height: 56px;
    font-size: var(--fs-button);
  }
  @media (max-width: 639px) {
    .tool.phone-hide {
      display: none;
    }
  }
</style>
