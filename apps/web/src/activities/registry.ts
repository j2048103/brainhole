/**
 * 活動登記表（規格第 10 節）：新增一種活動 = 新增它的元件並在這裡登記一行。
 * 每種活動有三個畫面：Editor（講師設定）、Participant（學員作答）、Result（舞台與講師預覽）。
 */
import type { ActivityType } from '@irs/shared';
import type { Component } from 'svelte';
import PollEditor from './PollEditor.svelte';
import PollParticipant from './PollParticipant.svelte';
import WordEditor from './WordEditor.svelte';
import WordParticipant from './WordParticipant.svelte';
import TextEditor from './TextEditor.svelte';
import TextParticipant from './TextParticipant.svelte';
import ScaleEditor from './ScaleEditor.svelte';
import ScaleParticipant from './ScaleParticipant.svelte';
import BoardEditor from './board/BoardEditor.svelte';
import RankingEditor from './RankingEditor.svelte';
import RankingParticipant from './RankingParticipant.svelte';
import QuadrantEditor from './QuadrantEditor.svelte';
import QuadrantParticipant from './QuadrantParticipant.svelte';
import QuizEditor from './QuizEditor.svelte';
import QuizParticipant from './QuizParticipant.svelte';
import SegmentEditor from './SegmentEditor.svelte';
import SegmentView from './SegmentView.svelte';
import GalleryEditor from './GalleryEditor.svelte';
import GalleryParticipant from './GalleryParticipant.svelte';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyComponent = Component<any>;

export const editors: Record<ActivityType, AnyComponent> = {
  poll: PollEditor,
  wordcloud: WordEditor,
  opentext: TextEditor,
  qa: TextEditor,
  scale: ScaleEditor,
  board: BoardEditor,
  ranking: RankingEditor,
  quadrant: QuadrantEditor,
  quiz: QuizEditor,
  segment: SegmentEditor,
  gallery: GalleryEditor,
};

/** 白板的學員畫面就是白板本身（另外處理） */
export const participants: Partial<Record<ActivityType, AnyComponent>> = {
  poll: PollParticipant,
  wordcloud: WordParticipant,
  opentext: TextParticipant,
  qa: TextParticipant,
  scale: ScaleParticipant,
  ranking: RankingParticipant,
  quadrant: QuadrantParticipant,
  quiz: QuizParticipant,
  segment: SegmentView,
  gallery: GalleryParticipant,
};
