/** 課後複習頁「我的作答」：把自己的答案寫成一句話。 */
import { t } from '../strings';
import type {
  ActivityInfo,
  ActivityView,
  PollConfig,
  QuadrantConfig,
  QuizConfig,
  RankingConfig,
  ScaleConfig,
  TextItem,
} from '@irs/shared';

export function mineText(info: ActivityInfo, view: ActivityView): string[] {
  const m = view.mine;
  const own = ((view.items ?? []) as TextItem[]).filter((x) => x.own);
  switch (info.type) {
    case 'poll': {
      const c = info.config as PollConfig;
      return m?.choices?.length ? [m.choices.map((i) => c.options[i] ?? '').join(t.misc.listSep)] : [];
    }
    case 'scale': {
      const c = info.config as ScaleConfig;
      return (m?.ratings ?? [])
        .map((v, i) => (v == null ? '' : `${c.items[i] ?? ''}${t.misc.colon}${v} / ${c.max}`))
        .filter(Boolean);
    }
    case 'wordcloud':
      return m?.words?.length ? [m.words.map((w) => w.w).join(t.misc.listSep)] : [];
    case 'ranking': {
      const c = info.config as RankingConfig;
      return m?.order?.length
        ? [m.order.map((i, k) => `${k + 1}. ${c.options[i] ?? ''}`).join(t.misc.listSep)]
        : [];
    }
    case 'quadrant': {
      const c = info.config as QuadrantConfig;
      if (!m?.pt) return [];
      const pct = (v: number) => Math.round(v * 100);
      return [`${c.xLabel} ${pct(m.pt[0])}%・${c.yLabel} ${pct(m.pt[1])}%`];
    }
    case 'quiz': {
      const c = info.config as QuizConfig;
      if (m?.choice == null) return [];
      const mark =
        c.correct >= 0
          ? m.choice === c.correct
            ? ' ✓'
            : ` ✗${t.misc.paren(c.options[c.correct] ?? '')}`
          : '';
      return [(c.options[m.choice] ?? '') + mark];
    }
    case 'opentext':
    case 'qa':
      return own.map((x) => x.text).filter(Boolean);
    case 'gallery':
      // 只傳照片沒寫說明也要列出來
      return own.map((x) => x.text || x.url || (x.img ? '📷 ' + t.gallery.photo : '')).filter(Boolean);
    default:
      return [];
  }
}
